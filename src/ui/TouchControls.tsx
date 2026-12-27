import { useRef, useState, type PointerEvent } from 'react';
import { playerInput } from '../player';

const MAX_STICK_RADIUS = 44;

/**
 * Mobile / touch overlay implementing the dual-input contract:
 * - Left responsive virtual joystick
 * - Right touch camera drag area
 * - Jump & Interact (E) tactile action buttons
 */
export function TouchControls() {
  const stickPointerId = useRef<number | null>(null);
  const stickOrigin = useRef({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });

  const lookPointerId = useRef<number | null>(null);
  const lookLastPos = useRef({ x: 0, y: 0 });

  const handleStickDown = (event: PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    stickPointerId.current = event.pointerId;
    const rect = event.currentTarget.getBoundingClientRect();
    stickOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    updateStick(event.clientX, event.clientY);
  };

  const handleStickMove = (event: PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== event.pointerId) return;
    updateStick(event.clientX, event.clientY);
  };

  const handleStickUp = (event: PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== event.pointerId) return;
    stickPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    playerInput.setTouchJoystick(0, 0);
  };

  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - stickOrigin.current.x;
    const dy = clientY - stickOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_STICK_RADIUS);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;

    setKnobOffset({ x: ox, y: oy });
    const nx = ox / MAX_STICK_RADIUS;
    const ny = -oy / MAX_STICK_RADIUS;
    playerInput.setTouchJoystick(Math.abs(nx) < 0.08 ? 0 : nx, Math.abs(ny) < 0.08 ? 0 : ny);
  };

  const handleLookDown = (event: PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    lookPointerId.current = event.pointerId;
    lookLastPos.current = { x: event.clientX, y: event.clientY };
  };

  const handleLookMove = (event: PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== event.pointerId) return;
    const dx = event.clientX - lookLastPos.current.x;
    const dy = event.clientY - lookLastPos.current.y;
    lookLastPos.current = { x: event.clientX, y: event.clientY };
    playerInput.addTouchLookDelta(dx, dy);
  };

  const handleLookUp = (event: PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== event.pointerId) return;
    lookPointerId.current = null;
  };

  return (
    <div className="touch-controls" aria-label="Mobile game controls">
      {/* Right-half touch camera drag surface */}
      <div
        className="touch-look-zone"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Left virtual joystick */}
      <div
        className="virtual-joystick"
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
      >
        <div
          className="virtual-joystick-knob"
          style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
        />
      </div>

      {/* Right action buttons */}
      <div className="touch-actions">
        <button
          type="button"
          className="touch-action-btn interact"
          onPointerDown={() => playerInput.setTouchInteract(true)}
          onPointerUp={() => playerInput.setTouchInteract(false)}
          onPointerCancel={() => playerInput.setTouchInteract(false)}
        >
          E
        </button>
        <button
          type="button"
          className="touch-action-btn jump"
          onPointerDown={() => playerInput.setTouchJump(true)}
          onPointerUp={() => playerInput.setTouchJump(false)}
          onPointerCancel={() => playerInput.setTouchJump(false)}
        >
          Jump
        </button>
      </div>
    </div>
  );
}
