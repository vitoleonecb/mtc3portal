import test from 'node:test';
import assert from 'node:assert/strict';
import { guestWorkshopSaveAccess } from '../services/guestWorkshopSaveAccess.js';

test('a new email may create a guest record without a continuation link', () => {
  assert.equal(guestWorkshopSaveAccess(undefined, null), 'new_guest');
});

test('an existing guest cannot append answers using only an email', () => {
  assert.equal(guestWorkshopSaveAccess({ user_id: 12, user_type: 'guest' }, null), 'guest_link_required');
});

test('a valid link permits only its matching guest record', () => {
  const existing = { user_id: 12, user_type: 'guest' };
  assert.equal(guestWorkshopSaveAccess(existing, { userId: 12 }), 'returning_guest');
  assert.equal(guestWorkshopSaveAccess(existing, { userId: 13 }), 'invalid_link');
  assert.equal(guestWorkshopSaveAccess(undefined, { userId: 12 }), 'invalid_link');
});

test('an existing account cannot receive guest saves', () => {
  assert.equal(guestWorkshopSaveAccess({ user_id: 12, user_type: 'user' }, null), 'existing_user');
  assert.equal(guestWorkshopSaveAccess({ user_id: 12, user_type: 'user' }, { userId: 12 }), 'existing_user');
});
