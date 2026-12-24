import type { Metadata } from 'next';

import { EindejaarPagina } from '@/components/eindejaar/eindejaar-pagina';
import { EJ } from '@/components/eindejaar/copy';
import { hubMetadata } from '../hub/metadata';

// Landingspagina van de eindejaarsadvertentie: niet in Google (tijdelijke actie, de hub blijft de vaste pagina).
export const metadata: Metadata = {
  ...hubMetadata(EJ.metaTitel, EJ.metaBeschrijving, '/eindejaar/'),
  robots: { index: false, follow: true },
};

export default function Eindejaar() {
  return <EindejaarPagina />;
}
