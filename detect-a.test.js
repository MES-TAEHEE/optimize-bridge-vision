import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from './engine.js'; import { render, defect, rng } from './sample.js';
const model = E.fit(Array.from({ length: 12 }, (_, i) => render(256, 100 + i)));
for (const k of ["scratch","stain"]) test(k + ': 학습에 없던 사진 40장', () => {
  for (let s = 0; s < 40; s++) assert.equal(E.regions(model, E.scan(model, render(256, 5000 + s, defect(k, rng(9000 + s)))), 1.25, .5).length > 0, k !== 'good', k + ' ' + s);
});
