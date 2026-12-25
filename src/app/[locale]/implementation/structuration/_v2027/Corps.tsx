/**
 * `/implementation/structuration` v2027. Idée visuelle propre à la page : DU TAS AU TABLEAU. Le héros montre, sur
 * papier quadrillé, un tas de PDF en vrac, une flèche tracée à la main, puis un tableau rangé dont une cellule
 * attend la relecture ; la bande des bénéfices reprend le quadrillage. Serveur seulement.
 * Feuille : `implementation-structuration.css`.
 */
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import type { BriqueV2027 } from "../../_v2027/contenu-2027";
import type { FicheBrique } from "../../_v2027/contenu-briques-2027";
import { grapheBrique } from "../../_v2027/jsonld-briques-2027";
import { Picto } from "../../_v2027/pictos";
import {
  FaqBrique,
  SuiteBrique,
  depuisHero,
  filBrique,
  lireBrique,
} from "../../_v2027/famille/brique";
import {
  CartesImp,
  EnBref,
  EtapesImp,
  FeuillesImp,
  HeroImp,
  Raccord,
} from "../../_v2027/famille/kit";

const SLUG = "structuration";
const LIGNES = [0, 1, 2, 3] as const;
const COLONNES = [0, 1, 2] as const;

/** Tas de PDF → flèche → tableau. Les libellés viennent du petit schéma de la brique (« PDF », « Tableau »). */
function TasTableau({ f, brique }: { f: FicheBrique; brique: BriqueV2027 }) {
  return (
    <figure className="st-vis">
      <figcaption className="imp-ex">Exemple fictif</figcaption>
      <div className="st-g" role="img" aria-label={`${f.exemple.recu}. ${f.exemple.prepare}.`}>
        <div className="st-tas" aria-hidden="true">
          <i />
          <i />
          <i />
          <b>{brique.de[1]}</b>
        </div>
        <svg className="st-fleche" viewBox="0 0 120 60" aria-hidden="true" focusable="false">
          <path
            d="M6 40C28 8 70 6 104 30M88 14l18 17-24 6"
            fill="none"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ stroke: "var(--color-terracotta)" }}
          />
        </svg>
        <div className="st-tab" aria-hidden="true">
          <b>
            <Picto nom={brique.vers[0]} />
            {brique.vers[1]}
          </b>
          {LIGNES.map((l) => (
            <span key={l} className="st-l">
              {COLONNES.map((c) => (
                <i key={c} className={l === 2 && c === 2 ? "st-doute" : undefined} />
              ))}
            </span>
          ))}
        </div>
      </div>
      <p className="st-etat">
        <Picto nom="t-shield" />
        {f.exemple.etat}
      </p>
    </figure>
  );
}

export function CorpsStructuration2027() {
  const { f, brique } = lireBrique(SLUG);
  return (
    <CadrePage2027 cle="mise-en-place-brique">
      <FeuillesImp page={SLUG} />
      <JsonLd graphe={grapheBrique(f)} />
      <HeroImp
        fil={filBrique(f, brique)}
        titre={f.h1}
        appui={f.appui}
        depuis={depuisHero(SLUG)}
        visuel={<TasTableau f={f} brique={brique} />}
      />
      <EnBref texte={f.enBref} />

      <Raccord de="ivoire" vers="sable" forme="biais" />
      <Section id="installe" etiquette="t-inst" fond="sable">
        <Titre niveau={2} large id="t-inst" texte={f.h2Installe} />
        <p className="imp-lead">{f.intro}</p>
        <CartesImp items={f.benefices} variante="bento" />
        <figure className="st-ex">
          <figcaption className="imp-ex">Exemple fictif</figcaption>
          <p>
            <b>{f.exemple.recu}</b>
            {f.exemple.detail}
          </p>
          <span className="st-ex-f" aria-hidden="true">
            <Picto nom="i-arrow" />
          </span>
          <p>
            <b>{f.exemple.prepare}</b>
            {f.exemple.texte}
          </p>
        </figure>
      </Section>

      <Raccord de="sable" vers="mocha" forme="vague" />
      <Section id="etapes" etiquette="t-et" fond="mocha">
        <Titre niveau={2} large id="t-et" texte={{ avant: "Quatre ", accent: "étapes" }} />
        <EtapesImp etapes={f.etapes} variante="serpentin" />
      </Section>
      <Raccord de="mocha" vers="ivoire" forme="arche" />

      <FaqBrique f={f} />
      <SuiteBrique f={f} />
    </CadrePage2027>
  );
}
