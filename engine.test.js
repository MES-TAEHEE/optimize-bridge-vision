import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from './engine.js'; import { render, defect, rng, VALIDATION, TYPES, TYPES_EN } from './sample.js';
const model = E.fit(Array.from({ length: 12 }, (_, i) => render(256, 100 + i)));
const shot = (k, s, mm) => E.scan(model, render(256, 5000 + s, defect(k, rng(9000 + s), mm)));
const reg = sc => E.regions(model, sc, 1.25, .5);
const set = VALIDATION.map(([k, mm, label], i) => ({ scan: shot(k, 700 + i, mm || undefined), label }));
const teach = (crit, k, s, type, mm) => ({ ...crit, cases: [...crit.cases, ...reg(shot(k, s, mm)).map(r => ({ v: r.v, type, verdict: 'NG' }))] });
const empty = { cases: [], rules: [], margin: 1.25 };

// 홈이나 모서리를 가로지르는 긁힘은 대비가 낮아 짧게 측정되는 알려진 한계가 있어 제외한다 (README 참고)
const clear = ({ scratch: q }) => !q || [-1, 1].every(e => [q.x + e * q.c * q.L / 2, q.y + e * q.s * q.L / 2].every(v => v > 20 && v < 108));
test('평탄한 면에서 크기 측정 오차는 1.3mm 이내', () => {
  let n = 0;
  for (let s = 0; s < 40; s++) for (const [k, mm] of [['stain', 3 + s % 8], ['scratch', 12 + s % 12]]) {
    if (!clear(defect(k, rng(9000 + s), mm))) continue;
    const got = reg(shot(k, s, mm))[0].mm; n++; assert.ok(Math.abs(got - mm) < 1.3, k + ' ' + mm + ' -> ' + got);
  }
  assert.ok(n > 60, 'n=' + n);
});
test('배우지 않은 이상은 보류한다', () => assert.equal(E.judge(reg(shot('stain', 3, 8)), empty).verdict, 'HOLD'));
test('사례 4개와 크기 규칙 1개로 검증 사진을 모두 맞힌다', () => {
  let c = teach(empty, 'scratch', 1, '긁힘'); c = teach(c, 'stain', 2, '얼룩', 6); c = teach(c, 'bolt', 3, '볼트 누락'); c = teach(c, 'label', 4, '라벨 틀어짐');
  c.rules = [E.parseRule('얼룩 5mm 이하 허용', TYPES).rule];
  const r = E.replay(model, set, c, .5); assert.equal(r.right, set.length, r.out.join());
  const bad = { ...c, rules: [...c.rules, E.parseRule('얼룩은 모두 허용', TYPES).rule] };
  assert.equal(E.regressions(r, E.replay(model, set, bad, .5), set).length, 2);
});
test('문장 해석', () => {
  const p = t => E.parseRule(t, TYPES);
  assert.deepEqual(p('긁힘 1cm 이상은 불량').rule, { type: '긁힘', op: 'ge', mm: 10, verdict: 'NG', text: '긁힘 1cm 이상은 불량' });
  assert.equal(p('볼트 누락은 허용하지 않음').rule.verdict, 'NG');
  assert.equal(p('모든 이상은 2mm 미만 허용').rule.op, 'lt');
  assert.ok(p('얼룩 5 이하 허용').error); assert.ok(p('얼룩 5mm 허용').error); assert.ok(p('찌그러짐 허용').error); assert.ok(p('얼룩 5mm 이하').error);
});
test('불량 아님은 허용으로 해석', () => assert.equal(E.parseRule('얼룩 3mm 이하는 불량 아님', TYPES).rule.verdict, 'OK'));
test('English rules', () => {
  const p = t => { const { rule: r, error } = E.parseRule(t, TYPES_EN, 'en'); return error ? 'error' : [r.type, r.op, r.mm, r.verdict].join(); };
  for (const [t, want] of [['Allow stains up to 5mm', 'Stain,le,5,OK'], ['Scratches over 1 cm are a defect', 'Scratch,gt,10,NG'], ['Stain 5mm or less is OK', 'Stain,le,5,OK'],
    ['Reject any scratch of at least 10 mm', 'Scratch,ge,10,NG'], ['Missing bolts are not allowed', 'Missing bolt,,,NG'], ["Don't allow skewed labels", 'Skewed label,,,NG'],
    ['Stains no more than 4mm are acceptable', 'Stain,le,4,OK'], ['Any anomaly smaller than 2mm passes', '*,lt,2,OK'], ['Stains under 3mm are not a defect', 'Stain,lt,3,OK'], ['Allow all stains', 'Stain,,,OK'],
    ['Scratches 10mm or longer fail', 'Scratch,ge,10,NG'], ['Allow stains up to 0.2 inches', 'Stain,le,5.08,OK'],
    ['Allow stains up to 5', 'error'], ['Allow 5mm stains', 'error'], ['Allow dents', 'error'], ['Stains up to 5mm', 'error'], ['Allow stains 3mm to 5mm', 'error']]) assert.equal(p(t), want, t);
});
