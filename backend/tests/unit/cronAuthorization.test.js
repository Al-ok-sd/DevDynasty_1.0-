import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidCronAuthorization } from '../../src/utils/cronAuthorization.js';

describe('Vercel cron authorization', () => {
  it('accepts the configured bearer secret', () => {
    assert.equal(isValidCronAuthorization('Bearer cron-secret-value', 'cron-secret-value'), true);
  });

  it('rejects missing, malformed, or incorrect credentials', () => {
    assert.equal(isValidCronAuthorization(undefined, 'cron-secret-value'), false);
    assert.equal(isValidCronAuthorization('cron-secret-value', 'cron-secret-value'), false);
    assert.equal(isValidCronAuthorization('Bearer wrong-secret', 'cron-secret-value'), false);
    assert.equal(isValidCronAuthorization('Bearer cron-secret-value', ''), false);
  });
});
