export interface House {
  id: string;
  title: string;
  description: string;
  purpose: 'venda' | 'aluguel' | 'temporada' | null;
  price: number | null;
  area: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  parking: number | null;
  neighborhood: string;
  /** Só números, com código do país. */
  whatsapp: string;
}

export interface HouseSummary {
  id: string;
  title: string;
  /** De outra pessoa, que convidou esta conta. */
  shared: boolean;
  roomCount: number;
  coverSrc: string | null;
}

export interface Room {
  id: string;
  house_id: string;
  name: string;
  floor: number;
  /** Caminho no bucket (dono) ou link temporário (tour público). */
  panorama_url: string;
  thumbnail_url: string;
  is_equirectangular: boolean;
  tags: string[];
  sort_order: number;
  /** Posição na planta do andar, de 0 a 1. */
  plan_x: number | null;
  plan_y: number | null;
  /** Foto antiga do mesmo cômodo, para comparar. */
  before_url: string | null;
  before_is_equirectangular: boolean;
}

/** Cômodo com os links temporários prontos para exibir. */
export interface TourRoom extends Room {
  panoramaSrc: string;
  thumbnailSrc: string;
  beforeSrc: string | null;
  /** Ainda no aparelho, esperando internet. */
  pending?: boolean;
}

export interface Hotspot {
  id: string;
  from_room_id: string;
  to_room_id: string;
  yaw: number;
  pitch: number;
  label: string;
  /** 'door': porta para outro cômodo. 'walk': seta no chão, para seguir andando. */
  kind: 'door' | 'walk';
  /** Para onde olhar ao chegar. Vazio = automático. */
  arrival_yaw: number | null;
  arrival_pitch: number | null;
}

export interface InfoPoint {
  id: string;
  room_id: string;
  yaw: number;
  pitch: number;
  title: string;
  body: string;
  image_url: string | null;
}

export interface TourInfoPoint extends InfoPoint {
  imageSrc: string | null;
}

export interface FloorPlan {
  floor: number;
  image_url: string;
}

export interface TourFloorPlan extends FloorPlan {
  imageSrc: string;
}

/** Marca de quem anuncia, mostrada ao cliente. */
export interface Brand {
  name: string;
  /** Ex.: "Corretora, CRECI 12345". */
  tagline: string;
  photoSrc: string | null;
  logoSrc: string | null;
  /** No chão das fotos 360°, no lugar da logo do app. */
  onFloor: boolean;
}

export interface Tour {
  house: House;
  /** De quem criou o imóvel. A equipe não recebe. */
  brand?: Brand | null;
  rooms: TourRoom[];
  hotspots: Hotspot[];
  infoPoints: TourInfoPoint[];
  floorPlans: TourFloorPlan[];
  /** Dono ou equipe. */
  canEdit: boolean;
  isOwner: boolean;
  /** Prazo do link público. */
  expiresAt?: string | null;
}

export interface ShareLink {
  id: string;
  label: string;
  token: string;
  active: boolean;
  expires_at: string | null;
  has_password: boolean;
}

export interface Member {
  user_id: string;
  email: string;
}

export interface Stats {
  visits: number;
  byLink: { id: string; label: string; visits: number }[];
  byRoom: { id: string; name: string; views: number }[];
}

export interface SpherePoint {
  yaw: number;
  pitch: number;
}

export interface PreparedPhoto {
  panorama: Blob;
  thumbnail: Blob;
  width: number;
  height: number;
  looksEquirectangular: boolean;
}

export interface PhotoQuality {
  /** Há o que clarear ou corrigir na cor. */
  canImprove: boolean;
  tooDark: boolean;
  blurry: boolean;
}
