import React from 'react';
import type { ElementType } from '../game/types';

interface IconProps {
  className?: string;
  color?: string;
}

export const AetherforgeTitleCrest: React.FC<{ className?: string }> = ({ className = 'w-full max-w-lg' }) => (
  <svg
    viewBox="0 0 540 132"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="Aetherforge: Chronicle of the Abyss"
  >
    <defs>
      <linearGradient id="crestGold" x1="0" y1="0" x2="540" y2="132" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FDE68A" />
        <stop offset="50%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
      <linearGradient id="bladeEdge" x1="48" y1="12" x2="48" y2="96" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F8FAFC" />
        <stop offset="100%" stopColor="#94A3B8" />
      </linearGradient>
    </defs>

    {/* Forged Anvil & Blade Emblem */}
    <g transform="translate(8, 14)">
      <polygon
        points="46,4 82,26 82,70 46,94 10,70 10,26"
        fill="#11151F"
        stroke="url(#crestGold)"
        strokeWidth="2.5"
      />
      <polygon
        points="46,12 73,29 73,67 46,85 19,67 19,29"
        fill="none"
        stroke="rgba(245, 158, 11, 0.35)"
        strokeWidth="1"
      />
      {/* Vertical Greatsword Silhouette */}
      <path
        d="M46 15 L52 34 L49 62 L57 62 L57 67 L49 67 L49 80 L43 80 L43 67 L35 67 L35 62 L43 62 L40 34 Z"
        fill="url(#bladeEdge)"
        stroke="#07090E"
        strokeWidth="1.5"
      />
      {/* Molten Core Diamond */}
      <polygon points="46,37 54,47 46,57 38,47" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.2" />
    </g>

    {/* Primary Display Lockup */}
    <text
      x="114"
      y="64"
      fill="url(#crestGold)"
      fontFamily="Cinzel, Georgia, serif"
      fontWeight="800"
      fontSize="40"
      letterSpacing="3"
      stroke="#07090E"
      strokeWidth="5"
      paintOrder="stroke fill"
    >
      AETHERFORGE
    </text>

    {/* Ornamental Hairline Divider */}
    <line x1="116" y1="78" x2="518" y2="78" stroke="rgba(245, 158, 11, 0.45)" strokeWidth="1.2" />
    <polygon points="116,78 122,74 128,78 122,82" fill="#F59E0B" />
    <polygon points="506,78 512,74 518,78 512,82" fill="#F59E0B" />

    {/* Subtitle Lockup */}
    <text
      x="118"
      y="102"
      fill="#CBD5E1"
      fontFamily="Cinzel, Georgia, serif"
      fontWeight="600"
      fontSize="15.5"
      letterSpacing="4.5"
      stroke="#07090E"
      strokeWidth="3"
      paintOrder="stroke fill"
    >
      CHRONICLE OF THE ABYSS
    </text>
  </svg>
);

export const ElementIcon: React.FC<{ element: ElementType; className?: string }> = ({
  element,
  className = 'w-4 h-4',
}) => {
  switch (element) {
    case 'pyro':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M12 2C12 2 18 7.5 18 13.5C18 17.5 15.3 21 12 21C8.7 21 6 17.5 6 13.5C6 11 7.2 8.7 8.4 7.3C8.5 9.2 9.7 10.4 10.5 10.4C10.5 7.2 12 2 12 2Z"
            fill="#F59E0B"
            stroke="#07090E"
            strokeWidth="1.6"
          />
          <path d="M12 11.5C13.6 13 14.3 15.2 13.5 17.2C12.8 18.4 11.2 18.4 10.5 17.2C9.8 15.8 10.6 13.2 12 11.5Z" fill="#FEF08A" />
        </svg>
      );
    case 'cryo':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M12 2V22M3.34 7L20.66 17M20.66 7L3.34 17"
            stroke="#7DD3FC"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <polygon points="12,7 16,12 12,17 8,12" fill="#38BDF8" stroke="#07090E" strokeWidth="1.3" />
        </svg>
      );
    case 'volt':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <polygon
            points="13.5,2 5,13.5 11.5,13.5 10.5,22 19,10.5 12.5,10.5"
            fill="#22D3EE"
            stroke="#07090E"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'void':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="12" cy="12" r="8.5" fill="#4C1D95" stroke="#C084FC" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="4" fill="#090B10" stroke="#F3E8FF" strokeWidth="1.2" />
        </svg>
      );
    case 'venom':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M12 3C12 3 17.5 10.2 17.5 14.5C17.5 17.8 15 20.5 12 20.5C9 20.5 6.5 17.8 6.5 14.5C6.5 10.2 12 3 12 3Z"
            fill="#84CC16"
            stroke="#07090E"
            strokeWidth="1.6"
          />
          <circle cx="10.2" cy="14.5" r="1.4" fill="#ECFCCB" />
        </svg>
      );
    case 'arcane':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <polygon
            points="12,2 14.8,9.2 22,12 14.8,14.8 12,22 9.2,14.8 2,12 9.2,9.2"
            fill="#818CF8"
            stroke="#07090E"
            strokeWidth="1.5"
          />
          <circle cx="12" cy="12" r="2.2" fill="#E0E7FF" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M18 3L21 6L9 18L5 19L6 15L18 3Z"
            fill="#E2E8F0"
            stroke="#07090E"
            strokeWidth="1.6"
          />
        </svg>
      );
  }
};

export const VitalityHeartIcon: React.FC<IconProps> = ({ className = 'w-5 h-5', color = '#E11D48' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M12 20.5C12 20.5 4 14.8 4 9.2C4 6.2 6.3 4 9 4C10.6 4 11.5 4.8 12 5.7C12.5 4.8 13.4 4 15 4C17.7 4 20 6.2 20 9.2C20 14.8 12 20.5 12 20.5Z"
      fill={color}
      stroke="#07090E"
      strokeWidth="1.8"
    />
    <path d="M7.5 7.5C8.2 6.8 9.2 6.6 10 7" stroke="#FDA4AF" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const GoldCoinIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <circle cx="12" cy="12" r="9" fill="#FACC15" stroke="#07090E" strokeWidth="1.8" />
    <circle cx="12" cy="12" r="5.5" fill="none" stroke="#854D0E" strokeWidth="1.4" />
    <path d="M12 8.5V15.5" stroke="#FEF9C3" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const AetherShardIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <polygon
      points="12,2 19,12 12,22 5,12"
      fill="#38BDF8"
      stroke="#07090E"
      strokeWidth="1.8"
    />
    <polygon points="12,5.5 15.5,12 12,18.5 12,12" fill="#BAE6FD" />
  </svg>
);

export const SkullKillIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M12 3C7.5 3 4.5 6.3 4.5 10.4C4.5 13.1 6 15.3 7.8 16.5V19.5H16.2V16.5C18 15.3 19.5 13.1 19.5 10.4C19.5 6.3 16.5 3 12 3Z"
      fill="#E2E8F0"
      stroke="#07090E"
      strokeWidth="1.7"
    />
    <circle cx="9.2" cy="11" r="1.6" fill="#07090E" />
    <circle cx="14.8" cy="11" r="1.6" fill="#07090E" />
  </svg>
);

export const WeaponSlotGlyph: React.FC<{ element: ElementType; isEvolution?: boolean; className?: string }> = ({
  element,
  isEvolution = false,
  className = 'w-5 h-5',
}) => (
  <div className="relative flex items-center justify-center">
    <ElementIcon element={element} className={className} />
    {isEvolution && (
      <span
        className="absolute -top-1 -right-1 w-2 h-2 rotate-45 bg-[#FDE047] border border-[#07090E]"
        aria-hidden="true"
      />
    )}
  </div>
);
