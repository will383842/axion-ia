/** Mes données v2027 : les six droits, la marche à suivre, les liens. Aucune action : contact par e-mail, comme aujourd'hui. */
import Link from "next/link";

import {
  HeroDonnees2027,
  PageDonnees2027,
  VoirAussi2027,
} from "@/components/pages-2027/donnees/GabaritDonnees";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { MAILTO_DROITS } from "../mailto-droits";
import { DROITS, ETAPES, LIENS, MAIL } from "./contenu-2027";

export function MesDonnees2027() {
  return (
    <PageDonnees2027 cle="mes-donnees">
      <HeroDonnees2027
        scene="mesDonnees"
        nomPage="Mes données"
        chemin="/mes-donnees"
        chip="RGPD · GDPR"
        titre={{ avant: "Mes données ", accent: "RGPD" }}
        intro="Axion-IA.com traite vos données conformément au RGPD UE 2016/679. Voici comment exercer vos droits."
        introTel="Six droits, un seul e-mail."
        chiffres={[
          { gros: "6", legende: "droits" },
          { gros: "30 jours", legende: "pour répondre (art. 12)" },
        ]}
        actions={
          <a className="p27-btn" href={MAILTO_DROITS}>
            Écrire pour exercer un droit
          </a>
        }
      />
      <section className="x-bloc" aria-labelledby="t-droits">
        <div className="p27-in">
          <Titre niveau={2} id="t-droits" texte={{ avant: "Vos six ", accent: "droits" }} />
          <ul className="x-droits">
            {DROITS.map(([h, p]) => (
              <li key={h}>
                <details open>
                  <summary>
                    <span className="x-droit-t">{h}</span>
                    <span className="pl" aria-hidden="true" />
                  </summary>
                  <p className="tx">{p}</p>
                </details>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="x-bloc sable" aria-labelledby="t-exercer">
        <div className="p27-in">
          <Titre
            niveau={2}
            id="t-exercer"
            texte={{ avant: "Comment ", accent: "exercer", apres: " un droit" }}
          />
          <ol className="x-etapes">
            {ETAPES.map(([b, t]) => (
              <li key={b}>
                <div>
                  <b>{b}</b>
                  <span>{t}</span>
                </div>
              </li>
            ))}
          </ol>
          <div className="x-actions">
            <a className="l-bt" href={MAILTO_DROITS}>
              Écrire à {MAIL}
            </a>
            <Link className="l-bt" href="/fr/rgpd" prefetch={false}>
              Voir la politique RGPD complète
            </Link>
          </div>
        </div>
      </section>
      <VoirAussi2027 liens={LIENS} />
    </PageDonnees2027>
  );
}
