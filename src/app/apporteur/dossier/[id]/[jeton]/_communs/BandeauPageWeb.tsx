// Le bandeau « Faites d'abord votre page web » : une phrase, un bouton, IDENTIQUE sur « Ma page web »,
// « Mon kit réseaux » et « Mes supports » tant que la page n'est pas publiée. Composant SERVEUR.

import { TEXTES_POUR_DEMARRER as T } from "@/features/apporteurs-reseau/pour-demarrer/textes";

export function BandeauPageWeb({ base }: { base: string }) {
  return (
    <section
      data-bandeau-page-web=""
      className="bg-sand mt-5 grid gap-3 rounded-2xl p-4 text-[18px]"
    >
      <p className="leading-snug font-semibold">{T.bandeau}</p>
      <a
        href={`${base}/ma-page`}
        className="bg-terracotta border-terracotta flex min-h-[56px] items-center justify-center rounded-xl border px-5 py-2 text-center text-[18px] leading-snug font-bold text-white"
      >
        {T.boutonBandeau}
      </a>
    </section>
  );
}
