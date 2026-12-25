import { FunctionsHttpError } from '@supabase/supabase-js';
import type { Brand, FloorPlan, Hotspot, House, HouseSummary, InfoPoint, Member, PreparedPhoto, Room, ShareLink, SpherePoint, Stats, Tour } from '../types';
import { prepareImage, prepareLogo, preparePortrait } from './image';
import { recall, remember } from './offline';
import { supabase } from './supabase';

const BUCKET = 'house-photos';
/** O registro já existe: um envio anterior chegou, mas a resposta se perdeu. */
const DUPLICATE = '23505';
const SIGNED_FOR = 24 * 60 * 60;
const HOUSE = 'id, title, description, purpose, price, area, bedrooms, bathrooms, parking, neighborhood, whatsapp';
const ROOM = 'id, house_id, name, floor, panorama_url, thumbnail_url, is_equirectangular, tags, sort_order, plan_x, plan_y, before_url, before_is_equirectangular';
const HOTSPOT = 'id, from_room_id, to_room_id, yaw, pitch, label, kind, arrival_yaw, arrival_pitch';
const INFO = 'id, room_id, yaw, pitch, title, body, image_url';

/** O imóvel não existe, ou quem pediu não tem acesso. Não adianta tentar de novo. */
export class NotFoundError extends Error {}

/** O link tem senha e ela faltou, está errada ou foi bloqueada. */
export class PasswordError extends Error {}

/** A internet falhou no caminho: vale guardar e tentar depois. */
export function isNetworkError(err: unknown): boolean {
  const message = String((err as { message?: string })?.message ?? '');
  return !navigator.onLine || /failed to fetch|networkerror|load failed|network request failed|timeout|Sem conexão com o servidor/i.test(message);
}

/** Mensagem em português para mostrar na tela. */
export function errorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? '');
  if (isNetworkError(err)) return 'Sem conexão. Verifique a internet e tente de novo.';
  if (/row-level security|permission denied/i.test(message)) return 'Você não tem permissão para fazer isso.';
  return message || 'Algo deu errado. Tente de novo.';
}

async function signPaths(paths: string[]): Promise<Map<string, string>> {
  if (!paths.length) return new Map();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_FOR);
  if (error) throw error;
  return new Map(data.map((d) => [d.path ?? '', d.signedUrl ?? '']));
}

const byOrder = (a: Pick<Room, 'floor' | 'sort_order'>, b: Pick<Room, 'floor' | 'sort_order'>) =>
  a.floor - b.floor || a.sort_order - b.sort_order;

// ---------- Imóveis ----------
export async function listHouses(userId: string): Promise<HouseSummary[]> {
  const memberships = await supabase.from('house_members').select('house_id').eq('user_id', userId);
  if (memberships.error) throw memberships.error;
  const { data, error } = await supabase
    .from('houses')
    .select('id, title, owner_id, rooms(thumbnail_url, floor, sort_order)')
    // O RLS também mostraria os imóveis públicos de outras pessoas.
    .or(`owner_id.eq.${userId},id.in.(${memberships.data.map((m) => m.house_id).join(',')})`)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const covers = data.map((h) => [...h.rooms].sort(byOrder)[0]?.thumbnail_url);
  const signed = await signPaths(covers.filter((c) => c !== undefined));
  return data.map(({ rooms, owner_id, ...house }, i) => ({
    ...house,
    shared: owner_id !== userId,
    roomCount: rooms.length,
    coverSrc: signed.get(covers[i] ?? '') || null,
  }));
}

export async function createHouse(id: string, title: string) {
  const { error } = await supabase.from('houses').insert({ id, title });
  if (error && error.code !== DUPLICATE) throw error;
}

export async function updateHouse(id: string, patch: Partial<Omit<House, 'id'>>) {
  const { error } = await supabase.from('houses').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteHouse(id: string) {
  const [rooms, infos, plans] = await Promise.all([
    supabase.from('rooms').select('panorama_url, thumbnail_url, before_url').eq('house_id', id),
    supabase.from('info_points').select('image_url').eq('house_id', id),
    supabase.from('floor_plans').select('image_url').eq('house_id', id),
  ]);
  const failed = rooms.error ?? infos.error ?? plans.error;
  if (failed) throw failed;
  await removeFiles([
    ...(rooms.data ?? []).flatMap((r) => [r.panorama_url, r.thumbnail_url, r.before_url ?? []].flat()),
    ...[...(infos.data ?? []), ...(plans.data ?? [])].flatMap((i) => i.image_url ?? []),
  ]);
  const res = await supabase.from('houses').delete().eq('id', id);
  if (res.error) throw res.error;
}

// ---------- Tour ----------
export async function loadTour(houseId: string, userId: string): Promise<Tour> {
  // Vai junto com o resto, para não atrasar. Sem a marca o tour abre do mesmo jeito.
  const ownBrand = loadBrand(userId).catch(() => recall<Brand>('marca'));
  const [house, rooms, hotspots, infos, plans] = await Promise.all([
    supabase.from('houses').select(`${HOUSE}, owner_id`).eq('id', houseId).maybeSingle(),
    supabase.from('rooms').select(ROOM).eq('house_id', houseId).order('floor').order('sort_order').order('created_at'),
    supabase
      .from('hotspots')
      .select(`${HOTSPOT}, origem:rooms!hotspots_from_room_id_fkey!inner(house_id)`)
      .eq('origem.house_id', houseId),
    supabase.from('info_points').select(INFO).eq('house_id', houseId),
    supabase.from('floor_plans').select('floor, image_url').eq('house_id', houseId),
  ]);
  const failed = house.error ?? rooms.error ?? hotspots.error ?? infos.error ?? plans.error;
  if (failed?.code === '22P02') throw new NotFoundError('Imóvel não encontrado.'); // id malformado no endereço
  if (failed) throw failed;
  if (!house.data || !rooms.data || !hotspots.data || !infos.data || !plans.data) throw new NotFoundError('Imóvel não encontrado.');

  const signed = await signPaths([
    ...rooms.data.flatMap((r) => [r.panorama_url, r.thumbnail_url, r.before_url ?? []].flat()),
    ...infos.data.flatMap((i) => i.image_url ?? []),
    ...plans.data.map((p) => p.image_url),
  ]);
  const { owner_id, ...houseData } = house.data;
  const isOwner = owner_id === userId;
  const brand = isOwner ? await ownBrand : null;
  let canEdit = isOwner;
  if (!isOwner) {
    const member = await supabase.from('house_members').select('user_id').eq('house_id', houseId).eq('user_id', userId).maybeSingle();
    if (member.error) throw member.error;
    canEdit = Boolean(member.data);
  }
  return {
    house: houseData,
    brand,
    canEdit,
    isOwner,
    rooms: rooms.data.map((r) => ({
      ...r,
      panoramaSrc: signed.get(r.panorama_url) ?? '',
      thumbnailSrc: signed.get(r.thumbnail_url) ?? '',
      beforeSrc: signed.get(r.before_url ?? '') || null,
    })),
    hotspots: hotspots.data.map(({ origem: _origem, ...h }) => h),
    infoPoints: infos.data.map((i) => ({ ...i, imageSrc: signed.get(i.image_url ?? '') || null })),
    floorPlans: plans.data.map((p) => ({ ...p, imageSrc: signed.get(p.image_url) ?? '' })),
  };
}

export async function loadSharedTour(token: string, password: string): Promise<Tour> {
  const data = await callFunction<{ house: House; brand?: BrandRow | null; rooms: Room[]; hotspots: Hotspot[]; infoPoints: InfoPoint[]; floorPlans: FloorPlan[]; expiresAt: string | null }>('tour-publico', { token, password });
  return {
    ...data,
    brand: data.brand && toBrand(data.brand, data.brand.photo_url, data.brand.logo_url),
    canEdit: false,
    isOwner: false,
    rooms: data.rooms.map((r) => ({ ...r, panoramaSrc: r.panorama_url, thumbnailSrc: r.thumbnail_url, beforeSrc: r.before_url })),
    infoPoints: data.infoPoints.map((i) => ({ ...i, imageSrc: i.image_url })),
    floorPlans: data.floorPlans.map((p) => ({ ...p, imageSrc: p.image_url })),
  };
}

// ---------- Cômodos ----------
export interface NewRoom {
  houseId: string;
  name: string;
  floor: number;
  tags: string[];
  isEquirectangular: boolean;
  sortOrder: number;
  photo: PreparedPhoto;
  /** Próximo ponto de um caminho: setas a criar junto com o cômodo. */
  arrows?: NewHotspot[];
}

export type NewHotspot = Omit<Hotspot, 'arrival_yaw' | 'arrival_pitch'>;

async function upload(path: string, blob: Blob) {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true });
  if (error) throw error;
}

/**
 * Envia os arquivos e só então grava no banco. Se o servidor recusar, apaga o
 * que subiu, para não deixar foto solta no Storage. Numa queda de internet não
 * apaga: o registro pode ter sido gravado sem a resposta chegar.
 */
async function withUploads(files: [path: string, blob: Blob][], save: () => PromiseLike<{ error: unknown }>) {
  try {
    await Promise.all(files.map(([path, blob]) => upload(path, blob)));
    const { error } = await save();
    if (error) throw error;
  } catch (err) {
    if (!isNetworkError(err)) await removeFiles(files.map(([path]) => path)).catch(() => {});
    throw err;
  }
}

const photoPaths = (houseId: string, roomId: string, stamp = Date.now()) => {
  const base = `${houseId}/${roomId}/${stamp}`;
  return { panorama_url: `${base}.jpg`, thumbnail_url: `${base}_thumb.jpg` };
};

/** Repetir com o mesmo id e a mesma hora é seguro: não duplica nada. */
export async function createRoom(id: string, room: NewRoom, stamp: number) {
  const paths = photoPaths(room.houseId, id, stamp);
  await withUploads([[paths.panorama_url, room.photo.panorama], [paths.thumbnail_url, room.photo.thumbnail]], async () => {
    const { error } = await supabase.from('rooms').insert({
      id,
      house_id: room.houseId,
      name: room.name.trim(),
      floor: room.floor,
      tags: room.tags,
      is_equirectangular: room.isEquirectangular,
      sort_order: room.sortOrder,
      ...paths,
    });
    return { error: error?.code === DUPLICATE ? null : error };
  });
  for (const arrow of room.arrows ?? []) {
    const { error } = await supabase.from('hotspots').insert(arrow);
    if (error && error.code !== DUPLICATE) throw error;
  }
}

/** Troca só a imagem: nome, portas e informações continuam. */
export async function replaceRoomPhoto(room: Room, photo: PreparedPhoto, isEquirectangular: boolean, keepAsBefore: boolean) {
  const before = keepAsBefore ? { before_url: room.panorama_url, before_is_equirectangular: room.is_equirectangular } : {};
  const paths = photoPaths(room.house_id, room.id);
  await withUploads([[paths.panorama_url, photo.panorama], [paths.thumbnail_url, photo.thumbnail]], () =>
    supabase.from('rooms').update({ ...paths, ...before, is_equirectangular: isEquirectangular }).eq('id', room.id),
  );
  const unused = keepAsBefore ? room.before_url : room.panorama_url;
  await removeFiles([room.thumbnail_url, ...(unused ? [unused] : [])]).catch(() => {});
}

export async function setBeforePhoto(room: Room, photo: PreparedPhoto, isEquirectangular: boolean) {
  const path = `${room.house_id}/${room.id}/antes_${Date.now()}.jpg`;
  await withUploads([[path, photo.panorama]], () =>
    supabase.from('rooms').update({ before_url: path, before_is_equirectangular: isEquirectangular }).eq('id', room.id),
  );
  if (room.before_url) await removeFiles([room.before_url]).catch(() => {});
}

export async function removeBeforePhoto(room: Room) {
  const { error } = await supabase.from('rooms').update({ before_url: null }).eq('id', room.id);
  if (error) throw error;
  if (room.before_url) await removeFiles([room.before_url]).catch(() => {});
}

export async function updateRoom(id: string, patch: Partial<Pick<Room, 'name' | 'floor' | 'tags' | 'sort_order' | 'is_equirectangular' | 'plan_x' | 'plan_y'>>) {
  const { error } = await supabase.from('rooms').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteRoom(room: Room) {
  const infos = await supabase.from('info_points').select('image_url').eq('room_id', room.id);
  if (infos.error) throw infos.error;
  const { error } = await supabase.from('rooms').delete().eq('id', room.id);
  if (error) throw error;
  await removeFiles([room.panorama_url, room.thumbnail_url, ...(room.before_url ? [room.before_url] : []), ...infos.data.flatMap((i) => i.image_url ?? [])]).catch(() => {});
}

async function removeFiles(paths: string[]) {
  if (!paths.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) throw error;
}

// ---------- Passagens ----------
export async function createHotspot(hotspot: Omit<Hotspot, 'id' | 'arrival_yaw' | 'arrival_pitch'>) {
  const { error } = await supabase.from('hotspots').insert(hotspot);
  if (error) throw error;
}

export async function updateHotspot(id: string, patch: Partial<Omit<Hotspot, 'id' | 'from_room_id'>>) {
  const { error } = await supabase.from('hotspots').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteHotspot(id: string) {
  const { error } = await supabase.from('hotspots').delete().eq('id', id);
  if (error) throw error;
}

// ---------- Pontos de informação ----------
interface InfoDraft {
  room: Room;
  existing: InfoPoint | null;
  point: SpherePoint;
  title: string;
  body: string;
  /** undefined = manter a imagem; null = tirar. */
  image: Blob | null | undefined;
}

export async function saveInfoPoint({ room, existing, point, title, body, image }: InfoDraft) {
  const files: [string, Blob][] = image ? [[`${room.house_id}/${room.id}/info_${Date.now()}.jpg`, await prepareImage(image, 1600)]] : [];
  const row = {
    title,
    body,
    yaw: point.yaw,
    pitch: point.pitch,
    ...(image === undefined ? {} : { image_url: files[0]?.[0] ?? null }),
  };
  await withUploads(files, () =>
    existing
      ? supabase.from('info_points').update(row).eq('id', existing.id)
      : supabase.from('info_points').insert({ ...row, house_id: room.house_id, room_id: room.id }),
  );
  if (image !== undefined && existing?.image_url) await removeFiles([existing.image_url]).catch(() => {});
}

export async function moveInfoPoint(id: string, point: SpherePoint) {
  const { error } = await supabase.from('info_points').update(point).eq('id', id);
  if (error) throw error;
}

export async function deleteInfoPoint(info: InfoPoint) {
  const { error } = await supabase.from('info_points').delete().eq('id', info.id);
  if (error) throw error;
  if (info.image_url) await removeFiles([info.image_url]).catch(() => {});
}

// ---------- Planta baixa ----------
export async function saveFloorPlan(houseId: string, floor: number, file: Blob, previous?: FloorPlan) {
  const path = `${houseId}/plantas/${Date.now()}.jpg`;
  await withUploads([[path, await prepareImage(file, 2000)]], () =>
    supabase.from('floor_plans').upsert({ house_id: houseId, floor, image_url: path }, { onConflict: 'house_id,floor' }),
  );
  if (previous) await removeFiles([previous.image_url]).catch(() => {});
}

export async function deleteFloorPlan(houseId: string, plan: FloorPlan) {
  const { error } = await supabase.from('floor_plans').delete().eq('house_id', houseId).eq('floor', plan.floor);
  if (error) throw error;
  await removeFiles([plan.image_url]).catch(() => {});
}

// ---------- Marca ----------
const BRANDS = 'marcas';
interface BrandRow {
  name: string;
  tagline: string;
  photo_url: string | null;
  logo_url: string | null;
  on_floor: boolean;
}
const toBrand = (row: BrandRow, photoSrc: string | null, logoSrc: string | null): Brand => ({ name: row.name, tagline: row.tagline, onFloor: row.on_floor, photoSrc, logoSrc });

async function readBrand(userId: string): Promise<BrandRow | null> {
  const { data, error } = await supabase.from('brands').select('name, tagline, photo_url, logo_url, on_floor').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function loadBrand(userId: string): Promise<Brand | null> {
  const row = await readBrand(userId);
  let brand: Brand | null = null;
  if (row) {
    const paths = [row.photo_url, row.logo_url].filter((p) => p !== null);
    const signed = paths.length ? await supabase.storage.from(BRANDS).createSignedUrls(paths, SIGNED_FOR) : { data: [], error: null };
    if (signed.error) throw signed.error;
    const src = (path: string | null) => signed.data.find((s) => s.path === path)?.signedUrl || null;
    brand = toBrand(row, src(row.photo_url), src(row.logo_url));
  }
  remember('marca', brand);
  return brand;
}

export interface BrandDraft {
  name: string;
  tagline: string;
  onFloor: boolean;
  /** undefined = manter; null = tirar. */
  photo: Blob | null | undefined;
  logo: Blob | null | undefined;
}

export async function saveBrand(userId: string, draft: BrandDraft) {
  const previous = await readBrand(userId);
  const stamp = Date.now();
  const photo = draft.photo && { path: `${userId}/foto_${stamp}.jpg`, blob: await preparePortrait(draft.photo) };
  const logo = draft.logo && { path: `${userId}/logo_${stamp}.png`, blob: await prepareLogo(draft.logo) };
  const files = [photo, logo].filter((f) => f !== null && f !== undefined);
  const row: BrandRow = {
    name: draft.name.trim(),
    tagline: draft.tagline.trim(),
    on_floor: draft.onFloor,
    photo_url: photo === undefined ? (previous?.photo_url ?? null) : (photo?.path ?? null),
    logo_url: logo === undefined ? (previous?.logo_url ?? null) : (logo?.path ?? null),
  };
  const store = supabase.storage.from(BRANDS);
  try {
    for (const { path, blob } of files) {
      const { error } = await store.upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
      if (error) throw error;
    }
    const { error } = await supabase.from('brands').upsert({ user_id: userId, ...row });
    if (error) throw error;
  } catch (err) {
    if (files.length && !isNetworkError(err)) await store.remove(files.map((f) => f.path)).catch(() => {});
    throw err;
  }
  const unused = [previous?.photo_url, previous?.logo_url].filter((p): p is string => Boolean(p) && p !== row.photo_url && p !== row.logo_url);
  if (unused.length) await store.remove(unused).catch(() => {});
}

export async function deleteBrand(userId: string) {
  const previous = await readBrand(userId);
  const { error } = await supabase.from('brands').delete().eq('user_id', userId);
  if (error) throw error;
  const files = [previous?.photo_url, previous?.logo_url].filter((p): p is string => Boolean(p));
  if (files.length) await supabase.storage.from(BRANDS).remove(files).catch(() => {});
  remember('marca', null);
}

// ---------- Links de compartilhamento ----------
export async function listLinks(houseId: string): Promise<ShareLink[]> {
  const { data, error } = await supabase
    .from('share_links').select('id, label, token, active, expires_at, has_password').eq('house_id', houseId).order('created_at');
  if (error) throw error;
  return data;
}

export async function createLink(houseId: string, link: { label: string; expiresAt: string | null; password: string }) {
  const { error } = await supabase.rpc('create_share_link', {
    p_house: houseId, p_label: link.label, p_expires_at: link.expiresAt, p_password: link.password || null,
  });
  if (error) throw error;
}

export async function setLinkActive(id: string, active: boolean) {
  const { error } = await supabase.from('share_links').update({ active }).eq('id', id);
  if (error) throw error;
}

export async function deleteLink(id: string) {
  const { error } = await supabase.from('share_links').delete().eq('id', id);
  if (error) throw error;
}

// ---------- Visitas ----------
/** Conta a visita sem identificar ninguém. Falhar aqui não atrapalha o tour. */
export function registerView(token: string, room: string, isNew: boolean) {
  void supabase.functions.invoke('tour-publico', { body: { acao: 'visita', token, room, nova: isNew } }).catch(() => {});
}

export async function loadStats(houseId: string, days: number): Promise<Stats> {
  // O dia no banco segue o horário de Brasília.
  const since = new Date(Date.now() - (days - 1) * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const all = async <T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) => {
    const rows: T[] = [];
    for (;;) {
      const { data, error } = await page(rows.length, rows.length + 999);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) return rows;
    }
  };
  const [visits, views, links, rooms] = await Promise.all([
    all((a, b) => supabase.from('visit_stats').select('link_id, visits').eq('house_id', houseId).gte('day', since).order('day').order('link_id').range(a, b)),
    all((a, b) => supabase.from('room_stats').select('room_id, views').eq('house_id', houseId).gte('day', since).order('day').order('room_id').range(a, b)),
    supabase.from('share_links').select('id, label').eq('house_id', houseId),
    supabase.from('rooms').select('id, name').eq('house_id', houseId),
  ]);
  const failed = links.error ?? rooms.error;
  if (failed) throw failed;

  const sum = (rows: [string, number][]) => {
    const totals = new Map<string, number>();
    for (const [id, n] of rows) totals.set(id, (totals.get(id) ?? 0) + n);
    return [...totals].sort((a, b) => b[1] - a[1]);
  };
  const labels = new Map((links.data ?? []).map((l) => [l.id, l.label]));
  const names = new Map((rooms.data ?? []).map((r) => [r.id, r.name]));
  const byLink = sum(visits.map((v) => [v.link_id, v.visits]));
  return {
    visits: byLink.reduce((n, [, v]) => n + v, 0),
    byLink: byLink.map(([id, n]) => ({ id, label: labels.get(id) ?? 'Link apagado', visits: n })),
    byRoom: sum(views.map((v) => [v.room_id, v.views])).map(([id, n]) => ({ id, name: names.get(id) ?? '', views: n })),
  };
}

// ---------- Equipe ----------
export async function listMembers(houseId: string): Promise<Member[]> {
  const { data, error } = await supabase.from('house_members').select('user_id, email').eq('house_id', houseId).order('created_at');
  if (error) throw error;
  return data;
}

export async function removeMember(houseId: string, userId: string) {
  const { error } = await supabase.from('house_members').delete().eq('house_id', houseId).eq('user_id', userId);
  if (error) throw error;
}

export async function createInvite(houseId: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_invite', { p_house: houseId });
  if (error) throw error;
  return data as string;
}

/** Devolve o id do imóvel. */
export async function acceptInvite(token: string): Promise<string> {
  const { data, error } = await supabase.rpc('accept_invite', { p_token: token });
  if (error) throw error;
  return data as string;
}

// ---------- IA ----------
export const suggestRoom = (image: string) =>
  callFunction<{ name: string; tags: string[]; description: string }>('sugerir-ia', { tipo: 'comodo', image });

export const suggestHouse = (title: string, rooms: Pick<Room, 'name' | 'floor' | 'tags'>[]) =>
  callFunction<{ description: string }>('sugerir-ia', {
    tipo: 'imovel',
    title,
    rooms: rooms.map(({ name, floor, tags }) => ({ name, floor, tags })),
  });

async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data as T;
  if (error instanceof FunctionsHttpError) {
    const res = error.context as Response;
    const detail = await res.json().catch(() => null);
    const message = detail?.error ?? 'O servidor não respondeu como esperado.';
    if (detail?.senha) throw new PasswordError(message);
    // Só o 404 da nossa função: sem corpo próprio, é a função que não foi publicada.
    throw res.status === 404 && detail?.error ? new NotFoundError(message) : new Error(message);
  }
  throw new Error('Sem conexão com o servidor. Tente de novo.');
}
