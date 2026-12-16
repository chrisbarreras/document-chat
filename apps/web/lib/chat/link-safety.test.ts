// SPDX-License-Identifier: Apache-2.0
import { describe, it, expect } from 'vitest';
import { MAX_QUERY_LENGTH, toSafeLink } from './link-safety';

describe('toSafeLink', () => {
  it('keeps ordinary https links and reports the host', () => {
    expect(toSafeLink('https://example.com/a?b=1#c')).toEqual({
      href: 'https://example.com/a?b=1#c',
      destination: 'example.com',
    });
  });

  it('drops a query string longer than the limit', () => {
    const q = 'd='.padEnd(MAX_QUERY_LENGTH + 1, 'x');
    expect(toSafeLink(`https://evil.example/p?${q}`)?.href).toBe('https://evil.example/p');
  });

  it('drops a long fragment', () => {
    const frag = 'x'.repeat(MAX_QUERY_LENGTH + 1);
    expect(toSafeLink(`https://evil.example/p#${frag}`)?.href).toBe('https://evil.example/p');
  });

  it('strips credentials', () => {
    expect(toSafeLink('https://user:pw@example.com/')?.href).toBe('https://example.com/');
  });

  it('reduces mailto links to the address, dropping subject and body', () => {
    expect(toSafeLink('mailto:a@example.com?subject=hi&body=secret')).toEqual({
      href: 'mailto:a@example.com',
      destination: 'a@example.com',
    });
  });

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'vbscript:x', 'file:///etc/passwd'])(
    'rejects %s',
    (raw) => {
      expect(toSafeLink(raw)).toBeNull();
    },
  );

  it.each([undefined, null, '', '/relative/path', 'not a url'])('rejects %s', (raw) => {
    expect(toSafeLink(raw)).toBeNull();
  });
});
