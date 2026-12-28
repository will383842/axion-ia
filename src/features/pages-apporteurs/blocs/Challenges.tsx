/** Les challenges du mois : le texte est propre à la page ; la carte, la ligne de parrainage et le bouton sont communs. */
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import { PARRAINAGE_AFFICHE } from "../avantages";
import { TEMPS_DU_CHALLENGE, ligneParrainage } from "../formules";
import type { PageApporteur } from "../types";
import { Bouton } from "./Appel";
import { Titre } from "./Titre";

const PICTOS = ["calendrier", "coche", "etincelle"] as const;

export function Challenges({ page, depuis }: { page: PageApporteur; depuis: string }) {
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
        <div className="aa-chal-d">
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
          {PARRAINAGE_AFFICHE ? <p className="aa-parrain">{ligneParrainage()}</p> : null}
          <Bouton depuis={`${depuis}-primes`} clair />
        </div>
      </div>
    </section>
  );
}
