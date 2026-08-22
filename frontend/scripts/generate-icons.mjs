/*
 * Generates PWA icons (public/icon-192.png, public/icon-512.png) without
 * external dependencies: hand-rolled PNG encoder (zlib + CRC32) drawing a
 * #7aa95d rounded square (or full bleed for the maskable 512) with a white
 * four-point sparkle. Run: node scripts/generate-icons.mjs
 */
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GREEN = [122, 169, 93]; // #7aa95d
const WHITE = [250, 249, 247]; // #faf9f7

/* ------------------------------ PNG encoder ------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ------------------------------- rendering ------------------------------- */

// rounded-rect signed distance (negative inside)
function roundedRectSdf(x, y, cx, cy, half, radius) {
  const qx = Math.abs(x - cx) - (half - radius);
  const qy = Math.abs(y - cy) - (half - radius);
  const ax = Math.max(qx, 0);
  const ay = Math.max(qy, 0);
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(ax, ay) - radius;
}

// four-point sparkle (astroid superellipse, exponent 0.5)
function inStar(x, y, cx, cy, reach) {
  const dx = Math.abs(x - cx);
  const dy = Math.abs(y - cy);
  return Math.sqrt(dx) + Math.sqrt(dy) <= Math.sqrt(reach);
}

function renderIcon(size, { fullBleed }) {
  const rgba = Buffer.alloc(size * size * 4);
  const c = size / 2;
  const samples = [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.25, 0.75],
    [0.75, 0.75],
  ];
  // big sparkle centred slightly low-left, small sparkle top-right (like ✨)
  const mainReach = size * (fullBleed ? 0.24 : 0.28);
  const mainCx = c - size * 0.02;
  const mainCy = c + size * 0.02;
  const smallReach = size * (fullBleed ? 0.11 : 0.13);
  const smallCx = c + size * (fullBleed ? 0.2 : 0.23);
  const smallCy = c - size * (fullBleed ? 0.2 : 0.23);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bgCov = 0;
      let starCov = 0;
      for (const [ox, oy] of samples) {
        const sx = x + ox;
        const sy = y + oy;
        const insideBg = fullBleed
          ? true
          : roundedRectSdf(sx, sy, c, c, size / 2 - size * 0.04, size * 0.2) <= 0;
        if (insideBg) {
          bgCov += 0.25;
          if (
            inStar(sx, sy, mainCx, mainCy, mainReach) ||
            inStar(sx, sy, smallCx, smallCy, smallReach)
          ) {
            starCov += 0.25;
          }
        }
      }
      const i = (y * size + x) * 4;
      if (bgCov === 0) continue; // fully transparent
      // mix green → white proportionally to sparkle coverage within the shape
      const mix = starCov / bgCov;
      rgba[i] = Math.round(GREEN[0] + (WHITE[0] - GREEN[0]) * mix);
      rgba[i + 1] = Math.round(GREEN[1] + (WHITE[1] - GREEN[1]) * mix);
      rgba[i + 2] = Math.round(GREEN[2] + (WHITE[2] - GREEN[2]) * mix);
      rgba[i + 3] = Math.round(bgCov * 255);
    }
  }
  return encodePng(size, size, rgba);
}

/* --------------------------------- main ---------------------------------- */

mkdirSync(join(ROOT, "public"), { recursive: true });
writeFileSync(join(ROOT, "public", "icon-192.png"), renderIcon(192, { fullBleed: false }));
writeFileSync(join(ROOT, "public", "icon-512.png"), renderIcon(512, { fullBleed: true }));
console.log("Wrote public/icon-192.png and public/icon-512.png");
