import { Metadata } from "next";
import { HomePagina } from "@/components/homepage-amina/home-pagina";
import { NL } from "@/components/homepage-amina/copy.nl";
import "@/components/homepage-amina/homepage.css";

// De homepage, Nederlands (standaard). De Engelse versie staat op /en/.
export const metadata: Metadata = {
  title: { absolute: NL.meta.titel },
  // Korte versie voor Google (Alex 29/12, versie 1, 154 tekens: Google toont er ±160). Bij delen blijft de lange tekst.
  description: "Een company brain: alles over hoe je bedrijf werkt op één plek, zodat AI ermee kan werken. Voor Vlaamse kmo's. Krijg een gratis analyse door onze experts.",
  alternates: { canonical: "/", languages: { "nl-BE": "/", en: "/en/", "x-default": "/" } },
  openGraph: { title: NL.meta.titel, description: NL.meta.beschrijving, url: "/", siteName: "Finit Solutions", locale: "nl_BE", type: "website", images: ["/og-finit.png"] },
  twitter: { card: "summary_large_image", title: NL.meta.titel, description: NL.meta.beschrijving, images: ["/og-finit.png"] },
};

export default function Home() {
  return <HomePagina taal="nl" />;
}
