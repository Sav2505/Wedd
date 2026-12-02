import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

function getSecret(): string {
  const secret = process.env.VENUE_LINK_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('VENUE_LINK_SECRET must contain at least 32 bytes');
  }
  return secret;
}

export function newVenueLinkId(): string {
  return randomBytes(32).toString('base64url');
}

export function signVenueLink(id: string): string {
  const signature = createHmac('sha256', getSecret()).update(id).digest('base64url');
  return `${id}.${signature}`;
}

export function verifyVenueLink(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]{43}$/.test(parts[0]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[1])) return null;
  const expected = Buffer.from(signVenueLink(parts[0]).split('.')[1], 'base64url');
  const actual = Buffer.from(parts[1], 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  return parts[0];
}