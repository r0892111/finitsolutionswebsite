"use client";

/**
 * Wat een leadformulier toont als er in dit tabblad al een aanvraag vertrok (lib/aanvraag-verstuurd.ts,
 * Alex 19/12: dubbele aanvragen). Eerst de geruststelling, het formulier pas na een tik op `toch`
 * (wie echt iets wil toevoegen, kan dat; de server voegt het dan bij de eerste aanvraag).
 */
import { useEffect, useState } from "react";
import { alVerstuurd } from "@/lib/aanvraag-verstuurd";

/** True als er in dit tabblad al een aanvraag vertrok. Pas na het laden (static export: de server weet het niet). */
export function useAlVerstuurd(): [boolean, () => void] {
  const [al, setAl] = useState(false);
  useEffect(() => {
    setAl(alVerstuurd() !== null);
  }, []);
  return [al, () => setAl(false)];
}

/** Na 6 s versturen: true, zodat het formulier "nog even geduld" kan tonen. */
export function useTraag(bezig: boolean, na = 6000): boolean {
  const [traag, setTraag] = useState(false);
  useEffect(() => {
    if (!bezig) {
      setTraag(false);
      return;
    }
    const t = window.setTimeout(() => setTraag(true), na);
    return () => window.clearTimeout(t);
  }, [bezig, na]);
  return traag;
}

export function AlOntvangen({
  tekst,
  onToch,
  className = "",
}: {
  tekst: { titel: string; sub: string; toch: string };
  onToch: () => void;
  className?: string;
}) {
  return (
    <div role="status" className={`flex flex-col items-center py-6 text-center ${className}`}>
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E6ECF9]" aria-hidden="true">
        <svg viewBox="0 0 48 48" className="h-7 w-7" fill="none">
          <path d="M12 25 L20 33 L36 15" stroke="#1A2D63" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <p className="hp-display hp-display-sm mt-5 max-w-[30rem] text-balance text-[1.3rem] font-semibold leading-[1.25] text-[#1A2D63]">{tekst.titel}</p>
      <p className="mt-2 max-w-[30rem] text-[1rem] leading-[1.6] text-[#3D4766]">{tekst.sub}</p>
      <button type="button" onClick={onToch} className="hp-link mt-5 text-[0.9375rem] font-medium text-[#1A2D63] underline underline-offset-4">
        {tekst.toch}
      </button>
    </div>
  );
}
