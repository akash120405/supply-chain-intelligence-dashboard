import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEvidence } from './evaluator.mjs';

const rules = [{ id: 'o2', metric: 'oxygen', scope: 'workplace', unit: '%', operator: '>=', threshold: 19, reference: 'example' }];
const base = { id: 'e1', metric: 'oxygen', scope: 'workplace', unit: '%', value: 19, observedAt: '2026-11-17' };
test('limits, missing data, and scope are handled explicitly', () => {
  assert.equal(evaluateEvidence(base, rules)[0].outcome, 'within_example_limit');
  assert.equal(evaluateEvidence({ ...base, value: 18.9 }, rules)[0].outcome, 'requires_review');
  assert.deepEqual(evaluateEvidence({ ...base, scope: 'return air' }, rules), []);
  assert.throws(() => evaluateEvidence({ ...base, value: null }, rules));
  assert.throws(() => evaluateEvidence({ ...base, observedAt: 'invalid' }, rules));
});
