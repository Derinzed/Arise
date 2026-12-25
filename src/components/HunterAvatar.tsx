import React from 'react';
import { GEAR_BY_ID } from '../data/config/gear';
import { getRankForLevel } from '../data/config/progression';
import type { AvatarConfig } from '../types/arise';

interface Props {
  avatar: AvatarConfig;
  level: number;
  username: string;
  size?: 'sm' | 'md' | 'lg';
}

export const HunterAvatar: React.FC<Props> = ({ avatar, level, username, size = 'md' }) => {
  const rank = getRankForLevel(level);
  const armor = GEAR_BY_ID[avatar.armorId];
  const weapon = GEAR_BY_ID[avatar.weaponId];
  const cloak = GEAR_BY_ID[avatar.cloakId];

  const armorColor = armor?.accentColor ?? '#475569';
  const weaponColor = weapon?.accentColor ?? '#38BDF8';
  const hasCloak = avatar.cloakId && avatar.cloakId !== 'cloak_none';
  const cloakColor = cloak?.accentColor ?? '#0EA5E9';

  const shoulderWidth =
    avatar.bodyType === 'broad' ? 44 : avatar.bodyType === 'lean' ? 32 : 38;
  const waistWidth =
    avatar.bodyType === 'broad' ? 30 : avatar.bodyType === 'lean' ? 22 : 26;

  const dimensions =
    size === 'sm' ? 'w-16 h-16' : size === 'lg' ? 'w-52 h-60' : 'w-32 h-36';

  return (
    <div className={`relative flex flex-col items-center justify-center select-none ${dimensions}`}>
      <svg
        viewBox="0 0 200 230"
        className="w-full h-full drop-shadow-[0_0_18px_rgba(56,189,248,0.28)]"
        role="img"
        aria-label={`${username} hunter avatar, Level ${level} ${rank.rank}-Rank`}
      >
        <defs>
          <radialGradient id={`aura-${username}`} cx="50%" cy="46%" r="50%">
            <stop offset="0%" stopColor={avatar.auraColor} stopOpacity="0.34" />
            <stop offset="68%" stopColor={avatar.auraColor} stopOpacity="0.08" />
            <stop offset="100%" stopColor={avatar.auraColor} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`armor-${username}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={armorColor} stopOpacity="0.95" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="1" />
          </linearGradient>
        </defs>

        {/* Ambient System Aura Ring */}
        <circle cx="100" cy="112" r="88" fill={`url(#aura-${username})`} />
        <circle
          cx="100"
          cy="112"
          r="76"
          fill="none"
          stroke={avatar.auraColor}
          strokeOpacity="0.28"
          strokeWidth="1.2"
          strokeDasharray="6 6"
        />

        {/* Back Cloak / Mantle */}
        {hasCloak && (
          <path
            d={`M ${100 - shoulderWidth - 6} 88 L ${100 + shoulderWidth + 6} 88 L ${100 + shoulderWidth + 24} 204 L 100 192 L ${100 - shoulderWidth - 24} 204 Z`}
            fill={cloakColor}
            fillOpacity="0.4"
            stroke={cloakColor}
            strokeOpacity="0.85"
            strokeWidth="1.6"
          />
        )}

        {/* Legs */}
        <path
          d={`M ${100 - waistWidth + 3} 148 L ${100 - 15} 214 L ${100 - 3} 214 L 100 162 L ${100 + 3} 214 L ${100 + 15} 214 L ${100 + waistWidth - 3} 148 Z`}
          fill="#0F172A"
          stroke="#334155"
          strokeWidth="1.5"
        />

        {/* Torso / Equipped Armor */}
        <path
          d={`M ${100 - shoulderWidth} 88 L ${100 + shoulderWidth} 88 L ${100 + waistWidth} 152 L ${100 - waistWidth} 152 Z`}
          fill={`url(#armor-${username})`}
          stroke={armorColor}
          strokeWidth="1.8"
        />

        {/* Armor Chest Core Emblem */}
        <polygon
          points="100,98 112,114 100,130 88,114"
          fill="#060B18"
          stroke={avatar.eyeGlow}
          strokeWidth="1.6"
        />
        <polygon points="100,104 106,114 100,124 94,114" fill={avatar.eyeGlow} fillOpacity="0.85" />

        {/* Left & Right Arms */}
        <path
          d={`M ${100 - shoulderWidth} 90 L ${100 - shoulderWidth - 15} 146 L ${100 - shoulderWidth - 4} 150 L ${100 - waistWidth} 112 Z`}
          fill="#1E293B"
          stroke={armorColor}
          strokeWidth="1.3"
        />
        <path
          d={`M ${100 + shoulderWidth} 90 L ${100 + shoulderWidth + 15} 146 L ${100 + shoulderWidth + 4} 150 L ${100 + waistWidth} 112 Z`}
          fill="#1E293B"
          stroke={armorColor}
          strokeWidth="1.3"
        />

        {/* Equipped Weapon / Gear in Right Hand */}
        {avatar.weaponId !== 'weapon_wooden_practice' ? (
          <g>
            <polygon
              points={`${100 + shoulderWidth + 12},144 ${100 + shoulderWidth + 24},78 ${100 + shoulderWidth + 16},148`}
              fill={weaponColor}
              stroke="#E0F2FE"
              strokeWidth="1"
            />
            <line
              x1={100 + shoulderWidth + 6}
              y1="146"
              x2={100 + shoulderWidth + 22}
              y2="146"
              stroke="#E2E8F0"
              strokeWidth="2.5"
            />
          </g>
        ) : (
          <rect
            x={100 + shoulderWidth + 3}
            y="138"
            width="12"
            height="8"
            rx="2"
            fill="#94A3B8"
          />
        )}

        {/* Head & Neck */}
        <rect x="93" y="74" width="14" height="16" rx="4" fill="#CBD5E1" />
        <ellipse cx="100" cy="56" rx="20" ry="23" fill="#E2E8F0" />

        {/* Hair Styles */}
        {avatar.hairStyle === 'sharp' && (
          <path
            d="M78 52 C78 30 122 30 122 52 L117 44 L108 50 L100 41 L91 50 L83 44 Z"
            fill={avatar.hairColor}
          />
        )}
        {avatar.hairStyle === 'swept' && (
          <path
            d="M78 55 C76 28 124 26 123 54 C114 40 94 40 78 55 Z"
            fill={avatar.hairColor}
          />
        )}
        {avatar.hairStyle === 'short' && (
          <path
            d="M80 48 C80 30 120 30 120 48 C110 42 90 42 80 48 Z"
            fill={avatar.hairColor}
          />
        )}
        {avatar.hairStyle === 'long' && (
          <path
            d="M77 82 L77 48 C77 28 123 28 123 48 L123 82 L117 60 C108 44 92 44 83 60 Z"
            fill={avatar.hairColor}
          />
        )}

        {/* Glowing Hunter Eyes */}
        <ellipse cx="92" cy="57" rx="3.4" ry="1.8" fill={avatar.eyeGlow} />
        <ellipse cx="108" cy="57" rx="3.4" ry="1.8" fill={avatar.eyeGlow} />
      </svg>
    </div>
  );
};
