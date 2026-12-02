import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newVenueLinkId, signVenueLink, verifyVenueLink } from './venueToken';

test('venue links can be recreated but tampering is rejected', () => {
  process.env.VENUE_LINK_SECRET = 'test-secret-with-at-least-32-bytes';
  const id = newVenueLinkId();
  const token = signVenueLink(id);
  assert.equal(verifyVenueLink(token), id);
  assert.equal(signVenueLink(id), token);
  assert.equal(verifyVenueLink(`${newVenueLinkId()}.${token.split('.')[1]}`), null);
  assert.equal(verifyVenueLink('invalid'), null);
});

test('venue links require a configured secret', () => {
  const previous = process.env.VENUE_LINK_SECRET;
  delete process.env.VENUE_LINK_SECRET;
  try {
    assert.throws(() => signVenueLink(newVenueLinkId()), /VENUE_LINK_SECRET/);
  } finally {
    if (previous !== undefined) process.env.VENUE_LINK_SECRET = previous;
  }
});