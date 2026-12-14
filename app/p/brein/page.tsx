import type { Metadata } from 'next';

import { PromptDmPagina } from '@/components/prompt-dm/prompt-dm-pagina';
import { BREIN } from '@/components/prompt-dm/brein';

// De BREIN-prompt voor wie hem in de Instagram-DM vroeg. Niet in zoekmachines (zie ../layout.tsx).
export const metadata: Metadata = {
  title: BREIN.metaTitel,
  description: BREIN.metaBeschrijving,
  alternates: { canonical: BREIN.pad },
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export default function BreinPrompt() {
  return <PromptDmPagina />;
}
