// 데모용 가상 제품(알루미늄 커버) 사진 생성기. 화면 한 변 = 128mm.
export const VIEW_MM = 128;
export const TYPES = ['긁힘', '얼룩', '볼트 누락', '라벨 틀어짐'];
export const TYPES_EN = ['Scratch', 'Stain', 'Missing bolt', 'Skewed label'];
export function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const box = (x, y, cx, cy, w, h, r) => { const a = Math.abs(x - cx) - w + r, b = Math.abs(y - cy) - h + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
const hex = (x, y, r) => { x = Math.abs(x); y = Math.abs(y); return Math.max(x * .866 + y * .5, y) - r; };
const BOLTS = [[22, 22], [106, 22], [22, 106], [106, 106]];
const BARS = [0, 1.6, 2.6, 5, 6.4, 8.8, 9.8, 12.2, 13.6, 16, 17.4, 19];

/** kind: good | scratch | stain | bolt | label. mm: 얼룩 지름 또는 긁힘 길이 */
export function defect(kind, R, mm) {
  if (kind === 'good') return {};
  if (kind === 'bolt') return { bolt: R() * 4 | 0 };
  if (kind === 'label') return { label: (R() < .5 ? -1 : 1) * (.09 + R() * .06) };
  const spots = [[41, 27], [86, 30], [26, 56], [102, 58], [64, 24], [100, 78]], [x, y] = spots[R() * spots.length | 0];
  if (kind === 'stain') return { stain: { x, y, r: (mm ?? 3 + R() * 8) / 2, p: R() * 6 } };
  const L = mm ?? 12 + R() * 12, t = R() * 3.14; return { scratch: { x, y, L, c: Math.cos(t), s: Math.sin(t) } };
}
export function render(size, seed, d = {}) {
  const R = rng(seed), out = new Uint8ClampedArray(size * size * 4), k = size / VIEW_MM;
  const ox = (R() - .5) * 1.6, oy = (R() - .5) * 1.6, gain = .96 + R() * .08, T = d.label ?? 0, ct = Math.cos(T), st = Math.sin(T);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + .5) / k - ox, y = (j + .5) / k - oy;
    let r = 47, g = 54, b = 64;
    const mix = (dist, R2, G2, B2, a = 1) => { const m = Math.min(1, Math.max(0, .5 - dist * k)) * a; if (m > 0) { r += (R2 - r) * m; g += (G2 - g) * m; b += (B2 - b) * m; } };
    const soft = (dist, w, a) => { const m = a * Math.min(1, Math.max(0, .5 - dist / w)); r *= 1 - m; g *= 1 - m; b *= 1 - m; };
    soft(box(x, y, 65.5, 66, 52, 52, 9), 5, .55);
    const plate = box(x, y, 64, 64, 52, 52, 8), lit = 14 - (x + y) * .16, br = Math.sin(y * 9.1) * 1.6 + Math.sin(y * 23.7) * 1.2;
    mix(plate, 226 + lit, 229 + lit, 232 + lit);
    mix(plate + 1.1, 190 + lit + br, 195 + lit + br, 201 + lit + br);
    mix(Math.abs(box(x, y, 64, 64, 45.5, 45.5, 5)) - .55, 120, 126, 134);
    // 중앙 포트
    const c = Math.hypot(x - 64, y - 51); soft(Math.hypot(x - 65, y - 52.3) - 18, 3.5, .35);
    mix(c - 17.5, 214 + lit, 218 + lit, 222 + lit); mix(c - 16, 31, 63, 178); mix(c - 12.2, 168, 174, 182); mix(c - 11, 34, 39, 47);
    mix(Math.hypot(x - 61, y - 48) - 5, 62, 70, 82, .55);
    // 볼트
    BOLTS.forEach(([bx, by], n) => {
      const q = Math.hypot(x - bx, y - by); mix(q - 6.3, 158, 164, 171);
      if (d.bolt === n) { mix(q - 3.4, 22, 25, 30); return; }
      soft(Math.hypot(x - bx - .7, y - by - .9) - 5, 2, .4); const v = (bx - x + by - y) * 3;
      mix(q - 5.1, 205 + v, 208 + v, 212 + v); mix(hex(x - bx, y - by, 2.6), 58, 64, 73);
    });
    // 라벨
    const lx = (x - 64) * ct + (y - 89) * st, ly = (y - 89) * ct - (x - 64) * st;
    mix(box(lx, ly, .5, .6, 25, 9.5, 1), 120, 126, 134, .6); mix(box(lx, ly, 0, 0, 25, 9.5, 1), 246, 246, 243);
    mix(box(lx, ly, -16.5, 0, 6, 6.5, .5), 31, 63, 178);
    for (const q of BARS) mix(box(lx, ly, -5 + q * 1.3, -1.6, .55, 4.9, 0), 28, 30, 34);
    mix(box(lx, ly, 7.4, 6, 12.4, .8, 0), 120, 124, 130);
    if (d.stain) { const s = d.stain, a = Math.atan2(y - s.y, x - s.x), q = Math.hypot(x - s.x, y - s.y) - s.r * (1 + .1 * Math.sin(3 * a + s.p));
      mix(q, 142, 112, 72, .72); mix(Math.abs(q + .3) - .3, 112, 82, 46, .5); }
    if (d.scratch) { const s = d.scratch, u = (x - s.x) * s.c + (y - s.y) * s.s, v = (y - s.y) * s.c - (x - s.x) * s.s + Math.sin(u * .35) * .5;
      mix(box(u, v, 0, 0, s.L / 2, .5, .2), 88, 93, 100, .9); mix(box(u, v, 0, .8, s.L / 2, .25, 0), 250, 251, 252, .8); }
    const n = (R() + R() + R() - 1.5) * 5, o = (j * size + i) * 4;
    out[o] = r * gain + n; out[o + 1] = g * gain + n; out[o + 2] = b * gain + n; out[o + 3] = 255;
  }
  return out;
}
/** 결과를 미리 아는 검증 사진 구성: 이 가상 공장은 지름 5mm 이하 얼룩만 허용한다 */
export const VALIDATION = [
  ['good', 0, 'OK'], ['good', 0, 'OK'], ['good', 0, 'OK'], ['stain', 3, 'OK'], ['stain', 4, 'OK'],
  ['stain', 8, 'NG'], ['stain', 10, 'NG'], ['scratch', 14, 'NG'], ['scratch', 20, 'NG'], ['bolt', 0, 'NG'], ['label', 0, 'NG'], ['label', 0, 'NG']];
