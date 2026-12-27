export type HatId = 'none' | 'explorer' | 'wizard' | 'crown' | 'sunhat';
export type TrailId = 'none' | 'stardust' | 'petals' | 'aqua';
export type EmoteId =
  | 'none'
  | 'wave'
  | 'clap'
  | 'cheer'
  | 'think'
  | 'sit'
  | 'follow'
  | 'clue'
  | 'dance'
  | 'spin'
  | 'levitate';

export type AvatarModelStyle = 'stylized' | 'batik' | 'kebaya';

export interface AvatarCustomization {
  modelStyle?: AvatarModelStyle;
  outfitColor: string;
  capeColor: string;
  skinTone: string;
  hat: HatId;
  trail: TrailId;
}

export const DEFAULT_AVATAR_CUSTOMIZATION: AvatarCustomization = {
  modelStyle: 'stylized',
  outfitColor: '#2e6f9e',
  capeColor: '#e0644c',
  skinTone: '#f2c9a6',
  hat: 'explorer',
  trail: 'stardust',
};

export interface PlayerTelemetry {
  x: number;
  y: number;
  z: number;
  yaw: number;
  cameraYaw: number;
  speed: number;
  grounded: boolean;
}
