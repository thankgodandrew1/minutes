import { isIP } from 'net';

/**
 * The visitor's address for rate limits. Directly connected, it is the socket address. Behind
 * trusted proxies (Render adds one), each proxy appends the address it received the request from
 * to X-Forwarded-For, so the visitor is `hops` entries from the right. Entries further left can be
 * written by the visitor and are never trusted. TRUSTED_PROXY_HOPS=0 (the default) ignores the header.
 */
export function clientAddress(
  socketAddress: string | undefined,
  forwardedFor: string | string[] | undefined,
  hops = Number(process.env.TRUSTED_PROXY_HOPS || 0)
) {
  const socket = socketAddress || '127.0.0.1';
  if (!Number.isInteger(hops) || hops < 1 || hops > 5) return socket;
  const header = Array.isArray(forwardedFor) ? forwardedFor.join(',') : forwardedFor || '';
  const chain = header
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const candidate = chain[chain.length - hops];
  return candidate && isIP(candidate) ? candidate : socket;
}
