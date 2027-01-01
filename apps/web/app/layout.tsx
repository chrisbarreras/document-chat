// SPDX-License-Identifier: Apache-2.0
import type { ReactNode } from 'react';
import './globals.css';

// Every page renders per request: the Content-Security-Policy nonce is new on
// each one, and Next.js can only put it on the scripts of a page it renders
// then. A prerendered page's scripts would carry no nonce
// and be refused.
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'document-chat',
  description: 'Public Apache 2.0 starter for a document Q&A system.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
