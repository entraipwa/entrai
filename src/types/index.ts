export interface House {
  id: string;
  title: string;
  description: string;
}

export interface HouseSummary extends House {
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
}

/** Cômodo com os links temporários prontos para exibir. */
export interface TourRoom extends Room {
  panoramaSrc: string;
  thumbnailSrc: string;
}

export interface Hotspot {
  id: string;
  from_room_id: string;
  to_room_id: string;
  yaw: number;
  pitch: number;
  label: string;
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

export interface Tour {
  house: House;
  rooms: TourRoom[];
  hotspots: Hotspot[];
  infoPoints: TourInfoPoint[];
  floorPlans: TourFloorPlan[];
  canEdit: boolean;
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
