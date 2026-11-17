import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retrieveDocuments, checkCitations } from './rag.mjs';

test('retrieval selects source passages relevant to the question', () => {
  assert.equal(retrieveDocuments('What is the oxygen percentage in a workplace?')[0].id, 'DOC-153-O2');
  assert.equal(retrieveDocuments('How often are air samples recorded?')[0].id, 'DOC-153-SAMPLING');
  assert.deepEqual(retrieveDocuments('Tell me about payroll'), []);
});

test('citation check rejects unknown and contradictory references', () => {
  const documents = retrieveDocuments('oxygen workplace');
  const finding = { id: 'a1b2', state: 'approved' };
  assert.equal(checkCitations('At least 19 percent. [[DOC-153-O2]]', documents, []).valid, true);
  assert.equal(checkCitations('At least 19 percent.', documents, []).valid, false);
  assert.equal(checkCitations('See [[DOC-NOT-REAL]]', documents, []).valid, false);
  assert.equal(checkCitations('This finding is pending. [[F-a1b2]]', documents, [finding]).valid, false);
});
