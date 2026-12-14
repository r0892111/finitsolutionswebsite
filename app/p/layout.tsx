import * as React from 'react';
import type { Metadata } from 'next';

import { MC_UIT_ADRESBALK } from '@/lib/dm-contact';

// De pagina's uit de Instagram-DM (/p/brein/): voor wie de link kreeg, dus niet in zoekmachines.
export const metadata: Metadata = {
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

// Geen navbar of footer van de site, net als de hub. Het script haalt het contactnummer van ManyChat
// (?mc=) uit de adresbalk vóór de rest laadt, zodat geen meetprogramma het in de link ziet
// (lib/dm-contact.ts).
export default function DmLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="hp">
      <script dangerouslySetInnerHTML={{ __html: MC_UIT_ADRESBALK }} />
      {children}
    </div>
  );
}
