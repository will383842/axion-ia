/** Les challenges du mois : le texte est propre à la page, la carte et ses trois temps sont communs. */
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import { TEMPS_DU_CHALLENGE } from "../formules";
import type { PageApporteur } from "../types";
import { Titre } from "./Titre";

const PICTOS = ["calendrier", "coche", "etincelle"] as const;

export function Challenges({ page }: { page: PageApporteur }) {
  const ch = page.challenges;
  if (!ch) return null;
  return (
    <section
      id="challenges-et-primes"
      className="aa-sec aa-chal"
      aria-labelledby="challenges-et-primes-titre"
    >
      <div className="p27-in aa-chal-g">
        <div>
          <Titre
            niveau={2}
            id="challenges-et-primes-titre"
            texte={ch.intertitre}
            accent={ch.accent}
          />
          <p className="aa-chal-t">{ch.texte}</p>
        </div>
        <ol className="aa-chal-carte">
          {TEMPS_DU_CHALLENGE.map((t, i) => (
            <li key={t}>
              <span className="aa-chal-p" aria-hidden="true">
                <PictoTrait nom={PICTOS[i]!} classe="aa-chal-ic" />
              </span>
              <b>{t}</b>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
