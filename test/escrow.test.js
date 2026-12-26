'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { proofHash, nextState } = require('../src/escrow');

test('proofHash is deterministic and view-sensitive', () => {
  const a = proofHash('https://x/reel/1', 1540, 'c1');
  assert.strictEqual(a, proofHash('https://x/reel/1', 1540, 'c1'));
  assert.notStrictEqual(a, proofHash('https://x/reel/1', 1541, 'c1'));
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('proofHash rejects bad input', () => {
  assert.throws(() => proofHash('', 10, 'c1'));
  assert.throws(() => proofHash('u', -1, 'c1'));
});

test('state machine happy path', () => {
  let s = 'created';
  s = nextState(s, 'fund');
  s = nextState(s, 'submit_proof');
  s = nextState(s, 'approve', { views: 1540, minViews: 1000 });
  assert.strictEqual(s, 'released');
});

test('approve below milestone is rejected', () => {
  assert.throws(() => nextState('proof_submitted', 'approve', { views: 10, minViews: 1000 }));
});

test('invalid transitions throw, terminal states are final', () => {
  assert.throws(() => nextState('created', 'approve', { views: 9e9, minViews: 1 }));
  assert.throws(() => nextState('released', 'refund'));
  assert.strictEqual(nextState('funded', 'refund'), 'refunded');
});
