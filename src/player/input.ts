/**
 * Unified desktop + mobile player input store.
 * Desktop: WASD + mouse orbit + Space jump + E interact (+ Shift sprint)
 * Mobile:  Responsive virtual joystick + touch camera drag + Jump/Interact action buttons
 */

export interface PlayerInputState {
  /** Normalized movement vector in [-1, 1]: x = right/left, y = forward/back */
  moveX: number;
  moveY: number;
  /** Accumulated camera orbit deltas consumed each frame by the camera rig */
  lookDeltaX: number;
  lookDeltaY: number;
  /** Accumulated scroll wheel zoom delta consumed each frame */
  zoomDelta: number;
  jumpPressed: boolean;
  interactPressed: boolean;
  sprintPressed: boolean;
  grapplePressed: boolean;
}

class UnifiedInputController {
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchJump = false;
  private touchInteract = false;
  private queuedInteractTap = false;
  private queuedGrappleTap = false;
  private pendingLookX = 0;
  private pendingLookY = 0;
  private pendingZoom = 0;
  private desktopOrbitActive = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private attached = false;

  attach(): () => void {
    if (this.attached || typeof window === 'undefined') {
      return () => {};
    }
    this.attached = true;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });

    return () => {
      this.attached = false;
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.handleBlur);
      window.removeEventListener('mousedown', this.handleMouseDown);
      window.removeEventListener('mousemove', this.handleMouseMove);
      window.removeEventListener('mouseup', this.handleMouseUp);
      window.removeEventListener('wheel', this.handleWheel);
      this.keys.clear();
    };
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (event.code === 'Space') event.preventDefault();
    this.keys.add(event.code);
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.desktopOrbitActive = false;
  };

  private handleMouseDown = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (target && target.closest('.hud-interactive, button, input, .modal-card')) {
      return;
    }
    if (event.button === 0 || event.button === 2) {
      this.desktopOrbitActive = true;
      this.lastMouseX = event.clientX;
      this.lastMouseY = event.clientY;
    }
  };

  private handleMouseMove = (event: MouseEvent): void => {
    if (document.pointerLockElement) {
      this.pendingLookX += event.movementX;
      this.pendingLookY += event.movementY;
      return;
    }
    if (!this.desktopOrbitActive) return;
    this.pendingLookX += event.clientX - this.lastMouseX;
    this.pendingLookY += event.clientY - this.lastMouseY;
    this.lastMouseX = event.clientX;
    this.lastMouseY = event.clientY;
  };

  private handleMouseUp = (): void => {
    this.desktopOrbitActive = false;
  };

  private handleWheel = (event: WheelEvent): void => {
    const target = event.target as HTMLElement | null;
    if (target && target.closest('.modal-card')) return;
    this.pendingZoom += Math.sign(event.deltaY) * 0.65;
  };

  setTouchJoystick(x: number, y: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  addTouchLookDelta(dx: number, dy: number): void {
    this.pendingLookX += dx;
    this.pendingLookY += dy;
  }

  setTouchJump(pressed: boolean): void {
    this.touchJump = pressed;
  }

  setTouchInteract(pressed: boolean): void {
    this.touchInteract = pressed;
  }

  triggerInteractTap(): void {
    this.queuedInteractTap = true;
  }

  triggerGrappleTap(): void {
    this.queuedGrappleTap = true;
  }

  /**
   * Samples current input state and drains accumulated look/zoom deltas (zero-allocation friendly).
   */
  sample(out: PlayerInputState): PlayerInputState {
    const keyRight =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const keyForward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);

    let mx = keyRight + this.touchMoveX;
    let my = keyForward + this.touchMoveY;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    out.moveX = mx;
    out.moveY = my;
    out.lookDeltaX = this.pendingLookX;
    out.lookDeltaY = this.pendingLookY;
    out.zoomDelta = this.pendingZoom;
    out.jumpPressed = this.keys.has('Space') || this.touchJump;
    out.interactPressed = this.keys.has('KeyE') || this.touchInteract || this.queuedInteractTap;
    out.sprintPressed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    out.grapplePressed = this.keys.has('KeyF') || this.queuedGrappleTap;

    this.pendingLookX = 0;
    this.pendingLookY = 0;
    this.pendingZoom = 0;
    this.queuedInteractTap = false;
    this.queuedGrappleTap = false;
    return out;
  }
}

export const playerInput = new UnifiedInputController();

export function createEmptyInputState(): PlayerInputState {
  return {
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    zoomDelta: 0,
    jumpPressed: false,
    interactPressed: false,
    sprintPressed: false,
    grapplePressed: false,
  };
}
