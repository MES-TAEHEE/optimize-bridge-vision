import * as E from './engine.js';
import { render, defect, rng, VALIDATION, TYPES as TYPES_KO, TYPES_EN, VIEW_MM } from './sample.js';
const EN = document.documentElement.lang === 'en', T = (ko, en) => EN ? en : ko, TYPES = T(TYPES_KO, TYPES_EN), LOCALE = T('ko-KR', 'en-US');
const $ = id => document.getElementById(id), S = E.S, KEY = T('ob-vision-criteria-v1', 'ob-vision-criteria-v1-en');
const NAME = T({ OK: '양품', NG: '불량', HOLD: '보류' }, { OK: 'Pass', NG: 'Fail', HOLD: 'Hold' });
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const canvasOf = (rgba, n) => { const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').putImageData(new ImageData(rgba, n, n), 0, 0); return c; };
const fresh = () => ({ goods: [], model: null, cases: [], rules: [], margin: 1.25, set: [], cur: null, log: [], bad: [] });
const st = { sample: fresh(), mine: fresh() };
let mode = 'sample', sel = 0, heat = false, stream = null, seq = 0;
const cur = () => st[mode];
const mmpx = () => mode === 'sample' ? VIEW_MM / S : Math.max(1, +$('scale').value || 100) / S;
const types = () => [...new Set([...(mode === 'sample' ? TYPES : []), ...cur().cases.map(c => c.type)])];
const crit = s => ({ cases: s.cases, rules: s.rules, margin: s.margin });

function say(text, cls = '') { $('msg').textContent = text; $('msg').className = 'msg ' + cls; }
function save() { if (mode === 'sample') try { localStorage.setItem(KEY, JSON.stringify(crit(st.sample))); } catch { /* 저장 불가 환경에서는 이번 방문에만 유지 */ } }
function rejudge() {
  const s = cur(); if (!s.cur || !s.model) return;
  s.cur.j = E.judge(E.regions(s.model, s.cur.scan, s.margin, mmpx()), s);
  sel = Math.min(sel, Math.max(0, s.cur.j.items.length - 1));
}
function why(j) {
  if (!j.items.length) return T('학습한 양품과 다른 부분이 없습니다.', 'No difference from the learned good parts.');
  const i = j.items.find(i => i.verdict === j.verdict), size = `${i.mm.toFixed(1)}mm`;
  if (i.by === 'none') return T(`배우지 않은 이상이 있습니다(${size}). 이름을 알려 주세요.`, `Found something it has not been taught (${size}). Give it a name.`);
  if (i.by === 'rule') return T(`${i.type ?? '이상'} ${size}, 규칙 “${i.rule}”`, `${i.type ?? 'Anomaly'} ${size}, rule “${i.rule}”`);
  return T(`${i.type} ${size}, 가르친 사례와 비슷합니다.`, `${i.type} ${size}, similar to a taught example.`);
}
function inspect(img) {
  const s = cur(); s.cur = { ...img, scan: E.scan(s.model, img.rgba) }; sel = 0; rejudge();
  s.log.unshift({ t: new Date(), v: s.cur.j.verdict, why: why(s.cur.j) }); say(''); $('llm-out').textContent = ''; draw();
}
/** 후보 기준을 검증 사진에 먼저 돌려 보고, 문제가 없을 때만 적용한다 */
function apply(cand, done) {
  const s = cur(), next = { ...crit(s), ...cand };
  const before = E.replay(s.model, s.set, crit(s), mmpx()), after = E.replay(s.model, s.set, next, mmpx());
  s.bad = E.regressions(before, after, s.set);
  if (s.bad.length) {
    const leak = s.bad.some(i => after.out[i] === 'OK' && s.set[i].label === 'NG');
    const nums = s.bad.map(i => i + 1).join(', ');
    say(T(`적용하지 않았습니다. 검증 사진 ${nums}번의 ${leak ? '불량이 통과됩니다' : '맞던 판정이 틀려집니다'}. ${leak ? '크기 조건을 붙이거나 더 좁은 기준으로 바꿔 주세요.' : '아래에 표시한 사진을 확인해 주세요.'}`,
      `Not applied. ${leak ? `Defects in validation photo${s.bad.length > 1 ? 's' : ''} ${nums} would pass. Add a size limit or use a narrower rule.` : `Validation photo${s.bad.length > 1 ? 's' : ''} ${nums} would no longer be judged correctly. Check the photos marked below.`}`), 'bad');
    draw(); return false;
  }
  Object.assign(s, next); save(); rejudge();
  const change = s.set.length ? T(` 검증 사진 정답 ${before.right}장 → ${after.right}장.`, ` Correct validation photos: ${before.right} → ${after.right}.`) : '';
  const over = after.over > before.over ? T(` 양품 ${after.over}장이 불량으로 걸립니다. 허용 크기를 함께 알려 주세요.`, ` Good parts now failing: ${after.over}. Add an allowed size as well.`) : '';
  say(done + change + over, over ? '' : 'good'); draw(); return true;
}

function drawMain() {
  const s = cur(), c = $('main'), x = c.getContext('2d'), k = 768 / S, live = mode === 'mine' && stream;
  $('video').hidden = !live; c.hidden = !s.cur || (live && !s.showShot); $('video').hidden = !live || !c.hidden;
  $('empty').hidden = !!s.cur || !!live;
  $('empty').textContent = s.model ? T('검사할 사진을 올리거나 카메라로 촬영하세요.', 'Upload a photo to inspect or take one with the camera.') : T(`양품 사진을 먼저 등록하세요. 현재 ${s.goods.length}장, 최소 5장`, `Add photos of good parts first. ${s.goods.length} added, at least 5 needed`);
  if (!s.cur) return;
  x.drawImage(s.cur.canvas, 0, 0, 768, 768);
  if (heat) {
    const m = new Uint8ClampedArray(S * S * 4), t = E.threshold(s.model, s.margin), q = s.cur.scan;
    for (let i = 0; i < S * S; i++) { m[i * 4] = 230; m[i * 4 + 1] = 40; m[i * 4 + 2] = 10; m[i * 4 + 3] = Math.min(210, q.z[i] / t * 90); }
    x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(0, 0, 768, 768);
    x.drawImage(canvasOf(m, S), q.dx * k, q.dy * k, 768, 768);
  }
  s.cur.j.items.forEach((r, i) => {
    const X = r.x * k - 12, Y = r.y * k - 12, w = r.w * k + 24, h = r.h * k + 24, col = { OK: '#14713f', NG: '#d41317', HOLD: '#8f5600' }[r.verdict];
    x.strokeStyle = '#fff'; x.lineWidth = i === sel ? 10 : 7; x.strokeRect(X, Y, w, h); x.strokeStyle = col; x.lineWidth = i === sel ? 6 : 3; x.strokeRect(X, Y, w, h);
    x.font = '600 24px "IBM Plex Sans KR",sans-serif'; const t = `${i + 1} ${r.type ?? T('모르는 이상', 'Unknown')}`, tw = x.measureText(t).width + 18, L = Math.max(0, Math.min(X - 3, 768 - tw)), top = Y > 40 ? Y - 37 : Math.min(730, Y + h);
    x.fillStyle = col; x.fillRect(L, top, tw, 36); x.fillStyle = '#fff'; x.fillText(t, L + 9, top + 26);
  });
}
function draw() {
  const s = cur(), j = s.cur?.j, v = $('verdict');
  drawMain();
  v.className = 'verdict ' + (j?.verdict ?? ''); v.replaceChildren(el('b', j ? NAME[j.verdict] : T('대기', 'Waiting')), el('span', j ? why(j) : T('아직 검사한 사진이 없습니다.', 'Nothing inspected yet.')));
  $('confirm').disabled = !j || j.verdict === 'HOLD' || s.cur.saved; $('missed').disabled = !j || j.verdict !== 'OK' || s.cur.saved; $('heat').disabled = !j;
  $('model-info').textContent = s.model ? T(`${s.model.n}장으로 학습했습니다. 이상 기준 점수 ${E.threshold(s.model, s.margin).toFixed(1)}`, `Learned from ${s.model.n} photos. Anomaly threshold ${E.threshold(s.model, s.margin).toFixed(1)}`) : T(`${s.goods.length}장 등록. 5장부터 학습합니다.`, `${s.goods.length} added. Learning starts at 5.`);
  $('goods').replaceChildren(...s.goods.map(g => g.thumb));
  $('margin').value = s.margin; $('margin-out').textContent = s.margin.toFixed(2) + T('배', '×'); $('margin').disabled = !s.model;
  const items = j?.items ?? [];
  $('regs').replaceChildren(...(items.length ? items.map((r, i) => {
    const b = el('button'); b.type = 'button'; b.setAttribute('aria-pressed', i === sel);
    b.append(el('b', `${i + 1} ${r.type ?? T('모르는 이상', 'Unknown')}`), el('span', NAME[r.verdict], 't-' + r.verdict), el('div', T(`길이 ${r.mm.toFixed(1)}mm, 폭 ${r.wmm.toFixed(1)}mm, ${r.dL < 0 ? '양품보다 어두움' : '양품보다 밝음'}`, `${r.mm.toFixed(1)}mm long, ${r.wmm.toFixed(1)}mm wide, ${r.dL < 0 ? 'darker' : 'lighter'} than a good part`), 'small mute'));
    b.onclick = () => { sel = i; fill(); draw(); }; return b;
  }) : [el('p', j ? T('가르칠 이상이 없습니다.', 'Nothing to teach here.') : T('검사하면 여기에 표시됩니다.', 'Findings appear here after an inspection.'), 'mute small')]));
  $('teach').hidden = !items.length;
  $('types').replaceChildren(...types().map(t => { const o = el('option'); o.value = t; return o; }));
  const rows = [];
  const group = {}; s.cases.forEach(c => (group[c.type + '|' + c.verdict] ??= []).push(c));
  for (const [k, list] of Object.entries(group)) rows.push([T(`${k.split('|')[0]}: ${list[0].verdict === 'NG' ? '불량' : '허용'} (사례 ${list.length}개)`, `${k.split('|')[0]}: ${list[0].verdict === 'NG' ? 'fail' : 'allow'} (examples: ${list.length})`), () => apply({ cases: s.cases.filter(c => !list.includes(c)) }, T('사례를 지웠습니다.', 'Example removed.'))]);
  s.rules.forEach(r => rows.push([r.text, () => apply({ rules: s.rules.filter(q => q !== r) }, T('규칙을 지웠습니다.', 'Rule removed.'))]));
  $('crit').replaceChildren(...(rows.length ? rows.map(([t, f]) => { const li = el('li'), b = el('button', T('삭제', 'Remove')); b.setAttribute('aria-label', T(t + ' 삭제', 'Remove ' + t)); b.onclick = f; li.append(el('span', t), b); return li; }) : [el('li', T('아직 가르친 기준이 없습니다. 발견한 이상은 모두 보류합니다.', 'Nothing taught yet. Every anomaly is put on hold.'), 'mute')]));
  $('reset').disabled = $('export').disabled = !rows.length;
  if (s.model && s.set.length) {
    const r = E.replay(s.model, s.set, crit(s), mmpx());
    $('score').textContent = T(`${s.set.length}장 중 ${r.right}장 정답`, `${r.right} of ${s.set.length} correct`);
    $('score-note').textContent = T(`놓친 불량 ${r.missed}장, 과검 ${r.over}장, 보류 ${r.hold}장. ${mode === 'sample' ? '정답을 미리 정한 사진입니다. 이 가상 공장은 지름 5mm 이하 얼룩만 허용합니다.' : '‘판정이 맞음’을 누른 사진이 쌓입니다.'}`,
      `Missed defects: ${r.missed}. False rejects: ${r.over}. On hold: ${r.hold}. ${mode === 'sample' ? 'The right answers are set in advance: this imaginary factory only allows stains up to 5mm across.' : 'Photos you mark “Verdict is right” collect here.'}`);
    $('set').replaceChildren(...s.set.map((q, i) => { const d = el('div', null, s.bad.includes(i) ? 'bad' : ''); d.append(q.thumb, el('div', `${i + 1}. ${T('정답', 'Answer:')} ${NAME[q.label]}`), el('div', `${T('판정', 'Verdict:')} ${NAME[r.out[i]]}`, r.out[i] === q.label ? 't-OK' : r.out[i] === 'HOLD' ? 't-HOLD' : 't-NG')); return d; }));
  } else { $('score').textContent = T('아직 없음', 'None yet'); $('score-note').textContent = T("검사 후 ‘판정이 맞음’을 누르면 검증 사진으로 저장됩니다.", 'After an inspection, press “Verdict is right” to save the photo for validation.'); $('set').replaceChildren(); }
  $('log').replaceChildren(...s.log.slice(0, 100).map(l => { const tr = el('tr'); tr.append(el('td', l.t.toLocaleTimeString(LOCALE)), el('td', NAME[l.v], 't-' + l.v), el('td', l.why)); return tr; }));
  $('csv').disabled = !s.log.length;
}
function fill() { const r = cur().cur?.j.items[sel]; if (r) { $('type').value = r.type ?? ''; $('limit').value = Math.ceil(r.mm); } }

// 가상 제품
const SHOW = [['scratch', 16], ['stain', 4], ['bolt'], ['good'], ['label'], ['stain', 9]];
function sampleShot(kind, seed, mm) { const d = defect(kind, rng(seed * 7 + 3), mm || undefined); return { rgba: render(S, seed, d), canvas: canvasOf(render(768, seed, d), 768) }; }
function next() {
  const R = rng(31000 + seq), [k, mm] = SHOW[seq] ?? [['good', 'good', 'scratch', 'stain', 'bolt', 'label'][R() * 6 | 0]];
  inspect(sampleShot(k, 40000 + seq, mm)); seq++; fill();
}
$('next').onclick = next;

$('teach').onsubmit = e => e.preventDefault();
document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
  const s = cur(), items = s.cur.j.items, type = $('type').value.trim(), t = b.dataset.t;
  if (!type || type === '*') { say(T('이 부분의 이름을 먼저 적어 주세요.', 'Name this finding first.'), 'bad'); $('type').focus(); return; }
  const mm = +$('limit').value; if (t === 'LIMIT' && !(mm > 0)) { say(T('허용할 크기를 0보다 크게 적어 주세요.', 'Enter an allowed size greater than 0.'), 'bad'); return; }
  const pick = items.filter((r, i) => i === sel || ($('all').checked && !r.type));
  const verdict = t === 'OK' ? 'OK' : 'NG', cand = { cases: [...s.cases, ...pick.map(r => ({ v: r.v, type, verdict }))] };
  if (t === 'LIMIT') cand.rules = [...s.rules.filter(r => !(r.type === type && r.op === 'le')), { type, op: 'le', mm, verdict: 'OK', text: T(`${type} ${mm}mm 이하 허용`, `Allow ${type} up to ${mm}mm`) }];
  if (apply(cand, T(`‘${type}’ 기준을 배웠습니다.`, `Learned “${type}”.`))) fill();
});
$('rule-form').onsubmit = e => {
  e.preventDefault(); const s = cur(); if (!s.model) return say(T('양품을 먼저 학습시켜 주세요.', 'Teach it what good parts look like first.'), 'bad');
  if (!types().length) return say(T('먼저 이상 하나에 이름을 붙여 주세요.', 'Name at least one finding first.'), 'bad');
  const { rule, error } = E.parseRule($('rule').value, types().sort((a, b) => b.length - a.length), T('ko', 'en')); if (error) return say(error, 'bad');
  if (rule.type !== '*' && !s.cases.some(c => c.type === rule.type)) return say(T(`‘${rule.type}’ 사례를 아직 배우지 않았습니다. 해당 이상이 나오면 이름부터 붙여 주세요.`, `It has not seen an example of “${rule.type}” yet. Name one when it appears, then add the rule.`), 'bad');
  if (apply({ rules: [...s.rules, rule] }, T(`이렇게 이해했습니다: ${rule.type === '*' ? '모든 이상' : rule.type}${rule.op ? ` ${rule.mm}mm ${{ le: '이하', lt: '미만', ge: '이상', gt: '초과' }[rule.op]}` : ''}이면 ${NAME[rule.verdict]}.`,
    `Understood as: ${rule.type === '*' ? 'any anomaly' : rule.type}${rule.op ? ` ${{ le: 'up to', lt: 'under', ge: 'of at least', gt: 'over' }[rule.op]} ${rule.mm}mm` : ''} → ${NAME[rule.verdict]}.`))) $('rule').value = '';
};
const thumb = c => { const t = document.createElement('canvas'); t.width = t.height = 128; t.getContext('2d').drawImage(c, 0, 0, 128, 128); return t; };
function keep(label) { const s = cur(); s.set.push({ scan: s.cur.scan, label, thumb: thumb(s.cur.canvas) }); s.cur.saved = true; s.bad = []; }
$('confirm').onclick = () => { keep(cur().cur.j.verdict); say(T('검증 사진에 추가했습니다. 앞으로 새 기준은 이 사진도 통과해야 합니다.', 'Added to the validation photos. New rules must now judge this one correctly too.'), 'good'); draw(); };
$('missed').onclick = () => {
  const s = cur(); keep('NG'); const start = s.margin;
  for (let m = start - .05; m >= 1.05; m -= .05) if (E.regions(s.model, s.cur.scan, m, mmpx()).length) { apply({ margin: +m.toFixed(2) }, T('민감도를 높여 놓친 부분을 찾았습니다. 이름을 알려 주세요.', 'Found the missed area by raising the sensitivity. Give it a name.')); fill(); return; }
  say(T('검증 사진에 불량으로 기록했습니다. 현재 양품의 편차와 구분되지 않아 민감도만으로는 찾을 수 없습니다. 조명이나 촬영 거리를 바꿔 보세요.', 'Recorded as a defect in the validation photos. It cannot be told apart from normal variation, so sensitivity alone will not find it. Try different lighting or a closer shot.'), 'bad'); draw();
};
$('heat').onclick = () => { heat = !heat; $('heat').setAttribute('aria-pressed', heat); drawMain(); };
$('margin').oninput = () => { $('margin-out').textContent = (+$('margin').value).toFixed(2) + T('배', '×'); };
$('margin').onchange = () => { apply({ margin: +$('margin').value }, T('민감도를 바꿨습니다.', 'Sensitivity changed.')); fill(); };
$('scale').onchange = () => { rejudge(); fill(); draw(); };
$('reset').onclick = () => { const s = cur(); s.cases = []; s.rules = []; s.margin = 1.25; s.bad = []; save(); rejudge(); fill(); say(T('가르친 기준을 지웠습니다.', 'Cleared everything you taught.')); draw(); };
function download(name, text, type) { const a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
$('export').onclick = () => download(T('검사기준.json', 'inspection-criteria.json'), JSON.stringify(crit(cur()), null, 2), 'application/json');
$('csv').onclick = () => { const q = v => '"' + String(v).replace(/^([=+\-@])/, "'$1").replaceAll('"', '""') + '"'; download(T('검사이력.csv', 'inspection-log.csv'), '\ufeff' + T('시각,판정,근거', 'Time,Verdict,Reason') + '\r\n' + cur().log.map(l => [l.t.toLocaleString(LOCALE), NAME[l.v], l.why].map(q).join()).join('\r\n'), 'text/csv'); };

// 내 제품: 카메라와 파일
function crop(src, w, h) {
  const n = Math.min(w, h), take = z => { const c = document.createElement('canvas'); c.width = c.height = z; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, (w - n) / 2, (h - n) / 2, n, n, 0, 0, z, z); return c; };
  return { canvas: take(768), rgba: take(S).getContext('2d').getImageData(0, 0, S, S).data };
}
function addGood(img) { cur().goods.push({ rgba: img.rgba, thumb: thumb(img.canvas) }); }
function learn() {
  const s = st.mine;
  if (s.goods.length >= 5) { s.model = E.fit(s.goods.map(g => g.rgba)); s.set = []; s.cur = null; s.cases = []; s.rules = []; say(T(`양품 ${s.goods.length}장으로 학습했습니다. 이제 검사할 수 있습니다.`, `Learned from ${s.goods.length} good parts. Ready to inspect.`), 'good'); }
  else say(T(`양품 ${s.goods.length}장을 등록했습니다. ${5 - s.goods.length}장이 더 필요합니다.`, `Good parts added: ${s.goods.length}. Still needed: ${5 - s.goods.length}.`));
  draw();
}
let want = 'good';
$('file-good').onclick = () => { want = 'good'; $('file').click(); };
$('file-test').onclick = () => { if (!st.mine.model) return say(T('양품 사진 5장을 먼저 등록해 주세요.', 'Add 5 photos of good parts first.'), 'bad'); want = 'test'; $('file').click(); };
$('file').onchange = async () => {
  const files = [...$('file').files]; $('file').value = ''; let failed = 0;
  for (const f of files) try { const b = await createImageBitmap(f), img = crop(b, b.width, b.height); b.close(); if (want === 'good') addGood(img); else { st.mine.showShot = true; inspect(img); } } catch { failed++; }
  if (want === 'good') learn(); fill(); if (failed) say(T(`${failed}장은 열 수 없는 형식입니다. JPG나 PNG로 올려 주세요.`, `Files that could not be opened: ${failed}. Please use JPG or PNG.`), 'bad');
};
function stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; $('cam').textContent = T('카메라 켜기', 'Turn on camera'); for (const i of ['device', 'snap-good', 'snap-test']) $(i).hidden = true; }
async function start(id) {
  try {
    stop(); const got = await navigator.mediaDevices.getUserMedia({ video: { deviceId: id ? { exact: id } : undefined, width: { ideal: 1280 }, height: { ideal: 960 } } });
    if (mode !== 'mine') { got.getTracks().forEach(t => t.stop()); return; }
    stream = got; $('video').srcObject = stream; await $('video').play(); st.mine.showShot = false;
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), now = stream.getVideoTracks()[0].getSettings().deviceId;
    $('device').replaceChildren(...cams.map((d, i) => { const o = el('option', d.label || T(`카메라 ${i + 1}`, `Camera ${i + 1}`)); o.value = d.deviceId; o.selected = d.deviceId === now; return o; }));
    $('cam').textContent = T('카메라 끄기', 'Turn off camera'); $('device').hidden = cams.length < 2; $('snap-good').hidden = $('snap-test').hidden = false; say('');
  } catch (e) { stop(); say(e.name === 'NotAllowedError' ? T('카메라 권한이 필요합니다. 주소창의 권한 설정에서 허용해 주세요.', 'Camera permission is needed. Allow it from the address bar.') : T('카메라를 열 수 없습니다. 연결을 확인하거나 사진을 올려 주세요.', 'Could not open the camera. Check the connection or upload photos instead.'), 'bad'); }
  draw();
}
$('cam').onclick = () => { if (stream) { stop(); draw(); } else start(); };
$('device').onchange = () => start($('device').value);
const grab = () => crop($('video'), $('video').videoWidth, $('video').videoHeight);
$('snap-good').onclick = () => { if (!$('video').videoWidth) return; st.mine.showShot = false; addGood(grab()); learn(); };
$('snap-test').onclick = () => {
  if (st.mine.showShot) { st.mine.showShot = false; $('snap-test').textContent = T('촬영해서 검사', 'Take and inspect'); return draw(); }
  if (!st.mine.model) return say(T('양품을 5장 이상 먼저 촬영해 주세요.', 'Take at least 5 photos of good parts first.'), 'bad'); if (!$('video').videoWidth) return;
  st.mine.showShot = true; $('snap-test').textContent = T('다시 촬영', 'Retake'); inspect(grab()); fill();
};
$('clear').onclick = () => { st.mine = fresh(); $('snap-test').textContent = T('촬영해서 검사', 'Take and inspect'); say(T('등록한 사진을 모두 지웠습니다.', 'Removed all your photos.')); draw(); };
function tab(m) {
  if (m !== 'mine') stop(); mode = m; sel = 0;
  for (const t of ['sample', 'mine']) $('tab-' + t).setAttribute('aria-pressed', t === m);
  $('mine-tools').hidden = $('scale-box').hidden = m !== 'mine'; $('next').hidden = m === 'mine'; say(''); $('llm-out').textContent = ''; fill(); draw();
}
$('tab-sample').onclick = () => tab('sample'); $('tab-mine').onclick = () => tab('mine');

// 로컬 LLM (Ollama)
$('ollama-cmd').textContent = `$env:OLLAMA_ORIGINS="${location.origin}"; ollama serve`;
const llm = (t, c = '') => { $('llm-out').textContent = t; $('llm-out').className = 'msg ' + c; };
const base = () => $('llm-url').value.trim().replace(/\/+$/, '');
async function call(path, body, ms) {
  const r = await fetch(base() + path, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined, headers: body ? { 'Content-Type': 'application/json' } : undefined, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(T(`Ollama 응답 오류 ${r.status}`, `Ollama returned error ${r.status}`)); return r.json();
}
const fail = e => llm(e.name === 'TimeoutError' ? T('응답 시간이 초과되었습니다. 더 작은 모델로 시도해 주세요.', 'The request timed out. Try a smaller model.') : e instanceof TypeError ? T('연결할 수 없습니다. Ollama 실행 여부, 위 접속 허용 설정, 브라우저의 로컬 네트워크 권한을 확인해 주세요.', 'Could not connect. Check that Ollama is running, that access is allowed as shown above, and that the browser has local network permission.') : e.message, 'bad');
$('llm-test').onclick = async () => {
  llm(T('연결 중입니다.', 'Connecting.'));
  try { const m = (await call('/api/tags', null, 8000)).models ?? []; $('llm-models').replaceChildren(...m.map(q => { const o = el('option'); o.value = q.name; return o; })); llm(m.length ? T(`연결되었습니다. 설치된 모델: ${m.map(q => q.name).join(', ')}`, `Connected. Installed models: ${m.map(q => q.name).join(', ')}`) : T('연결되었지만 설치된 모델이 없습니다.', 'Connected, but no models are installed.'), m.length ? 'good' : ''); } catch (e) { fail(e); }
};
$('llm').onsubmit = async e => {
  e.preventDefault(); const s = cur(), shot = s.cur; if (!shot) return llm(T('먼저 사진을 검사해 주세요.', 'Inspect a photo first.'), 'bad'); if (!$('llm-model').value.trim()) return llm(T('모델 이름을 적어 주세요.', 'Enter a model name.'), 'bad');
  llm(T('로컬 모델이 사진을 보고 있습니다.', 'The local model is looking at the photo.'));
  const facts = shot.j.items.map((r, i) => `${i + 1}. ${T('위치', 'Position')} (${Math.round((r.x + r.w / 2) / S * 100)}%, ${Math.round((r.y + r.h / 2) / S * 100)}%), ${T('길이', 'length')} ${r.mm.toFixed(1)}mm, ${T('분류', 'type')} ${r.type ?? T('미확인', 'unknown')}`).join('\n') || T('없음', 'none');
  const rules = [...s.rules.map(r => r.text), ...new Set(s.cases.map(c => `${c.type}: ${c.verdict === 'NG' ? T('불량', 'fail') : T('허용', 'allow')}`))].join('\n') || T('없음', 'none');
  try {
    const r = await call('/api/chat', { model: $('llm-model').value.trim(), stream: false, format: { type: 'object', properties: { opinion: { type: 'string', enum: T(['양품', '불량', '확인 필요'], ['Pass', 'Fail', 'Needs review']) }, reason: { type: 'string' } }, required: ['opinion', 'reason'] }, options: { temperature: 0 },
      messages: [{ role: 'user', content: T(`제조 검사 보조로서 사진을 보고 소견을 한국어 두 문장 이내로 쓰세요. 측정값을 바꾸거나 추측하지 말고, 불확실하면 '확인 필요'를 고르세요.\n[비전 엔진이 찾은 이상]\n${facts}\n[작업자가 정한 기준]\n${rules}`,
        `You assist a manufacturing inspector. Look at the photo and give your opinion in English, in at most two sentences. Do not change or guess measurements. If unsure, choose 'Needs review'.\n[Anomalies found by the vision engine]\n${facts}\n[Criteria set by the operator]\n${rules}`), images: [shot.canvas.toDataURL('image/jpeg', .9).split(',')[1]] }] }, 180000);
    if (cur().cur !== shot) return; const o = JSON.parse(r.message.content); llm(T(`LLM 소견: ${o.opinion}\n${o.reason}`, `LLM opinion: ${o.opinion}\n${o.reason}`));
  } catch (x) { fail(x instanceof SyntaxError ? new Error(T('모델이 형식에 맞지 않는 답을 했습니다. 다른 비전 모델로 시도해 주세요.', 'The model answered in the wrong format. Try another vision model.')) : x); }
};

// 시작
{
  const s = st.sample;
  for (let i = 0; i < 12; i++) { const rgba = render(S, 100 + i); s.goods.push({ rgba, thumb: thumb(canvasOf(rgba, S)) }); }
  s.model = E.fit(s.goods.map(g => g.rgba));
  VALIDATION.forEach(([k, mm, label], i) => { const rgba = render(S, 5700 + i, defect(k, rng(9700 + i), mm || undefined)); s.set.push({ scan: E.scan(s.model, rgba), label, thumb: thumb(canvasOf(rgba, S)) }); });
  try { const c = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(c?.cases) && Array.isArray(c.rules) && c.cases.every(q => q.v?.length === 7)) Object.assign(s, { cases: c.cases, rules: c.rules, margin: +c.margin || 1.25 }); } catch { /* 저장된 기준이 없으면 새로 시작 */ }
  next();
}
