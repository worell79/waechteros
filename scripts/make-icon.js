'use strict';

/**
 * Erzeugt das WächterOS-Symbol ohne externe Pakete, nur mit der
 * Node-Standardbibliothek:
 * - build/icon.png (512x512)
 * - build/icon.ico (ICO mit eingebettetem PNG, 256x256)
 *
 * Motiv: ruhiges Schild in Dunkelblaugrau auf grauem Grund mit hellem W.
 * Die Dateien sind in .gitignore eingetragen und werden beim Bauen
 * (lokal oder in GitHub Actions) jeweils frisch erzeugt.
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

// ---------------------------------------------------------------------------
// Farben (RGBA)
// ---------------------------------------------------------------------------

const COLOR_BACKGROUND = [192, 192, 192, 255]; // ruhiges Grau
const COLOR_SHIELD_BORDER = [232, 236, 240, 255]; // helles Grauweiß
const COLOR_SHIELD = [52, 68, 86, 255]; // Dunkelblaugrau
const COLOR_LETTER = [240, 244, 248, 255]; // fast Weiß

// ---------------------------------------------------------------------------
// Zeichnen in einen RGBA-Puffer
// ---------------------------------------------------------------------------

function setPixel(buffer, size, x, y, color) {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const offset = (y * size + x) * 4;
  buffer[offset] = color[0];
  buffer[offset + 1] = color[1];
  buffer[offset + 2] = color[2];
  buffer[offset + 3] = color[3];
}

/**
 * Liegt der Punkt (in Anteilen 0..1 der Bildgröße) innerhalb des Schildes?
 * Das Schild ist oben breit mit leicht gerundeten Ecken und läuft unten
 * in einer Spitze aus.
 */
function insideShield(u, v, inset) {
  const centerX = 0.5;
  const top = 0.13 + inset;
  const bottom = 0.89 - inset;
  const halfWidth = 0.30 - inset;

  if (v < top || v > bottom) return false;

  const t = (v - top) / (bottom - top); // 0 oben, 1 an der Spitze
  let allowed;
  if (t < 0.55) {
    // Oberer Teil: fast gerade Seiten, oben leicht eingezogen (Rundung).
    const corner = t < 0.08 ? Math.sqrt(Math.max(0, 1 - ((0.08 - t) / 0.08) ** 2)) : 1;
    allowed = halfWidth * (0.82 + 0.18 * corner);
  } else {
    // Unterer Teil: zur Spitze hin verjüngen.
    const s = (t - 0.55) / 0.45;
    allowed = halfWidth * Math.sqrt(Math.max(0, 1 - s * s));
  }
  return Math.abs(u - centerX) <= allowed;
}

/** Abstand eines Punktes zu einer Strecke (alles in Anteilen 0..1). */
function distanceToSegment(u, v, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  let t = lengthSq === 0 ? 0 : ((u - x1) * dx + (v - y1) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return Math.hypot(u - px, v - py);
}

// Das W als vier Balken zwischen diesen Punkten (Anteile 0..1).
const W_POINTS = [
  [0.345, 0.335],
  [0.415, 0.645],
  [0.5, 0.43],
  [0.585, 0.645],
  [0.655, 0.335],
];
const W_HALF_THICKNESS = 0.034;

function insideLetterW(u, v) {
  for (let i = 0; i < W_POINTS.length - 1; i += 1) {
    const [x1, y1] = W_POINTS[i];
    const [x2, y2] = W_POINTS[i + 1];
    if (distanceToSegment(u, v, x1, y1, x2, y2) <= W_HALF_THICKNESS) return true;
  }
  return false;
}

/** Zeichnet das Symbol in der gewünschten Kantenlänge als RGBA-Puffer. */
function drawIcon(size) {
  const buffer = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      // Pixelmitte in Anteilen, damit das Motiv in jeder Größe gleich aussieht.
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;

      let color = COLOR_BACKGROUND;
      if (insideShield(u, v, 0)) color = COLOR_SHIELD_BORDER;
      if (insideShield(u, v, 0.035)) color = COLOR_SHIELD;
      if (insideShield(u, v, 0.035) && insideLetterW(u, v)) color = COLOR_LETTER;

      setPixel(buffer, size, x, y, color);
    }
  }
  return buffer;
}

// ---------------------------------------------------------------------------
// PNG schreiben (nur zlib aus der Standardbibliothek)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const chunk = Buffer.alloc(8 + data.length + 4);
  chunk.writeUInt32BE(data.length, 0);
  typeBuffer.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 8 + data.length);
  return chunk;
}

function encodePng(rgba, size) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); // Breite
  ihdr.writeUInt32BE(size, 4); // Höhe
  ihdr[8] = 8; // Bittiefe
  ihdr[9] = 6; // Farbtyp 6 = RGBA
  ihdr[10] = 0; // Kompression
  ihdr[11] = 0; // Filter
  ihdr[12] = 0; // kein Interlace

  // Jede Bildzeile bekommt ein Filter-Byte (0 = kein Filter) vorangestellt.
  const raw = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// ICO schreiben (ein eingebettetes PNG, 256x256)
// ---------------------------------------------------------------------------

function encodeIco(pngBuffer) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserviert
  header.writeUInt16LE(1, 2); // Typ 1 = Icon
  header.writeUInt16LE(1, 4); // ein Bild

  const entry = Buffer.alloc(16);
  entry[0] = 0; // Breite 256 wird als 0 kodiert
  entry[1] = 0; // Höhe 256 wird als 0 kodiert
  entry[2] = 0; // keine Farbpalette
  entry[3] = 0; // reserviert
  entry.writeUInt16LE(1, 4); // Farbebenen
  entry.writeUInt16LE(32, 6); // Bits pro Pixel
  entry.writeUInt32LE(pngBuffer.length, 8); // Größe der PNG-Daten
  entry.writeUInt32LE(header.length + entry.length, 12); // Offset der PNG-Daten

  return Buffer.concat([header, entry, pngBuffer]);
}

// ---------------------------------------------------------------------------
// Ausführen
// ---------------------------------------------------------------------------

function main() {
  const buildDir = path.join(__dirname, '..', 'build');
  fs.mkdirSync(buildDir, { recursive: true });

  const png512 = encodePng(drawIcon(512), 512);
  const pngPath = path.join(buildDir, 'icon.png');
  fs.writeFileSync(pngPath, png512);

  const png256 = encodePng(drawIcon(256), 256);
  const icoPath = path.join(buildDir, 'icon.ico');
  fs.writeFileSync(icoPath, encodeIco(png256));

  console.log(`Symbol erzeugt: ${pngPath} (${png512.length} Bytes)`);
  console.log(`Symbol erzeugt: ${icoPath} (${fs.statSync(icoPath).size} Bytes)`);
}

if (require.main === module) {
  main();
}

module.exports = { drawIcon, encodePng, encodeIco };
