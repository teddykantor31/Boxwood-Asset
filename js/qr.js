// Self-contained QR Code (Byte mode, EC Level M, Versions 1-6) & Barcode SVG Generator
// Works 100% offline with zero external dependencies.

const EXP_TABLE = new Uint8Array(512);
const LOG_TABLE = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP_TABLE[i] = x;
    EXP_TABLE[i + 255] = x;
    LOG_TABLE[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP_TABLE[LOG_TABLE[a] + LOG_TABLE[b]];
}

function rsGeneratorPoly(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = EXP_TABLE[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsCompute(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

// Version specs for EC Level M: [version, totalDataCodewords, ecCodewordsPerBlock, alignmentCenters]
const QR_VERSIONS_M = [
  { v: 1, data: 16, ec: 10, align: [] },
  { v: 2, data: 28, ec: 16, align: [6, 18] },
  { v: 3, data: 44, ec: 26, align: [6, 22] },
  { v: 4, data: 64, ec: 18, blocks: 2, align: [6, 26] },
  { v: 5, data: 86, ec: 24, blocks: 2, align: [6, 30] },
  { v: 6, data: 108, ec: 16, blocks: 4, align: [6, 34] },
];

export function generateQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text));
  const spec = QR_VERSIONS_M.find((s) => bytes.length + 2 <= s.data) || QR_VERSIONS_M[QR_VERSIONS_M.length - 1];
  const maxBytes = spec.data - 2;
  const payload = bytes.slice(0, maxBytes);

  // Bit buffer: mode (0100 = Byte, 4 bits) + length (8 bits) + data + terminator
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);
  for (let i = 0; i < 4 && bits.length < spec.data * 8; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataBytes.push(byte);
  }
  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (dataBytes.length < spec.data) {
    dataBytes.push(pads[padIdx % 2]);
    padIdx++;
  }

  // Split into blocks & compute RS ECC
  const numBlocks = spec.blocks || 1;
  const blockSize = Math.floor(spec.data / numBlocks);
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < numBlocks; b++) {
    const slice = dataBytes.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(Array.from(rsCompute(slice, spec.ec)));
  }

  const codewords = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < numBlocks; b++) codewords.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ec; i++) {
    for (let b = 0; b < numBlocks; b++) codewords.push(ecBlocks[b][i]);
  }

  const size = 17 + spec.v * 4;
  const matrix = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  const setMod = (r, c, val, isReserved = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    matrix[r][c] = val ? 1 : 0;
    if (isReserved) reserved[r][c] = 1;
  };

  const drawFinder = (tr, tc) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        if (tr + r < 0 || tc + c < 0 || tr + r >= size || tc + c >= size) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setMod(tr + r, tc + c, inOuter && (isBorder || isInner) ? 1 : 0);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  if (spec.align.length >= 2) {
    for (const r of spec.align) {
      for (const c of spec.align) {
        if (reserved[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const on = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setMod(r + dr, c + dc, on ? 1 : 0);
          }
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) setMod(6, i, i % 2 === 0 ? 1 : 0);
    if (!reserved[i][6]) setMod(i, 6, i % 2 === 0 ? 1 : 0);
  }

  // Dark module & reserve format info
  setMod(size - 8, 8, 1);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) reserved[8][i] = 1;
    if (!reserved[i][8]) reserved[i][8] = 1;
  }
  for (let i = size - 8; i < size; i++) {
    reserved[8][i] = 1;
    reserved[i][8] = 1;
  }

  // Place data bits (zigzag)
  const totalBits = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) totalBits.push((cw >> i) & 1);
  }
  let bitIdx = 0;
  let up = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[r][c]) {
          const bit = bitIdx < totalBits.length ? totalBits[bitIdx++] : 0;
          // Apply mask 0: (r + c) % 2 === 0
          const masked = (r + c) % 2 === 0 ? bit ^ 1 : bit;
          matrix[r][c] = masked;
        }
      }
    }
    up = !up;
  }

  // Format info for EC Level M (00) + Mask 0 (000) -> 15-bit BCH + XOR 101010000010010 = 101010000010010?
  // Precomputed 15-bit format string for EC=M(00), Mask=0(000): 0x5412 -> 101010000010010 (MSB first)
  const formatBits = [1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0];
  const fCoords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const fCoords2 = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  for (let i = 0; i < 15; i++) {
    matrix[fCoords1[i][0]][fCoords1[i][1]] = formatBits[i];
    matrix[fCoords2[i][0]][fCoords2[i][1]] = formatBits[i];
  }

  return matrix;
}

export function renderQrSvg(text, sizePx = 120) {
  const matrix = generateQrMatrix(text);
  const n = matrix.length;
  const quiet = 2;
  const total = n + quiet * 2;
  let rects = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c] === 1) {
        rects += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="QR Code for ${escapeHtml(text)}"><rect width="${total}" height="${total}" fill="#ffffff"/><g fill="#111827">${rects}</g></svg>`;
}

// Code-39 Barcode SVG (universally scannable for alphanumeric Asset Tags like BLC-0001)
const CODE39_MAP = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', 'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw',
  'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn', 'F': 'nnwnwwnnn',
  'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn', 'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn',
  'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww',
  'O': 'wnnnwnnwn', 'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn',
  'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn', 'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw',
  'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn', 'Z': 'nwwnwnnnn',
  '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
  '$': 'nwnwnwnnn', '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn',
};

export function renderBarcodeSvg(text, widthPx = 180, heightPx = 44) {
  const clean = `*${String(text).toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '')}*`;
  let x = 4;
  let bars = '';
  for (const ch of clean) {
    const pattern = CODE39_MAP[ch] || CODE39_MAP['-'];
    for (let i = 0; i < 9; i++) {
      const w = pattern[i] === 'w' ? 3 : 1;
      if (i % 2 === 0) {
        bars += `<rect x="${x}" y="2" width="${w}" height="${heightPx - 14}"/>`;
      }
      x += w;
    }
    x += 1; // inter-character gap
  }
  const totalW = x + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${heightPx}" width="${widthPx}" height="${heightPx}" shape-rendering="crispEdges"><rect width="${totalW}" height="${heightPx}" fill="#ffffff"/><g fill="#111827">${bars}</g><text x="${totalW / 2}" y="${heightPx - 2}" text-anchor="middle" font-family="monospace" font-size="9" fill="#111827">${escapeHtml(text)}</text></svg>`;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
