import type { Metadata } from 'next';

import { EindejaarPagina } from '@/components/eindejaar/eindejaar-pagina';
import { EJ } from '@/components/eindejaar/copy';
import { hubMetadata } from '../hub/metadata';

// Landingspagina van de eindejaarsadvertentie: niet in Google (tijdelijke actie, de hub blijft de vaste pagina).
const BASIS = hubMetadata(EJ.metaTitel, EJ.metaBeschrijving, '/eindejaar/');
// Eigen deelbeeld in de kitstijl (WhatsApp, LinkedIn, Messenger), met de kop en de prijzen van de pagina.
const BEELD = { url: '/eindejaar/og-eindejaar.jpg', width: 1200, height: 630, alt: 'Heb je nog budget over voor 2026? Finit Solutions' };
export const metadata: Metadata = {
  ...BASIS,
  openGraph: { ...BASIS.openGraph, images: [BEELD] },
  twitter: { ...BASIS.twitter, images: [BEELD.url] },
  robots: { index: false, follow: true },
};

export default function Eindejaar() {
  return <EindejaarPagina />;
}
