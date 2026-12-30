/** Le premier client : les flyers à remettre à un dirigeant. Les deux pistes sont propres à la page, le reste est commun. */
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import { ETAPES_DU_FLYER, FLYERS, FLYERS_METIER, NOTE_DES_FLYERS } from "../formules";
import type { PageApporteur } from "../types";
import { Bouton } from "./Appel";
import { Titre } from "./Titre";

const PICTOS = ["livre", "fleche", "coche"] as const;

export function PremierClient({ page, depuis }: { page: PageApporteur; depuis: string }) {
  const p = page.premierClient;
  if (!p) return null;
  const pistes = [
    { texte: p.connaissances, picto: "equipe" as const },
    { texte: p.visites, picto: "boussole" as const },
  ];
  return (
    <section
      id="premier-client"
      className="aa-sec aa-sec--sable aa-flyers"
      aria-labelledby="premier-client-titre"
    >
      <div className="p27-in">
        <Titre niveau={2} id="premier-client-titre" texte={p.intertitre} accent={p.accent} />
        <div className="aa-flyers-g">
          <ul className="aa-flyers-l">
            {FLYERS.map((f) => (
              <li key={f.fichier}>
                {/* eslint-disable-next-line @next/next/no-img-element -- pages sans module client : une image simple, déjà légère */}
                <img
                  src={`/images/apporteurs/guide-flyers/${f.fichier}.webp`}
                  alt={f.alt}
                  width={600}
                  height={849}
                  loading="lazy"
                  decoding="async"
                />
              </li>
            ))}
          </ul>
          {page.flyersMetier && (
            <div className="aa-flyers-m">
              <p>{page.flyersMetier.accroche}</p>
              <ul className="aa-flyers-l">
                {page.flyersMetier.choix.map((cle) => (
                  <li key={cle}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- pages sans module client : une image simple, déjà légère */}
                    <img
                      src={`/images/apporteurs/guide-flyers/${FLYERS_METIER[cle].fichier}.webp`}
                      alt={FLYERS_METIER[cle].alt}
                      width={600}
                      height={842}
                      loading="lazy"
                      decoding="async"
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="aa-flyers-p">
            {pistes.map((x) => (
              <div key={x.picto} className="aa-carte">
                <PictoTrait nom={x.picto} classe="aa-flyers-ic" />
                <p>{x.texte}</p>
              </div>
            ))}
          </div>
        </div>
        <ol className="aa-flyers-e">
          {ETAPES_DU_FLYER.map((t, i) => (
            <li key={t}>
              <PictoTrait nom={PICTOS[i]!} classe="aa-flyers-ic" />
              <b>{t}</b>
            </li>
          ))}
        </ol>
        <p className="aa-flyers-n">{NOTE_DES_FLYERS}</p>
        <Bouton depuis={`${depuis}-supports`} />
      </div>
    </section>
  );
}
