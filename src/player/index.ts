export { playerInput, createEmptyInputState, type PlayerInputState } from './input';
export { PlayerAvatar, type AvatarAnimDriver, type PlayerAvatarProps } from './PlayerAvatar';
export { PlayerController, type PlayerControllerProps } from './PlayerController';
export {
  DEFAULT_AVATAR_CUSTOMIZATION,
  type AvatarCustomization,
  type EmoteId,
  type HatId,
  type PlayerTelemetry,
  type TrailId,
} from './avatarTypes';

export interface PlayerPose {
  position: [number, number, number];
  yaw: number;
  grounded: boolean;
  locomotion: 'idle' | 'walk' | 'run' | 'jump';
}

export const DEFAULT_PLAYER_POSE: PlayerPose = {
  position: [0, 3.4, 11.2],
  yaw: 0,
  grounded: true,
  locomotion: 'idle',
};
