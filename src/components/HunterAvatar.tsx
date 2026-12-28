import React, { useId } from 'react';
import { GEAR_BY_ID } from '../data/config/gear';
import { getRankForLevel } from '../data/config/progression';
import type {
  AvatarAuraStyle,
  AvatarConfig,
  AvatarEyeStyle,
  AvatarFaceMark,
  AvatarHairStyle,
  AvatarHeadwear,
} from '../types/arise';

interface Props {
  avatar: AvatarConfig;
  level: number;
  username: string;
  size?: 'sm' | 'md' | 'lg';
}

function darkenHex(hex: string, amount = 0.24): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#0F172A';
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) return '#0F172A';
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function lightenHex(hex: string, amount = 0.22): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#F8FAFC';
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) return '#F8FAFC';
  const r = Math.min(255, Math.round(((num >> 16) & 255) + (255 - ((num >> 16) & 255)) * amount));
  const g = Math.min(255, Math.round(((num >> 8) & 255) + (255 - ((num >> 8) & 255)) * amount));
  const b = Math.min(255, Math.round((num & 255) + (255 - (num & 255)) * amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export const HunterAvatar: React.FC<Props> = ({ avatar, level, username, size = 'md' }) => {
  const uid = useId().replace(/:/g, '');
  const rank = getRankForLevel(level);
  const armor = GEAR_BY_ID[avatar.armorId];
  const weapon = GEAR_BY_ID[avatar.weaponId];
  const cloak = GEAR_BY_ID[avatar.cloakId];

  const armorColor = armor?.accentColor ?? '#475569';
  const armorDark = darkenHex(armorColor, 0.55);
  const weaponColor = weapon?.accentColor ?? '#38BDF8';
  const hasCloak = Boolean(avatar.cloakId && avatar.cloakId !== 'cloak_none');
  const cloakColor = cloak?.accentColor ?? '#0EA5E9';
  const cloakDark = darkenHex(cloakColor, 0.58);

  const skinColor = avatar.skinTone ?? '#F2CFAF';
  const skinShadow = darkenHex(skinColor, 0.22);
  const skinDeepShadow = darkenHex(skinColor, 0.34);

  const hairColor = avatar.hairColor || '#0F172A';
  const hairShadow = darkenHex(hairColor, 0.38);
  const hairHighlight = lightenHex(hairColor, 0.35);

  const hairStyle: AvatarHairStyle = avatar.hairStyle || 'sharp';
  const eyeStyle: AvatarEyeStyle = avatar.eyeStyle ?? 'sharp';
  const faceMark: AvatarFaceMark = avatar.faceMark ?? 'none';
  const headwear: AvatarHeadwear = avatar.headwear ?? 'none';
  const auraStyle: AvatarAuraStyle = avatar.auraStyle ?? 'ring';

  const shoulderW = avatar.bodyType === 'broad' ? 44 : avatar.bodyType === 'lean' ? 33 : 38;
  const waistW = avatar.bodyType === 'broad' ? 27 : avatar.bodyType === 'lean' ? 20 : 23;
  const armThick = avatar.bodyType === 'broad' ? 12 : avatar.bodyType === 'lean' ? 9 : 10.5;

  const isHeavyWeapon =
    avatar.weaponId.includes('greatsword') ||
    avatar.weaponId.includes('monarch') ||
    avatar.weaponId.includes('sovereign') ||
    avatar.weaponId.includes('knight');
  const isDaggerWeapon =
    avatar.weaponId.includes('dagger') ||
    avatar.weaponId.includes('fang') ||
    avatar.weaponId.includes('kasaka');

  const dimensions =
    size === 'sm' ? 'w-16 h-16' : size === 'lg' ? 'w-56 h-64' : 'w-32 h-36';

  const auraGradId = `aura-${uid}`;
  const armorGradId = `armor-${uid}`;
  const skinGradId = `skin-${uid}`;
  const hairGradId = `hair-${uid}`;
  const cloakGradId = `cloak-${uid}`;
  const weaponGradId = `weapon-${uid}`;
  const eyeGlowFilterId = `eyeglow-${uid}`;
  const headClipId = `headclip-${uid}`;

  // Shared anatomical anime head silhouette (cx=100, temples x=80..120, chin y=79)
  const headContourPath =
    'M 80 49 C 80 32 88 27 100 27 C 112 27 120 32 120 49 L 119 60 C 118 66.5 111 72.5 100 79 C 89 72.5 82 66.5 81 60 Z';

  return (
    <div className={`relative flex flex-col items-center justify-center select-none ${dimensions}`}>
      <svg
        viewBox="0 0 200 240"
        className="w-full h-full drop-shadow-[0_0_18px_rgba(56,189,248,0.26)]"
        role="img"
        aria-label={`${username} hunter avatar, Level ${level} ${rank.rank}-Rank`}
      >
        <defs>
          <radialGradient id={auraGradId} cx="50%" cy="46%" r="52%">
            <stop offset="0%" stopColor={avatar.auraColor} stopOpacity="0.42" />
            <stop offset="58%" stopColor={avatar.auraColor} stopOpacity="0.12" />
            <stop offset="100%" stopColor={avatar.auraColor} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={armorGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={lightenHex(armorColor, 0.14)} />
            <stop offset="48%" stopColor={armorColor} />
            <stop offset="100%" stopColor={armorDark} />
          </linearGradient>
          <linearGradient id={skinGradId} x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor={lightenHex(skinColor, 0.08)} />
            <stop offset="65%" stopColor={skinColor} />
            <stop offset="100%" stopColor={skinShadow} />
          </linearGradient>
          <linearGradient id={hairGradId} x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor={lightenHex(hairColor, 0.14)} />
            <stop offset="52%" stopColor={hairColor} />
            <stop offset="100%" stopColor={hairShadow} />
          </linearGradient>
          <linearGradient id={cloakGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={cloakColor} stopOpacity="0.92" />
            <stop offset="100%" stopColor={cloakDark} stopOpacity="0.96" />
          </linearGradient>
          <linearGradient id={weaponGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="45%" stopColor={weaponColor} />
            <stop offset="100%" stopColor={darkenHex(weaponColor, 0.45)} />
          </linearGradient>
          <filter id={eyeGlowFilterId} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="1.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <clipPath id={headClipId}>
            <path d={headContourPath} />
          </clipPath>
        </defs>

        {/* ============================================================
            LAYER 1: AMBIENT AURA & LEVEL-UNLOCKED AURA STYLES
           ============================================================ */}
        <circle cx="100" cy="116" r="92" fill={`url(#${auraGradId})`} />

        {auraStyle === 'ring' && (
          <g opacity="0.65">
            <circle
              cx="100"
              cy="116"
              r="78"
              fill="none"
              stroke={avatar.auraColor}
              strokeOpacity="0.34"
              strokeWidth="1.4"
              strokeDasharray="8 6"
            />
            <circle
              cx="100"
              cy="116"
              r="68"
              fill="none"
              stroke={avatar.auraColor}
              strokeOpacity="0.18"
              strokeWidth="1"
            />
          </g>
        )}

        {auraStyle === 'wisps' && (
          <g fill={avatar.auraColor}>
            <path d="M 38 175 C 32 148 44 134 39 110 C 46 128 48 152 44 176 Z" opacity="0.45" />
            <path d="M 162 178 C 169 150 156 132 162 104 C 154 126 151 154 157 179 Z" opacity="0.45" />
            <circle cx="42" cy="88" r="3" opacity="0.7" />
            <circle cx="158" cy="76" r="2.6" opacity="0.75" />
            <circle cx="52" cy="54" r="2.2" opacity="0.6" />
            <circle cx="147" cy="48" r="2.8" opacity="0.65" />
            <circle cx="31" cy="126" r="2" opacity="0.55" />
            <circle cx="170" cy="136" r="2.2" opacity="0.55" />
          </g>
        )}

        {auraStyle === 'flames' && (
          <g>
            <path
              d="M 46 198 C 28 164 46 134 38 96 C 54 114 55 92 64 62 C 74 90 80 78 100 44 C 118 76 126 88 138 60 C 145 90 150 110 163 94 C 156 132 173 162 154 198 Z"
              fill={avatar.auraColor}
              fillOpacity="0.22"
              stroke={avatar.auraColor}
              strokeOpacity="0.52"
              strokeWidth="1.3"
            />
            <path
              d="M 58 192 C 48 160 60 132 58 104 C 72 118 82 94 100 66 C 118 94 128 118 142 104 C 140 132 152 160 142 192 Z"
              fill={avatar.auraColor}
              fillOpacity="0.18"
            />
          </g>
        )}

        {auraStyle === 'lightning' && (
          <g fill="none" stroke={avatar.auraColor} strokeLinecap="round" strokeLinejoin="round">
            <polyline points="42,172 52,144 40,136 58,104 46,98 62,64" strokeWidth="2.1" opacity="0.8" />
            <polyline points="158,170 147,140 161,130 143,96 156,88 139,58" strokeWidth="2.1" opacity="0.8" />
            <polyline points="68,42 84,32 90,40 110,26 116,35 134,42" strokeWidth="1.5" opacity="0.65" />
            <circle cx="100" cy="116" r="82" strokeOpacity="0.24" strokeWidth="1.1" strokeDasharray="4 10" />
          </g>
        )}

        {auraStyle === 'monarch_eclipse' && (
          <g>
            <circle cx="100" cy="84" r="56" fill="#020617" fillOpacity="0.55" stroke={avatar.auraColor} strokeWidth="2.2" strokeOpacity="0.85" />
            <circle cx="100" cy="84" r="64" fill="none" stroke={avatar.auraColor} strokeWidth="1.1" strokeOpacity="0.45" strokeDasharray="12 5" />
            <ellipse
              cx="100"
              cy="126"
              rx="82"
              ry="24"
              fill="none"
              stroke={avatar.auraColor}
              strokeWidth="1.4"
              strokeOpacity="0.48"
              transform="rotate(-14 100 126)"
            />
            <ellipse
              cx="100"
              cy="126"
              rx="82"
              ry="24"
              fill="none"
              stroke={avatar.eyeGlow}
              strokeWidth="1.1"
              strokeOpacity="0.38"
              transform="rotate(14 100 126)"
            />
          </g>
        )}

        {/* ============================================================
            LAYER 2: FLOWING BACK CLOAK / HUNTER MANTLE
           ============================================================ */}
        {hasCloak && (
          <g>
            <path
              d={`M ${100 - shoulderW - 7} 92 L ${100 + shoulderW + 7} 92 L ${100 + shoulderW + 28} 214 L ${100 + shoulderW + 10} 202 L 100 218 L ${100 - shoulderW - 10} 202 L ${100 - shoulderW - 28} 214 Z`}
              fill={`url(#${cloakGradId})`}
              stroke={cloakColor}
              strokeOpacity="0.85"
              strokeWidth="1.5"
            />
            <path
              d={`M ${100 - shoulderW + 2} 95 L ${100 - shoulderW - 14} 200 M ${100 + shoulderW - 2} 95 L ${100 + shoulderW + 14} 200`}
              stroke="#020617"
              strokeOpacity="0.4"
              strokeWidth="1.5"
            />
          </g>
        )}

        {/* ============================================================
            LAYER 3: BACK HAIR LAYER (Strictly BEHIND head, ears & neck!)
           ============================================================ */}
        {hairStyle === 'sharp' && (
          <path
            d="M 76 47 C 75 26 88 21 100 21 C 112 21 125 26 124 47 L 126 70 L 120 79 L 116 72 L 114 82 L 86 82 L 84 72 L 80 79 L 74 70 Z"
            fill={hairShadow}
            stroke="#020617"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
        )}

        {hairStyle === 'swept' && (
          <path
            d="M 76 48 C 75 26 88 21 100 21 C 113 21 125 27 124 49 L 125 74 L 116 82 L 84 82 L 75 74 Z"
            fill={hairShadow}
            stroke="#020617"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
        )}

        {hairStyle === 'short' && (
          <path
            d="M 78 49 C 78 27 88 22 100 22 C 112 22 122 27 122 49 L 121 67 L 79 67 Z"
            fill={hairShadow}
            stroke="#020617"
            strokeOpacity="0.5"
            strokeWidth="1.2"
          />
        )}

        {hairStyle === 'long' && (
          <path
            d="M 76 47 C 75 25 87 20 100 20 C 113 20 125 25 124 47 C 127 76 132 106 136 128 L 123 122 L 118 134 L 106 125 L 94 125 L 82 134 L 77 122 L 64 128 C 68 106 73 76 76 47 Z"
            fill={hairShadow}
            stroke="#020617"
            strokeOpacity="0.6"
            strokeWidth="1.3"
          />
        )}

        {hairStyle === 'wolfcut' && (
          <path
            d="M 76 46 C 74 25 87 20 100 20 C 113 20 126 25 124 46 L 129 73 L 136 86 L 125 86 L 131 104 L 116 97 L 111 107 L 89 107 L 84 97 L 69 104 L 75 86 L 64 86 L 71 73 Z"
            fill={hairShadow}
            stroke="#020617"
            strokeOpacity="0.6"
            strokeWidth="1.3"
          />
        )}

        {hairStyle === 'ponytail' && (
          <g>
            {/* Dynamic Sweeping High Ponytail */}
            <path
              d="M 111 28 C 128 22 144 38 147 68 C 150 92 144 114 134 126 C 135 108 133 90 126 76 C 124 94 121 106 115 114 C 119 92 119 64 112 42 Z"
              fill={`url(#${hairGradId})`}
              stroke="#020617"
              strokeOpacity="0.6"
              strokeWidth="1.3"
            />
            <ellipse cx="114" cy="33" rx="5.5" ry="3.5" fill={avatar.eyeGlow} stroke="#020617" strokeWidth="1" transform="rotate(-24 114 33)" />
            <path
              d="M 78 48 C 78 26 88 22 100 22 C 112 22 122 26 122 48 L 120 70 L 80 70 Z"
              fill={hairShadow}
            />
          </g>
        )}

        {hairStyle === 'spiky' && (
          <path
            d="M 74 52 L 64 40 L 75 37 L 68 22 L 84 26 L 87 12 L 99 21 L 106 11 L 114 24 L 129 19 L 123 36 L 136 39 L 125 53 L 132 69 L 120 78 L 80 78 L 68 69 Z"
            fill={hairShadow}
            stroke="#020617"
            strokeOpacity="0.6"
            strokeWidth="1.3"
          />
        )}

        {hairStyle === 'monarch' && (
          <path
            d="M 74 44 L 66 31 L 78 28 C 82 18 92 14 100 17 C 108 14 118 18 122 28 L 134 31 L 126 44 C 134 68 142 98 144 130 L 129 120 L 123 136 L 108 122 L 92 122 L 77 136 L 71 120 L 56 130 C 58 98 66 68 74 44 Z"
            fill={hairShadow}
            stroke="#020617"
            strokeOpacity="0.65"
            strokeWidth="1.3"
          />
        )}

        {/* Headband trailing ribbons behind left ear */}
        {headwear === 'headband' && (
          <path
            d="M 78 42 C 66 46 58 58 53 74 L 61 70 C 65 59 71 50 79 47 Z"
            fill={avatar.eyeGlow}
            fillOpacity="0.88"
            stroke="#020617"
            strokeWidth="1"
          />
        )}

        {/* ============================================================
            LAYER 4: ANIME HUNTER BODY, LEGS, ARMOR COAT & WEAPON
           ============================================================ */}
        {/* Tactical Legs & Combat Boots */}
        <g>
          <path
            d={`M ${100 - waistW + 2} 154 L ${100 - 18} 224 L ${100 - 4} 224 L 100 172 L ${100 + 4} 224 L ${100 + 18} 224 L ${100 + waistW - 2} 154 Z`}
            fill="#0B1224"
            stroke="#334155"
            strokeWidth="1.4"
          />
          {/* Knee armor plates */}
          <polygon points={`${100 - 15},188 ${100 - 7},184 ${100 - 6},198 ${100 - 14},201`} fill={armorDark} stroke={armorColor} strokeWidth="1" />
          <polygon points={`${100 + 15},188 ${100 + 7},184 ${100 + 6},198 ${100 + 14},201`} fill={armorDark} stroke={armorColor} strokeWidth="1" />
        </g>

        {/* Equipped Weapon in Right Hand (layered with arm) */}
        {avatar.weaponId !== 'weapon_wooden_practice' ? (
          <g>
            {isHeavyWeapon ? (
              <g>
                {/* Anime Greatsword / Monarch Blade */}
                <polygon
                  points={`${100 + shoulderW + 10},156 ${100 + shoulderW + 26},56 ${100 + shoulderW + 34},72 ${100 + shoulderW + 19},158`}
                  fill={`url(#${weaponGradId})`}
                  stroke="#E0F2FE"
                  strokeWidth="1.1"
                />
                <line
                  x1={100 + shoulderW + 15}
                  y1="152"
                  x2={100 + shoulderW + 27}
                  y2="76"
                  stroke="#FFFFFF"
                  strokeOpacity="0.65"
                  strokeWidth="1.4"
                />
                <polygon
                  points={`${100 + shoulderW + 3},154 ${100 + shoulderW + 25},158 ${100 + shoulderW + 23},163 ${100 + shoulderW + 2},159`}
                  fill="#0F172A"
                  stroke={weaponColor}
                  strokeWidth="1.3"
                />
                <line
                  x1={100 + shoulderW + 13}
                  y1="160"
                  x2={100 + shoulderW + 10}
                  y2="177"
                  stroke="#475569"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </g>
            ) : isDaggerWeapon ? (
              <g>
                {/* Twin-Edge Anime Assassin Fang Dagger */}
                <path
                  d={`M ${100 + shoulderW + 11} 152 L ${100 + shoulderW + 25} 102 L ${100 + shoulderW + 22} 138 L ${100 + shoulderW + 17} 154 Z`}
                  fill={`url(#${weaponGradId})`}
                  stroke="#E0F2FE"
                  strokeWidth="1"
                />
                <line
                  x1={100 + shoulderW + 5}
                  y1="152"
                  x2={100 + shoulderW + 22}
                  y2="155"
                  stroke={weaponColor}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </g>
            ) : (
              <g>
                {/* Hunter Katana / Mana Blade */}
                <polygon
                  points={`${100 + shoulderW + 11},153 ${100 + shoulderW + 26},74 ${100 + shoulderW + 29},84 ${100 + shoulderW + 17},155`}
                  fill={`url(#${weaponGradId})`}
                  stroke="#E0F2FE"
                  strokeWidth="1"
                />
                <line
                  x1={100 + shoulderW + 5}
                  y1="153"
                  x2={100 + shoulderW + 23}
                  y2="156"
                  stroke="#E2E8F0"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              </g>
            )}
          </g>
        ) : (
          <g>
            {/* Starter Hand Wraps */}
            <rect
              x={100 + shoulderW + 3}
              y="148"
              width="12"
              height="9"
              rx="3"
              fill="#CBD5E1"
              stroke="#64748B"
              strokeWidth="1"
            />
          </g>
        )}

        {/* Left & Right Hunter Arms */}
        <path
          d={`M ${100 - shoulderW + 2} 94 L ${100 - shoulderW - armThick - 4} 152 L ${100 - shoulderW - 2} 156 L ${100 - waistW} 118 Z`}
          fill="#111C33"
          stroke={armorColor}
          strokeWidth="1.3"
        />
        <path
          d={`M ${100 + shoulderW - 2} 94 L ${100 + shoulderW + armThick + 4} 152 L ${100 + shoulderW + 2} 156 L ${100 + waistW} 118 Z`}
          fill="#111C33"
          stroke={armorColor}
          strokeWidth="1.3"
        />

        {/* Sculpted Hunter Armor Torso + High Anime Collar */}
        <path
          d={`M ${100 - shoulderW} 92 Q 100 84 ${100 + shoulderW} 92 L ${100 + waistW} 156 L ${100 - waistW} 156 Z`}
          fill={`url(#${armorGradId})`}
          stroke={armorColor}
          strokeWidth="1.6"
        />
        {/* High Hunter Jacket Collar */}
        <path
          d="M 85 88 L 91 77 L 100 94 L 109 77 L 115 88 L 100 100 Z"
          fill="#0B1326"
          stroke={armorColor}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        {/* Layered Shoulder Pauldrons */}
        <path
          d={`M ${100 - shoulderW - 7} 95 Q ${100 - shoulderW + 4} 83 ${100 - shoulderW + 17} 91 L ${100 - shoulderW + 11} 106 L ${100 - shoulderW - 6} 105 Z`}
          fill={armorColor}
          stroke="#020617"
          strokeWidth="1.2"
        />
        <path
          d={`M ${100 + shoulderW + 7} 95 Q ${100 + shoulderW - 4} 83 ${100 + shoulderW - 17} 91 L ${100 + shoulderW - 11} 106 L ${100 + shoulderW + 6} 105 Z`}
          fill={armorColor}
          stroke="#020617"
          strokeWidth="1.2"
        />
        {/* V-Shaped Tactical Chest Seam & Glowing Mana Core */}
        <path
          d={`M ${100 - shoulderW + 12} 96 L 100 134 L ${100 + shoulderW - 12} 96`}
          fill="none"
          stroke="#020617"
          strokeOpacity="0.55"
          strokeWidth="2"
        />
        <polygon
          points="100,104 109,117 100,130 91,117"
          fill="#050B18"
          stroke={avatar.eyeGlow}
          strokeWidth="1.5"
        />
        <polygon
          points="100,109 105,117 100,125 95,117"
          fill={avatar.eyeGlow}
          filter={`url(#${eyeGlowFilterId})`}
        />
        {/* Tactical Belt & Waist Coat Tails */}
        <rect
          x={100 - waistW - 1}
          y="148"
          width={(waistW + 1) * 2}
          height="9"
          rx="2"
          fill="#090F1E"
          stroke={armorColor}
          strokeWidth="1.2"
        />
        <rect x="95" y="149" width="10" height="7" rx="1.5" fill={avatar.eyeGlow} fillOpacity="0.85" />

        {/* ============================================================
            LAYER 5: NECK, CHIN SHADOW, EARS & SHARP ANIME HEAD CONTOUR
           ============================================================ */}
        {/* Neck */}
        <path
          d="M 93 74 L 107 74 L 108 93 L 100 98 L 92 93 Z"
          fill={skinColor}
          stroke="#020617"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
        {/* Chin Cast Shadow on Neck */}
        <path d="M 93 74 Q 100 84 107 74 L 107 83 Q 100 88 93 83 Z" fill={skinDeepShadow} fillOpacity="0.7" />

        {/* Ears (flush against head temples) */}
        <path
          d="M 80.5 52 C 76.5 52 76.5 62.5 81 63.5 Z"
          fill={skinShadow}
          stroke="#020617"
          strokeOpacity="0.4"
          strokeWidth="1"
        />
        <path
          d="M 119.5 52 C 123.5 52 123.5 62.5 119 63.5 Z"
          fill={skinShadow}
          stroke="#020617"
          strokeOpacity="0.4"
          strokeWidth="1"
        />

        {/* Anime Head Silhouette */}
        <path
          d={headContourPath}
          fill={`url(#${skinGradId})`}
          stroke="#020617"
          strokeOpacity="0.55"
          strokeWidth="1.2"
        />
        {/* Subtle Cheek & Forehead Cel Shading (clipped inside head) */}
        <g clipPath={`url(#${headClipId})`}>
          <path d="M 80 27 L 86 27 L 85 78 L 79 78 Z" fill={skinShadow} fillOpacity="0.35" />
          <path d="M 114 27 L 120 27 L 121 78 L 115 78 Z" fill={skinShadow} fillOpacity="0.35" />
          <path d="M 80 27 L 120 27 L 120 44 Q 100 40 80 44 Z" fill={skinShadow} fillOpacity="0.28" />

          {/* LAYER 6: FACE MARKS / SCARS / RUNES (Clipped strictly onto the face!) */}
          {faceMark === 'cheek_scar' && (
            <g stroke="#9F1239" strokeLinecap="round">
              <line x1="106" y1="62" x2="115" y2="66.5" strokeWidth="1.8" opacity="0.85" />
              <line x1="108.5" y1="61.5" x2="107" y2="65" strokeWidth="1" opacity="0.7" />
              <line x1="112" y1="63" x2="110.5" y2="66.8" strokeWidth="1" opacity="0.7" />
            </g>
          )}
          {faceMark === 'eye_scar' && (
            <path
              d="M 109.5 46 L 107.5 56 L 106 67"
              fill="none"
              stroke="#9F1239"
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.88"
            />
          )}
          {faceMark === 'mana_runes' && (
            <g fill="none" stroke={avatar.eyeGlow} strokeWidth="1.3" strokeLinecap="round" filter={`url(#${eyeGlowFilterId})`}>
              <polyline points="84,62 88,65 92,62" />
              <line x1="88" y1="65" x2="88" y2="68.5" />
              <polyline points="108,62 112,65 116,62" />
              <line x1="112" y1="65" x2="112" y2="68.5" />
            </g>
          )}
          {faceMark === 'shadow_veins' && (
            <g fill="none" stroke={avatar.auraColor} strokeWidth="1.2" strokeLinecap="round" opacity="0.88">
              <path d="M 81 66 L 86 63 L 89 59" />
              <path d="M 85 64 L 88 68" />
              <path d="M 119 65 L 114 62 L 111 58" />
              <path d="M 115 63 L 112 67" />
            </g>
          )}
        </g>

        {/* ============================================================
            LAYER 7: ANIME EYES, BROWS, NOSE & EXPRESSION
           ============================================================ */}
        <g>
          {/* Left & Right Anime Eyes */}
          {eyeStyle === 'calm' ? (
            <g>
              {/* Composed Narrowed Anime Eyes */}
              <path d="M 85.5 54.5 Q 90.5 53 95.5 55 L 94.5 57.5 Q 90 58 86.5 57 Z" fill="#F8FAFC" />
              <path d="M 104.5 55 Q 109.5 53 114.5 54.5 L 113.5 57 Q 110 58 105.5 57.5 Z" fill="#F8FAFC" />
              <ellipse cx="91" cy="55.8" rx="2.5" ry="1.9" fill={avatar.eyeGlow} filter={`url(#${eyeGlowFilterId})`} />
              <ellipse cx="109" cy="55.8" rx="2.5" ry="1.9" fill={avatar.eyeGlow} filter={`url(#${eyeGlowFilterId})`} />
              <circle cx="91" cy="55.8" r="1" fill="#020617" />
              <circle cx="109" cy="55.8" r="1" fill="#020617" />
              <circle cx="92" cy="55.1" r="0.65" fill="#FFFFFF" />
              <circle cx="110" cy="55.1" r="0.65" fill="#FFFFFF" />
              <path d="M 85 54.4 Q 90.5 52.6 96 54.8" fill="none" stroke="#020617" strokeWidth="1.9" strokeLinecap="round" />
              <path d="M 104 54.8 Q 109.5 52.6 115 54.4" fill="none" stroke="#020617" strokeWidth="1.9" strokeLinecap="round" />
              {/* Level Brows */}
              <path d="M 85 50.5 L 96 51.2" stroke={hairShadow} strokeWidth="1.5" strokeLinecap="round" />
              <path d="M 104 51.2 L 115 50.5" stroke={hairShadow} strokeWidth="1.5" strokeLinecap="round" />
            </g>
          ) : eyeStyle === 'fierce' ? (
            <g>
              {/* Angled Predator Anime Eyes */}
              <polygon points="85.5,53.5 96,55.5 94.5,58 87,57.2" fill="#F8FAFC" />
              <polygon points="114.5,53.5 104,55.5 105.5,58 113,57.2" fill="#F8FAFC" />
              <ellipse cx="91.2" cy="56" rx="2.6" ry="2.1" fill={avatar.eyeGlow} filter={`url(#${eyeGlowFilterId})`} />
              <ellipse cx="108.8" cy="56" rx="2.6" ry="2.1" fill={avatar.eyeGlow} filter={`url(#${eyeGlowFilterId})`} />
              <ellipse cx="91.2" cy="56" rx="0.8" ry="1.8" fill="#020617" />
              <ellipse cx="108.8" cy="56" rx="0.8" ry="1.8" fill="#020617" />
              <circle cx="92.2" cy="55.1" r="0.7" fill="#FFFFFF" />
              <circle cx="109.8" cy="55.1" r="0.7" fill="#FFFFFF" />
              <path d="M 85 53 L 96.5 55.6" fill="none" stroke="#020617" strokeWidth="2.1" strokeLinecap="round" />
              <path d="M 115 53 L 103.5 55.6" fill="none" stroke="#020617" strokeWidth="2.1" strokeLinecap="round" />
              {/* Fierce V-Brows */}
              <path d="M 85 49 L 96.5 52.5" stroke={hairShadow} strokeWidth="1.7" strokeLinecap="round" />
              <path d="M 115 49 L 103.5 52.5" stroke={hairShadow} strokeWidth="1.7" strokeLinecap="round" />
            </g>
          ) : eyeStyle === 'monarch' ? (
            <g>
              {/* Awakened Sovereign Glowing Eyes + Mana Flame Trails */}
              <path
                d="M 88 55.5 C 80 54 73 51 67 48 C 72 54 78 57 88 57 Z"
                fill={avatar.eyeGlow}
                fillOpacity="0.82"
                filter={`url(#${eyeGlowFilterId})`}
              />
              <path
                d="M 112 55.5 C 120 54 127 51 133 48 C 128 54 122 57 112 57 Z"
                fill={avatar.eyeGlow}
                fillOpacity="0.82"
                filter={`url(#${eyeGlowFilterId})`}
              />
              <polygon points="85.5,53.8 96,55.2 94.5,57.8 87,57.2" fill="#020617" />
              <polygon points="114.5,53.8 104,55.2 105.5,57.8 113,57.2" fill="#020617" />
              <ellipse cx="91" cy="55.8" rx="3.1" ry="2.1" fill={avatar.eyeGlow} filter={`url(#${eyeGlowFilterId})`} />
              <ellipse cx="109" cy="55.8" rx="3.1" ry="2.1" fill={avatar.eyeGlow} filter={`url(#${eyeGlowFilterId})`} />
              <ellipse cx="91" cy="55.8" rx="1.4" ry="0.9" fill="#FFFFFF" />
              <ellipse cx="109" cy="55.8" rx="1.4" ry="0.9" fill="#FFFFFF" />
              <path d="M 85 49.5 L 96 52.2" stroke={hairShadow} strokeWidth="1.6" strokeLinecap="round" />
              <path d="M 115 49.5 L 104 52.2" stroke={hairShadow} strokeWidth="1.6" strokeLinecap="round" />
            </g>
          ) : (
            <g>
              {/* Default Sharp Solo-Leveling Anime Eyes */}
              <path d="M 85.5 54 Q 90.5 52.2 95.8 54.8 L 94.6 58 Q 90 58.6 86.5 57.4 Z" fill="#F8FAFC" />
              <path d="M 104.2 54.8 Q 109.5 52.2 114.5 54 L 113.5 57.4 Q 110 58.6 105.4 58 Z" fill="#F8FAFC" />
              <ellipse cx="91" cy="55.8" rx="2.7" ry="2.3" fill={avatar.eyeGlow} filter={`url(#${eyeGlowFilterId})`} />
              <ellipse cx="109" cy="55.8" rx="2.7" ry="2.3" fill={avatar.eyeGlow} filter={`url(#${eyeGlowFilterId})`} />
              <circle cx="91" cy="55.9" r="1.15" fill="#020617" />
              <circle cx="109" cy="55.9" r="1.15" fill="#020617" />
              <circle cx="92.1" cy="54.9" r="0.75" fill="#FFFFFF" />
              <circle cx="110.1" cy="54.9" r="0.75" fill="#FFFFFF" />
              <path d="M 85 53.8 Q 90.5 51.8 96.2 54.7" fill="none" stroke="#020617" strokeWidth="2" strokeLinecap="round" />
              <path d="M 103.8 54.7 Q 109.5 51.8 115 53.8" fill="none" stroke="#020617" strokeWidth="2" strokeLinecap="round" />
              {/* Determined Brows */}
              <path d="M 85 49.8 L 96 51.6" stroke={hairShadow} strokeWidth="1.5" strokeLinecap="round" />
              <path d="M 115 49.8 L 104 51.6" stroke={hairShadow} strokeWidth="1.5" strokeLinecap="round" />
            </g>
          )}

          {/* Crisp Anime Nose Bridge & Determined Mouth */}
          <path d="M 100 58 L 99 63.5 L 101 64.2" fill="none" stroke={skinDeepShadow} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 95.5 69.5 Q 100 71 104.5 69.2" fill="none" stroke={skinDeepShadow} strokeWidth="1.4" strokeLinecap="round" />
        </g>

        {/* Lower-Face Stealth Mask (conforms strictly to jawline when equipped) */}
        {headwear === 'half_mask' && (
          <g>
            <path
              d="M 80.5 59 L 100 63.5 L 119.5 59 L 118.5 65 C 116 70.5 110 75 100 80 C 90 75 84 70.5 81.5 65 Z"
              fill="#0B1222"
              stroke="#475569"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M 94 68 L 98 70 M 106 68 L 102 70 M 95 72 L 99 73.5 M 105 72 L 101 73.5" stroke={avatar.eyeGlow} strokeWidth="1.2" strokeLinecap="round" />
          </g>
        )}

        {/* ============================================================
            LAYER 8: FRONT HAIR CROWN & BANGS (Strictly hugs skull dome x=78..122!)
           ============================================================ */}
        {hairStyle === 'sharp' && (
          <g>
            <path
              d="M 78 52 C 77 32 86 24 100 24 C 114 24 123 32 122 52 L 119 64 L 116 52 L 114 45 L 109 53 L 106 43 L 100 54 L 95 43 L 90 52 L 86 45 L 84 52 L 81 64 Z"
              fill={`url(#${hairGradId})`}
              stroke="#020617"
              strokeOpacity="0.6"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M 85 37 Q 100 31 115 37 Q 100 35 85 37 Z" fill={hairHighlight} fillOpacity="0.42" />
          </g>
        )}

        {hairStyle === 'swept' && (
          <g>
            <path
              d="M 78 54 C 77 31 87 24 100 24 C 114 24 123 32 122 53 L 119 64 L 116 50 C 109 42 97 44 85 57 L 82 65 Z"
              fill={`url(#${hairGradId})`}
              stroke="#020617"
              strokeOpacity="0.6"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M 86 36 Q 102 30 116 38 Q 101 34 86 36 Z" fill={hairHighlight} fillOpacity="0.42" />
          </g>
        )}

        {hairStyle === 'short' && (
          <g>
            <path
              d="M 79 51 C 78 32 87 25 100 25 C 113 25 122 32 121 51 L 118 46 L 113 42 L 107 46 L 101 41 L 94 46 L 88 42 L 82 46 Z"
              fill={`url(#${hairGradId})`}
              stroke="#020617"
              strokeOpacity="0.58"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M 87 35 Q 100 30 113 35 Q 100 33 87 35 Z" fill={hairHighlight} fillOpacity="0.4" />
          </g>
        )}

        {hairStyle === 'long' && (
          <g>
            <path
              d="M 78 53 C 77 31 87 24 100 24 C 113 24 123 31 122 53 L 122 76 L 117 65 L 115 47 L 107 52 L 100 41 L 93 52 L 85 47 L 83 65 L 78 76 Z"
              fill={`url(#${hairGradId})`}
              stroke="#020617"
              strokeOpacity="0.6"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M 85 36 Q 100 30 115 36 Q 100 34 85 36 Z" fill={hairHighlight} fillOpacity="0.44" />
          </g>
        )}

        {hairStyle === 'wolfcut' && (
          <g>
            <path
              d="M 77 52 C 77 31 86 23 100 23 C 114 23 123 31 123 52 L 121 71 L 116 61 L 115 46 L 109 55 L 103 44 L 98 54 L 92 44 L 86 54 L 84 61 L 79 71 Z"
              fill={`url(#${hairGradId})`}
              stroke="#020617"
              strokeOpacity="0.6"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M 84 36 Q 100 29 116 36 Q 100 33 84 36 Z" fill={hairHighlight} fillOpacity="0.45" />
          </g>
        )}

        {hairStyle === 'ponytail' && (
          <g>
            <path
              d="M 78 51 C 78 31 87 24 100 24 C 113 24 122 31 122 51 L 120 65 L 117 50 L 111 41 L 105 49 L 100 39 L 94 49 L 89 41 L 83 50 L 80 65 Z"
              fill={`url(#${hairGradId})`}
              stroke="#020617"
              strokeOpacity="0.6"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M 86 35 Q 100 29 114 35 Q 100 33 86 35 Z" fill={hairHighlight} fillOpacity="0.42" />
          </g>
        )}

        {hairStyle === 'spiky' && (
          <g>
            <path
              d="M 78 51 C 77 33 85 24 100 23 C 115 24 123 33 122 51 L 120 63 L 116 49 L 111 54 L 106 43 L 100 55 L 94 43 L 89 54 L 84 49 L 80 63 Z"
              fill={`url(#${hairGradId})`}
              stroke="#020617"
              strokeOpacity="0.6"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M 85 35 L 94 31 L 100 34 L 106 31 L 115 35 L 100 36 Z" fill={hairHighlight} fillOpacity="0.45" />
          </g>
        )}

        {hairStyle === 'monarch' && (
          <g>
            <path
              d="M 77 53 C 76 30 86 22 100 22 C 114 22 124 30 123 53 L 122 73 L 116 58 L 113 44 L 107 53 L 100 40 L 93 53 L 87 44 L 84 58 L 78 73 Z"
              fill={`url(#${hairGradId})`}
              stroke="#020617"
              strokeOpacity="0.62"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M 84 35 Q 100 28 116 35 Q 100 32 84 35 Z" fill={hairHighlight} fillOpacity="0.5" />
          </g>
        )}

        {/* ============================================================
            LAYER 9: UPPER HEADWEAR / ACCESSORIES (Positioned over hair/eyes)
           ============================================================ */}
        {headwear === 'headband' && (
          <g>
            <path
              d="M 78.5 41 Q 100 37.5 121.5 41 L 121 45.5 Q 100 42 79 45.5 Z"
              fill="#0F172A"
              stroke={avatar.eyeGlow}
              strokeWidth="1.1"
            />
            <rect x="93" y="38.8" width="14" height="5.5" rx="1.5" fill="#CBD5E1" stroke="#020617" strokeWidth="0.9" />
            <line x1="96" y1="41.5" x2="104" y2="41.5" stroke={avatar.eyeGlow} strokeWidth="1.4" strokeLinecap="round" />
          </g>
        )}

        {headwear === 'mana_visor' && (
          <g>
            <path
              d="M 80 51.5 Q 100 49 120 51.5 L 118 59.5 Q 100 61.5 82 59.5 Z"
              fill={avatar.eyeGlow}
              fillOpacity="0.28"
              stroke={avatar.eyeGlow}
              strokeWidth="1.5"
              filter={`url(#${eyeGlowFilterId})`}
            />
            <line x1="84" y1="54.5" x2="116" y2="54.5" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="0.9" />
          </g>
        )}

        {headwear === 'monarch_crown' && (
          <g filter={`url(#${eyeGlowFilterId})`}>
            <path
              d="M 82 28 L 86 15 L 94 23 L 100 10 L 106 23 L 114 15 L 118 28 Q 100 25 82 28 Z"
              fill="#0B1120"
              stroke={avatar.auraColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <polygon points="100,16 102.5,21 100,24.5 97.5,21" fill={avatar.eyeGlow} />
          </g>
        )}
      </svg>
    </div>
  );
};
