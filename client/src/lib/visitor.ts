/**
 * The anonymous visitor id that lets someone APPRECIATE without an account.
 *
 * A random UUID kept in this browser and sent with community requests. It
 * identifies nobody: the server stores only an HMAC of it, and it is not
 * linked to anything else the browser holds. Where storage is blocked (some
 * private windows) the id lives for the tab - appreciating still works, it is
 * just not remembered once the tab closes.
 */
import { VISITOR_HEADER } from '@artinu/shared';

const KEY = 'artinu.visitor';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let tabOnly: string | null = null;

function freshId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function visitorId(): string {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored && UUID.test(stored)) return stored;
    const id = freshId();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return (tabOnly ??= freshId());
  }
}

export const visitorHeaders = (): Record<string, string> => ({ [VISITOR_HEADER]: visitorId() });
