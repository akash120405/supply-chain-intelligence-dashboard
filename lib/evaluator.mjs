import { randomUUID } from 'node:crypto';

/** Evaluate a measurement only when its metric and location scope match. */
export function evaluateEvidence(evidence, rules) {
  if (!evidence || evidence.value === null || evidence.value === undefined || String(evidence.value).trim() === '' || !Number.isFinite(Number(evidence.value)) || !evidence.metric || !evidence.scope || !evidence.observedAt || Number.isNaN(Date.parse(evidence.observedAt))) {
    throw new Error('Evidence needs a metric, numeric value, scope, and observation date.');
  }
  const observation = Number(evidence.value);
  const matching = rules.filter(rule => rule.metric === evidence.metric && rule.scope === evidence.scope && rule.unit === evidence.unit);
  return matching.map(rule => {
    const pass = rule.operator === '>=' ? observation >= rule.threshold : rule.operator === '<=' ? observation <= rule.threshold : null;
    if (pass === null) throw new Error(`Unsupported rule operator: ${rule.operator}`);
    return {
      id: randomUUID(), evidenceId: evidence.id, ruleId: rule.id,
      outcome: pass ? 'within_example_limit' : 'requires_review',
      observedValue: observation, threshold: rule.threshold, unit: rule.unit,
      ruleReference: rule.reference, evaluatedAt: new Date().toISOString(),
      explanation: `${observation} ${rule.unit} ${pass ? 'meets' : 'does not meet'} the example condition ${rule.operator} ${rule.threshold} ${rule.unit}. Human review is required.`
    };
  });
}
