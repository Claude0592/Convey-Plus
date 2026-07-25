const test = require('node:test');
const assert = require('node:assert/strict');
const { statusFromEnv, nextRun } = require('../lib/agent');

test('connection status requires complete credentials', () => {
  assert.deepEqual(statusFromEnv({ OPENAI_API_KEY: 'x', FACEBOOK_PAGE_ID: '1' }), { openai: true, facebook: false, tiktok: false });
  assert.equal(statusFromEnv({ FACEBOOK_PAGE_ID: '1', FACEBOOK_PAGE_TOKEN: 'x' }).facebook, false);
  assert.equal(statusFromEnv({ FACEBOOK_PAGE_ID: '1', FACEBOOK_PAGE_TOKEN: 'x', PUBLIC_BASE_URL: 'https://example.com' }).facebook, true);
});

test('nextRun returns null when scheduling is disabled', () => assert.equal(nextRun({ enabled: false }), null));

test('nextRun advances to the configured daily time', () => {
  const result = nextRun({ enabled: true, time: '09:00', timezone: 'Etc/UTC' }, new Date('2026-07-25T08:30:00Z'));
  assert.equal(result, '2026-07-25T09:00:00.000Z');
});
