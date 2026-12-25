import fs from 'fs';
import path from 'path';
import { PNG } from 'pngjs';

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });

function drawAriseIcon(size, maskable = false) {
  const png = new PNG({ width: size, height: size });
  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.68 : 0.84;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (size * y + x) << 2;
      const nx = (x - cx) / (size * 0.5);
      const ny = (y - cy) / (size * 0.5);
      const dist = Math.hypot(nx, ny);

      // Deep midnight obsidian blue radial gradient background
      const bgGlow = Math.max(0, 1 - dist * 0.92);
      let r = Math.round(6 + bgGlow * 14);
      let g = Math.round(11 + bgGlow * 26);
      let b = Math.round(24 + bgGlow * 54);

      // Transform into icon-local coordinates
      const lx = nx / scale;
      const ly = ny / scale;

      // Subtle glowing outer frame for non-maskable icons
      if (!maskable) {
        const frameDist = Math.max(Math.abs(nx), Math.abs(ny));
        if (frameDist > 0.85 && frameDist < 0.885) {
          r = Math.min(255, r + 40);
          g = Math.min(255, g + 135);
          b = Math.min(255, b + 195);
        }
      }

      // Central rising blade: upward spear / "A" monolith
      const inBladeY = ly >= -0.78 && ly <= 0.48;
      const bladeHalfW = ly < 0.18
        ? ((ly + 0.78) / 0.96) * 0.16
        : ((0.48 - ly) / 0.30) * 0.16;
      const inBlade = inBladeY && Math.abs(lx) <= bladeHalfW;
      const inBladeCore = inBladeY && Math.abs(lx) <= bladeHalfW * 0.45 && ly >= -0.58 && ly <= 0.34;

      // Left & right angular System aura wings
      const ax = Math.abs(lx);
      const inWing =
        ax >= 0.22 &&
        ax <= 0.74 &&
        ly >= -0.34 + (0.74 - ax) * 0.62 &&
        ly <= 0.32 - (ax - 0.22) * 0.35;

      // Lower diamond crest
      const diamondDist = Math.abs(lx) * 1.15 + Math.abs(ly - 0.62) * 1.15;
      const inDiamond = diamondDist <= 0.22;
      const inDiamondCore = diamondDist <= 0.10;

      // Ambient azure glow around emblem
      const emblemProximity = Math.exp(-Math.pow(Math.hypot(lx * 1.1, ly * 0.95), 2) * 2.8);
      r = Math.min(255, Math.round(r + emblemProximity * 18));
      g = Math.min(255, Math.round(g + emblemProximity * 72));
      b = Math.min(255, Math.round(b + emblemProximity * 125));

      if (inWing) {
        r = 38;
        g = 172;
        b = 242;
      }
      if (inDiamond) {
        r = 14;
        g = 165;
        b = 233;
      }
      if (inBlade) {
        r = 56;
        g = 189;
        b = 248;
      }
      if (inBladeCore || inDiamondCore) {
        r = 224;
        g = 242;
        b = 254;
      }

      png.data[idx] = r;
      png.data[idx + 1] = g;
      png.data[idx + 2] = b;
      png.data[idx + 3] = 255;
    }
  }

  return PNG.sync.write(png);
}

const targets = [
  { name: 'pwa-192x192.png', size: 192, maskable: false },
  { name: 'pwa-512x512.png', size: 512, maskable: false },
  { name: 'pwa-maskable-512x512.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180, maskable: false },
];

for (const t of targets) {
  const buf = drawAriseIcon(t.size, t.maskable);
  fs.writeFileSync(path.join(outDir, t.name), buf);
}
console.log('Generated Arise PWA PNG icons in public/.');
