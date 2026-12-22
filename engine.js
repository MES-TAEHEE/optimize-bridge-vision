// 옵티마이즈 브릿지 비전검사 데모 엔진. DOM 의존 없음 (브라우저와 Node 공용).
// 양품 사진의 픽셀별 평균/편차를 학습하고, 벗어난 영역을 찾아 크기를 잰 뒤
// 사람이 가르친 사례와 규칙으로 판정한다.
export const S = 256;
const N = S * S, EDGE = 7, FLOOR = [3, 2.5, 2.5], MIN_AREA = 8, MATCH = 1.25;

function features(rgba) {
  const raw = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  let sum = 0;
  for (let i = 0; i < N; i++) sum += rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2];
  const gain = 128 / Math.max(8, sum / N / 3); // 전체 밝기 차이 보정
  for (let i = 0; i < N; i++) {
    const r = rgba[i * 4] * gain, g = rgba[i * 4 + 1] * gain, b = rgba[i * 4 + 2] * gain;
    raw[0][i] = (r + g + b) / 3; raw[1][i] = r - g; raw[2][i] = b - (r + g) / 2;
  }
  return raw.map(blur);
}
function blur(a) {
  const t = new Float32Array(N), o = new Float32Array(N);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    t[i] = (a[x ? i - 1 : i] + a[i] + a[x < S - 1 ? i + 1 : i]) / 3;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    o[i] = (t[y ? i - S : i] + t[i] + t[y < S - 1 ? i + S : i]) / 3;
  }
  return o;
}
function align(f, ref) { // 제품이 놓인 위치의 작은 차이를 보정
  let best = Infinity, bx = 0, by = 0;
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    let e = 0;
    for (let y = 8; y < S - 8; y += 3) for (let x = 8; x < S - 8; x += 3)
      e += Math.min(40, Math.abs(f[0][(y + dy) * S + x + dx] - ref[0][y * S + x]));
    e *= 1 + 0.002 * (Math.abs(dx) + Math.abs(dy));
    if (e < best) { best = e; bx = dx; by = dy; }
  }
  if (!bx && !by) return { f, dx: 0, dy: 0 };
  return { dx: bx, dy: by, f: f.map(c => {
    const o = new Float32Array(N);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++)
      o[y * S + x] = c[Math.min(S - 1, Math.max(0, y + by)) * S + Math.min(S - 1, Math.max(0, x + bx))];
    return o;
  }) };
}
function scoreMap(f, mean, std) {
  const z = new Float32Array(N);
  for (let y = EDGE; y < S - EDGE; y++) for (let x = EDGE; x < S - EDGE; x++) {
    const i = y * S + x; let m = Infinity;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const q = i + v * S + u; let d = 0;
      for (let c = 0; c < 3; c++) { const e = (f[c][i] - mean[c][q]) / (std[c][q] + FLOOR[c]); d += e * e; }
      if (d < m) m = d;
    }
    z[i] = Math.sqrt(m);
  }
  return blur(z);
}
const maxOf = a => { let m = 0; for (const v of a) if (v > m) m = v; return m; };
function stats(sum, sq, n) {
  const mean = sum.map(s => s.map(v => v / n));
  const std = sq.map((s, c) => s.map((v, i) => Math.sqrt(Math.max(0, v / n - mean[c][i] ** 2))));
  return { mean, std };
}

/** 양품 사진(RGBA 256x256) 목록으로 모델을 만든다. 최소 5장. */
export function fit(goods) {
  if (goods.length < 5) throw new Error('양품 사진이 5장 이상 필요합니다.');
  const first = features(goods[0]);
  const fs = goods.map((g, i) => i ? align(features(g), first).f : first);
  const zero = () => [0, 1, 2].map(() => new Float64Array(N));
  const sum = zero(), sq = zero();
  for (const f of fs) for (let c = 0; c < 3; c++) for (let i = 0; i < N; i++) { sum[c][i] += f[c][i]; sq[c][i] += f[c][i] ** 2; }
  // 한 장씩 빼고 채점해서, 처음 보는 양품이 받을 점수를 추정한다
  const loo = fs.map(f => {
    const st = stats(sum.map((s, c) => s.map((v, i) => v - f[c][i])), sq.map((s, c) => s.map((v, i) => v - f[c][i] ** 2)), fs.length - 1);
    return maxOf(scoreMap(f, st.mean, st.std));
  });
  return { first, ...stats(sum, sq, fs.length), goodMax: Math.max(...loo), loo, n: fs.length };
}

/** 사진 한 장의 이상 점수 지도. 감도와 무관하므로 재사용할 수 있다. */
export function scan(model, rgba) {
  const a = align(features(rgba), model.first);
  const z = scoreMap(a.f, model.mean, model.std);
  return { ...a, z, max: maxOf(z) };
}
export const threshold = (model, margin) => Math.max(2.2, model.goodMax * margin);

/** 임계값을 넘는 영역을 묶고 길이, 폭, 색 변화를 잰다. mmPerPx: 픽셀당 mm */
export function regions(model, sc, margin, mmPerPx) {
  const thr = threshold(model, margin), B = 4, G = S / B, cell = new Int32Array(G * G).fill(-1), on = new Uint8Array(G * G);
  for (let i = 0; i < N; i++) if (sc.z[i] > thr) on[((i / S | 0) / B | 0) * G + ((i % S) / B | 0)] = 1;
  let k = 0;
  for (let s = 0; s < G * G; s++) if (on[s] && cell[s] < 0) {
    const st = [s]; cell[s] = k;
    while (st.length) {
      const q = st.pop(), qx = q % G, qy = q / G | 0;
      for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
        const X = qx + u, Y = qy + v, j = Y * G + X;
        if (X >= 0 && Y >= 0 && X < G && Y < G && on[j] && cell[j] < 0) { cell[j] = k; st.push(j); }
      }
    }
    k++;
  }
  const pts = Array.from({ length: k }, () => []);
  for (let i = 0; i < N; i++) if (sc.z[i] > thr) pts[cell[((i / S | 0) / B | 0) * G + ((i % S) / B | 0)]].push(i);
  return pts.filter(p => p.length >= MIN_AREA).map(p => {
    let mx = 0, my = 0, xx = 0, yy = 0, xy = 0, peak = 0, x0 = S, y0 = S, x1 = 0, y1 = 0;
    const d = [0, 0, 0]; let abs = 0;
    for (const i of p) {
      const x = i % S, y = i / S | 0; mx += x; my += y; peak = Math.max(peak, sc.z[i]);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let c = 0; c < 3; c++) d[c] += (sc.f[c][i] - model.mean[c][i]) / p.length;
      abs += Math.abs(sc.f[0][i] - model.mean[0][i]) / p.length;
    }
    mx /= p.length; my /= p.length;
    for (const i of p) { const x = i % S - mx, y = (i / S | 0) - my; xx += x * x; yy += y * y; xy += x * y; }
    const t = 0.5 * Math.atan2(2 * xy, xx - yy), c = Math.cos(t), s = Math.sin(t);
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const i of p) { const x = i % S - mx, y = (i / S | 0) - my, a = x * c + y * s, b = y * c - x * s;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    // 3x3 평활 두 번으로 번진 만큼(약 2.4px)을 뺀다
    const len = Math.max(1, a1 - a0 + 1 - 2.4), wid = Math.max(1, Math.min(b1 - b0 + 1 - 2.4, len));
    const fill = Math.min(1, p.length / ((a1 - a0 + 1) * (b1 - b0 + 1)));
    return { x: x0 + sc.dx, y: y0 + sc.dy, w: x1 - x0 + 1, h: y1 - y0 + 1, peak, ratio: peak / thr,
      mm: len * mmPerPx, wmm: wid * mmPerPx, dL: d[0],
      v: [Math.log2(p.length) * .22, Math.log2(len / wid) * .55, d[0] / 32, abs / 32, d[1] / 14, d[2] / 14, fill * 1.2] };
  }).sort((a, b) => b.peak - a.peak);
}
export const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

/** 영역들을 사례(cases)와 규칙(rules)으로 판정한다. 결과: OK / NG / HOLD */
export function judge(regs, { cases, rules }) {
  const items = regs.map(r => {
    let near = null, d = Infinity;
    for (const c of cases) { const e = distance(r.v, c.v); if (e < d) { d = e; near = c; } }
    const type = near && d < MATCH ? near.type : null;
    const rule = rules.filter(q => (q.type === '*' || q.type === type) &&
      (!q.op || (q.op === 'le' ? r.mm <= q.mm : q.op === 'lt' ? r.mm < q.mm : q.op === 'ge' ? r.mm >= q.mm : r.mm > q.mm))).at(-1);
    const verdict = rule ? rule.verdict : type ? near.verdict : 'HOLD';
    return { ...r, type, verdict, rule: rule?.text ?? null, by: rule ? 'rule' : type ? 'case' : 'none' };
  });
  const has = v => items.some(i => i.verdict === v);
  return { items, verdict: has('NG') ? 'NG' : has('HOLD') ? 'HOLD' : 'OK' };
}

/** "얼룩 5mm 이하 허용" 같은 문장을 규칙으로 바꾼다. */
export function parseRule(text, types, lang = 'ko') {
  if (lang === 'en') return parseRuleEn(text, types);
  const s = text.trim(), flat = s.replace(/\s+/g, '');
  const type = types.find(t => flat.includes(t.replace(/\s+/g, ''))) ?? (/모든|전체|이상은|결함/.test(flat) ? '*' : null);
  if (!type) return { error: `유형을 찾지 못했습니다. ${types.join(', ')} 중 하나를 넣어 주세요.` };
  const deny = !/불량(이|은)?아[님니]/.test(flat) && /불량|불가|금지|안\s*됨|안돼|NG|허용하지|허용안/i.test(flat), allow = /불량(이|은)?아[님니]|허용|양품|통과|괜찮|OK/i.test(flat);
  if (!deny && !allow) return { error: "'허용' 또는 '불량' 중 어느 쪽인지 적어 주세요." };
  const m = flat.match(/(\d+(?:\.\d+)?)(mm|밀리|cm|센치|센티)?/i);
  let op = null, mm = null;
  if (m) {
    if (!m[2]) return { error: '크기 단위(mm 또는 cm)를 적어 주세요.' };
    mm = +m[1] * (/cm|센/i.test(m[2]) ? 10 : 1);
    const after = flat.slice(m.index + m[0].length); // 숫자 뒤의 말만 본다 ("모든 이상은 2mm 미만")
    op = /^(이하|까지|이내)/.test(after) ? 'le' : /^(미만|보다작)/.test(after) ? 'lt' : /^이상/.test(after) ? 'ge' : /^(초과|[을를]?넘)/.test(after) ? 'gt' : null;
    if (!op) return { error: '이하, 미만, 이상, 초과 중 하나를 적어 주세요.' };
  }
  return { rule: { type, op, mm, verdict: deny ? 'NG' : 'OK', text: s } };
}

/** "Allow stains up to 5mm" 같은 영어 문장을 규칙으로 바꾼다. */
function parseRuleEn(text, types) {
  const src = text.trim(), s = src.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ');
  const type = types.find(t => s.includes(t.toLowerCase())) ?? (/\b(all|any|every|anything|everything)\b/.test(s) ? '*' : null);
  if (!type) return { error: `No known type found. Include one of: ${types.join(', ')}.` };
  const notBad = /\b(not|isn't|aren't|never|don't|do not) (a |an |be )?(defects?|defective|fail\w*|reject\w*)/.test(s);
  const deny = !notBad && /\b(defects?|defective|fail\w*|reject\w*|not (be )?(ok|okay|allow\w*|accept\w*|fine|pass\w*)|(don't|do not|never|no longer|can't|cannot) (allow|accept|pass)|disallow\w*|unacceptable|forbid\w*|ng)\b/.test(s);
  const allow = notBad || /\b(allow\w*|accept\w*|ok|okay|pass\w*|fine)\b/.test(s);
  if (!deny && !allow) return { error: "Say whether to 'allow' or 'reject' it." };
  const all = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(millimet(?:er|re)s?|mm|centimet(?:er|re)s?|cm|inch(?:es)?|in\b|")?/g)];
  if (all.length > 1) return { error: 'Use one size per rule.' };
  let op = null, mm = null;
  if (all.length) {
    const m = all[0]; if (!m[2]) return { error: 'Add a unit to the size: mm, cm or inches.' };
    mm = +(+m[1] * (/^c/.test(m[2]) ? 10 : /^(i|")/.test(m[2]) ? 25.4 : 1)).toFixed(2);
    const pre = s.slice(0, m.index).trim(), post = s.slice(m.index + m[0].length).trim();
    if (/^(or|and) (less|smaller|under|below|shorter)\b/.test(post) || /(up to|at most|within|max(imum)?( of)?|<=|≤|(no|not) (more|larger|bigger|longer|greater) than|not (over|above|exceeding))$/.test(pre)) op = 'le';
    else if (/^(or|and) (more|larger|bigger|over|above|longer|up)\b/.test(post) || /(at least|min(imum)?( of)?|>=|≥|(no|not) (less|smaller|shorter) than|not (under|below))$/.test(pre)) op = 'ge';
    else if (/(under|below|(less|smaller|shorter) than|<)$/.test(pre)) op = 'lt';
    else if (/(over|above|exceeding|(more|larger|bigger|longer|greater) than|>)$/.test(pre)) op = 'gt';
    if (!op) return { error: "Say how the size applies, for example 'up to 5mm' or 'over 5mm'." };
  }
  return { rule: { type, op, mm, verdict: deny ? 'NG' : 'OK', text: src } };
}

/** 검증 사진 전체를 기준 묶음으로 다시 판정한다. set: [{scan,label}] */
export function replay(model, set, crit, mmPerPx) {
  const out = set.map(s => judge(regions(model, s.scan, crit.margin, mmPerPx), crit).verdict);
  return { out, right: out.filter((v, i) => v === set[i].label).length,
    missed: out.filter((v, i) => v === 'OK' && set[i].label === 'NG').length,
    over: out.filter((v, i) => v === 'NG' && set[i].label === 'OK').length,
    hold: out.filter(v => v === 'HOLD').length };
}
/** 새 기준을 막아야 하는 사진 번호: 불량을 새로 통과시키거나, 맞던 판정이 틀려지는 경우 */
export function regressions(before, after, set) {
  return set.flatMap((s, i) => (after.out[i] === 'OK' && s.label === 'NG' && before.out[i] !== 'OK') ||
    (before.out[i] === s.label && after.out[i] !== s.label) ? [i] : []);
}
