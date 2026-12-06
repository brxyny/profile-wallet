import assert from 'node:assert/strict';
import { test } from 'node:test';
import { siteSessionMode } from '../src/web/lib/site-session-nav.ts';

test('el menú público distingue visitante, sesión sin perfil y dueño de tarjeta', () => {
  assert.equal(siteSessionMode({ signedIn: false }), 'guest');
  assert.equal(siteSessionMode(null), 'guest');
  assert.equal(siteSessionMode({ signedIn: true }), 'onboarding');
  assert.equal(siteSessionMode({ signedIn: true, profileCode: '' }), 'onboarding');
  assert.equal(siteSessionMode({ signedIn: true, profileCode: 'abcdefgh' }), 'profile');
});
