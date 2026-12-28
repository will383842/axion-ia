/** Le premier client : les flyers à remettre à un dirigeant. Les deux pistes sont propres à la page, le reste est commun. */
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import { ETAPES_DU_FLYER, FLYERS, NOTE_DES_FLYERS, PISTES } from "../formules";
import type { PageApporteur } from "../types";
import { Titre } from "./Titre";

const PICTOS = ["livre", "fleche", "coche"] as const;

export function PremierClient({ page }: { page: PageApporteur }) {
  const p = page.premierClient;
  if (!p) return null;
  const pistes = [
    { titre: PISTES[0], texte: p.connaissances, picto: "equipe" as const },
    { titre: PISTES[1], texte: p.visites, picto: "boussole" as const },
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
                  src={`/images/apporteurs/supports/miniatures/${f.fichier}.webp`}
                  alt={`Flyer « ${f.titre} » à remettre à un dirigeant`}
                  width={600}
                  height={849}
                  loading="lazy"
                  decoding="async"
                />
                <b>{f.titre}</b>
              </li>
            ))}
          </ul>
          <div className="aa-flyers-p">
            {pistes.map((x) => (
              <div key={x.titre} className="aa-carte">
                <PictoTrait nom={x.picto} classe="aa-flyers-ic" />
                <h3 className="aa-h3">{x.titre}</h3>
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
      </div>
    </section>
  );
}
