// SPDX-License-Identifier: Apache-2.0
//
// Guards for links in model output. Answers are built from document text, and
// a poisoned document can instruct the model to emit a link whose URL carries
// other document text to an attacker's server. Images are blocked outright by
// the renderer (they load with no click); links need a click, so we show
// where they go and strip anything that looks like a data payload.

/** Query strings longer than this are dropped from outside links. */
export const MAX_QUERY_LENGTH = 64;

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

export interface SafeLink {
  /** The URL to put in `href`. */
  href: string;
  /** What to show the user as the destination (host, or address for mailto). */
  destination: string;
}

/**
 * Returns a sanitized link for an outside URL, or `null` when the URL should
 * not be clickable at all (unparseable, relative, or an unsafe scheme such as
 * `javascript:` or `data:`).
 */
export function toSafeLink(raw: string | undefined | null): SafeLink | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!SAFE_PROTOCOLS.has(url.protocol)) return null;

  if (url.protocol === 'mailto:') {
    // A mailto body/subject can carry text just like a query string.
    const address = url.pathname;
    return { href: `mailto:${address}`, destination: address };
  }

  if (url.search.length > MAX_QUERY_LENGTH) url.search = '';
  if (url.hash.length > MAX_QUERY_LENGTH) url.hash = '';
  // Credentials in a URL are never legitimate in an answer.
  url.username = '';
  url.password = '';
  return { href: url.toString(), destination: url.host };
}
