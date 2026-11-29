import React, { useRef, useState } from 'react';
import type { GameInputHub } from '../game/engine/input';

interface TouchControlsProps {
  inputHub: GameInputHub;
  onTriggerDash: () => void;
  onTriggerSkill: () => void;
}

const MAX_STICK_RADIUS = 42;

export const TouchControls: React.FC<TouchControlsProps> = ({
  inputHub,
  onTriggerDash,
  onTriggerSkill,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const updateStick = (clientX: number, clientY: number) => {
    if (!originRef.current) return;
    const dx = clientX - originRef.current.x;
    const dy = clientY - originRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_STICK_RADIUS, dist);
    const angle = Math.atan2(dy, dx);
    const ox = dist > 0 ? Math.cos(angle) * clamped : 0;
    const oy = dist > 0 ? Math.sin(angle) * clamped : 0;

    setKnobOffset({ x: ox, y: oy });
    inputHub.touchActive = dist > 4;
    if (dist > 4) {
      const mag = clamped / MAX_STICK_RADIUS;
      inputHub.touchMoveVector.x = Math.cos(angle) * mag;
      inputHub.touchMoveVector.y = Math.sin(angle) * mag;
    } else {
      inputHub.touchMoveVector.x = 0;
      inputHub.touchMoveVector.y = 0;
    }
  };

  const resetStick = () => {
    originRef.current = null;
    pointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    inputHub.touchActive = false;
    inputHub.touchMoveVector.x = 0;
    inputHub.touchMoveVector.y = 0;
  };

  return (
    <div className="fixed inset-x-0 bottom-14 z-30 flex items-end justify-between px-4 pointer-events-none md:hidden">
      {/* Virtual Left Movement Pad */}
      <div
        className="w-28 h-28 rounded-full border border-white/20 bg-[#0B0D12]/65 relative flex items-center justify-center pointer-events-auto touch-none"
        aria-label="Virtual Movement Stick"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pointerIdRef.current = e.pointerId;
          const rect = e.currentTarget.getBoundingClientRect();
          originRef.current = {
            x: rect.left + rect.width * 0.5,
            y: rect.top + rect.height * 0.5,
          };
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            resetStick();
          }
        }}
        onPointerCancel={resetStick}
      >
        <div
          className="w-11 h-11 rounded-full bg-[#F59E0B]/85 border border-[#FDE68A] shadow-lg"
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {/* Quick Touch Action Buttons */}
      <div className="flex flex-col gap-2.5 pointer-events-auto">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onTriggerSkill();
          }}
          className="w-14 h-14 rounded-full bg-[#0B0D12]/80 border border-[#38BDF8]/60 text-[#38BDF8] font-display font-bold text-xs shadow-lg active:scale-95"
        >
          SKILL
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onTriggerDash();
          }}
          className="w-14 h-14 rounded-full bg-[#0B0D12]/80 border border-[#F59E0B]/60 text-[#F59E0B] font-display font-bold text-xs shadow-lg active:scale-95"
        >
          DASH
        </button>
      </div>
    </div>
  );
};
