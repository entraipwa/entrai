import { FunctionsHttpError } from '@supabase/supabase-js';
import type { FloorPlan, Hotspot, House, HouseSummary, InfoPoint, PreparedPhoto, Room, SpherePoint, Tour } from '../types';
import { prepareImage } from './image';
import { supabase } from './supabase';

const BUCKET = 'house-photos';
const SIGNED_FOR = 24 * 60 * 60;
const HOUSE = 'id, title, description';
const ROOM = 'id, house_id, name, floor, panorama_url, thumbnail_url, is_equirectangular, tags, sort_order, plan_x, plan_y';
const HOTSPOT = 'id, from_room_id, to_room_id, yaw, pitch, label, arrival_yaw, arrival_pitch';
const INFO = 'id, room_id, yaw, pitch, title, body, image_url';

/** O imóvel não existe, ou quem pediu não tem acesso. Não adianta tentar de novo. */
export class NotFoundError extends Error {}

/** Mensagem em português para mostrar na tela. */
export function errorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? '');
  if (!navigator.onLine || /failed to fetch|networkerror|load failed/i.test(message)) return 'Sem conexão. Verifique a internet e tente de novo.';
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
  const { data, error } = await supabase
    .from('houses')
    .select(`${HOUSE}, rooms(thumbnail_url, floor, sort_order)`)
    .eq('owner_id', userId) // o RLS também mostraria os imóveis públicos de outras pessoas
    .order('created_at', { ascending: false });
  if (error) throw error;
  const covers = data.map((h) => [...h.rooms].sort(byOrder)[0]?.thumbnail_url);
  const signed = await signPaths(covers.filter((c) => c !== undefined));
  return data.map(({ rooms, ...house }, i) => ({
    ...house,
    roomCount: rooms.length,
    coverSrc: signed.get(covers[i] ?? '') ?? null,
  }));
}

export async function createHouse(title: string): Promise<string> {
  const { data, error } = await supabase.from('houses').insert({ title: title.trim() }).select('id').single();
  if (error) throw error;
  return data.id;
}

export async function updateHouse(id: string, patch: Partial<Pick<House, 'title' | 'description'>>) {
  const { error } = await supabase.from('houses').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteHouse(id: string) {
  const [rooms, infos, plans] = await Promise.all([
    supabase.from('rooms').select('panorama_url, thumbnail_url').eq('house_id', id),
    supabase.from('info_points').select('image_url').eq('house_id', id),
    supabase.from('floor_plans').select('image_url').eq('house_id', id),
  ]);
  const failed = rooms.error ?? infos.error ?? plans.error;
  if (failed) throw failed;
  await removeFiles([
    ...(rooms.data ?? []).flatMap((r) => [r.panorama_url, r.thumbnail_url]),
    ...[...(infos.data ?? []), ...(plans.data ?? [])].flatMap((i) => i.image_url ?? []),
  ]);
  const res = await supabase.from('houses').delete().eq('id', id);
  if (res.error) throw res.error;
}

// ---------- Tour ----------
export async function loadTour(houseId: string, userId: string): Promise<Tour> {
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
    ...rooms.data.flatMap((r) => [r.panorama_url, r.thumbnail_url]),
    ...infos.data.flatMap((i) => i.image_url ?? []),
    ...plans.data.map((p) => p.image_url),
  ]);
  const { owner_id, ...houseData } = house.data;
  return {
    house: houseData,
    canEdit: owner_id === userId,
    rooms: rooms.data.map((r) => ({
      ...r,
      panoramaSrc: signed.get(r.panorama_url) ?? '',
      thumbnailSrc: signed.get(r.thumbnail_url) ?? '',
    })),
    hotspots: hotspots.data.map(({ origem: _origem, ...h }) => h),
    infoPoints: infos.data.map((i) => ({ ...i, imageSrc: signed.get(i.image_url ?? '') || null })),
    floorPlans: plans.data.map((p) => ({ ...p, imageSrc: signed.get(p.image_url) ?? '' })),
  };
}

export async function loadSharedTour(token: string): Promise<Tour> {
  const data = await callFunction<{ house: House; rooms: Room[]; hotspots: Hotspot[]; infoPoints: InfoPoint[]; floorPlans: FloorPlan[] }>('tour-publico', { token });
  return {
    ...data,
    canEdit: false,
    rooms: data.rooms.map((r) => ({ ...r, panoramaSrc: r.panorama_url, thumbnailSrc: r.thumbnail_url })),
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
}

async function upload(path: string, blob: Blob) {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
}

/**
 * Envia os arquivos e só então grava no banco. Se algo falhar no meio, apaga o
 * que subiu, para não deixar foto solta no Storage.
 */
async function withUploads(files: [path: string, blob: Blob][], save: () => PromiseLike<{ error: unknown }>) {
  try {
    await Promise.all(files.map(([path, blob]) => upload(path, blob)));
    const { error } = await save();
    if (error) throw error;
  } catch (err) {
    await removeFiles(files.map(([path]) => path)).catch(() => {});
    throw err;
  }
}

const photoPaths = (houseId: string, roomId: string) => {
  const base = `${houseId}/${roomId}/${Date.now()}`;
  return { panorama_url: `${base}.jpg`, thumbnail_url: `${base}_thumb.jpg` };
};

export async function createRoom(room: NewRoom): Promise<string> {
  const id = crypto.randomUUID();
  const paths = photoPaths(room.houseId, id);
  await withUploads([[paths.panorama_url, room.photo.panorama], [paths.thumbnail_url, room.photo.thumbnail]], () =>
    supabase.from('rooms').insert({
      id,
      house_id: room.houseId,
      name: room.name.trim(),
      floor: room.floor,
      tags: room.tags,
      is_equirectangular: room.isEquirectangular,
      sort_order: room.sortOrder,
      ...paths,
    }),
  );
  return id;
}

/** Troca só a imagem: nome, portas e informações continuam. */
export async function replaceRoomPhoto(room: Room, photo: PreparedPhoto, isEquirectangular: boolean) {
  const paths = photoPaths(room.house_id, room.id);
  await withUploads([[paths.panorama_url, photo.panorama], [paths.thumbnail_url, photo.thumbnail]], () =>
    supabase.from('rooms').update({ ...paths, is_equirectangular: isEquirectangular }).eq('id', room.id),
  );
  await removeFiles([room.panorama_url, room.thumbnail_url]).catch(() => {});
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
  await removeFiles([room.panorama_url, room.thumbnail_url, ...infos.data.flatMap((i) => i.image_url ?? [])]).catch(() => {});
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

// ---------- Link público ----------
async function shareRpc(name: 'get_share_token' | 'enable_share' | 'disable_share', houseId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc(name, { p_house: houseId });
  if (error) throw error;
  return (data as string | null) || null;
}
export const getShareToken = (houseId: string) => shareRpc('get_share_token', houseId);
export const enableShare = (houseId: string) => shareRpc('enable_share', houseId);
export const disableShare = (houseId: string) => shareRpc('disable_share', houseId);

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
    // Só o 404 da nossa função: sem corpo próprio, é a função que não foi publicada.
    throw res.status === 404 && detail?.error ? new NotFoundError(message) : new Error(message);
  }
  throw new Error('Sem conexão com o servidor. Tente de novo.');
}
