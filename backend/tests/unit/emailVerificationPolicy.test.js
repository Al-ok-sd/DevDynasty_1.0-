import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { requiresEmailVerification } from '../../src/utils/emailVerificationPolicy.js';

describe('email verification policy', () => {
  it('skips email verification in development only', () => {
    assert.equal(requiresEmailVerification('development'), false);
    assert.equal(requiresEmailVerification('test'), true);
    assert.equal(requiresEmailVerification('production'), true);
  });
});
