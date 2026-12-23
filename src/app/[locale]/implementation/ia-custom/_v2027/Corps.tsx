/**
 * `/implementation/ia-custom` v2027. Idée visuelle propre à la page : LE SUR-MESURE DU TAILLEUR. Le héros est un
 * patron de couture (traits de coupe en pointillés, mètre ruban en travers, épingles) ; l'exemple fictif est une
 * étiquette cousue, les étapes montent en escalier. Serveur seulement. Feuille : `implementation-ia-custom.css`.
 */
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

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

const SLUG = "ia-custom";

/** Patron de couture : pièce en pointillés, mètre ruban (sans chiffres), étiquettes épinglées. */
function Coupe({ f }: { f: FicheBrique }) {
  return (
    <figure className="ic-coupe" role="img" aria-label={`${f.coches.join(", ")}.`}>
      <span className="ic-tache" aria-hidden="true" />
      <svg viewBox="0 0 500 400" aria-hidden="true" focusable="false">
        <path
          d="M120 40h150c10 40 50 62 100 60l50 250H90L70 150c40-10 60-50 50-110z"
          strokeWidth="2"
          strokeLinejoin="round"
          style={{ fill: "var(--color-paper)", stroke: "var(--color-border-strong)" }}
        />
        <path
          d="M120 40h150c10 40 50 62 100 60l50 250H90L70 150c40-10 60-50 50-110z"
          fill="none"
          strokeWidth="4"
          strokeDasharray="14 10"
          strokeLinejoin="round"
          strokeLinecap="round"
          transform="translate(25 20) scale(0.9)"
          style={{ stroke: "var(--color-terracotta)" }}
        />
        <path
          d="M250 120v170m-12-16l12 16 12-16m-24-138l12-16 12 16"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ stroke: "var(--color-mocha)" }}
        />
        <path
          d="M90 350l-14 12m344-12l14 12M270 40l6-16"
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          style={{ stroke: "var(--color-mocha)" }}
        />
      </svg>
      <span className="ic-ruban" aria-hidden="true" />
      {f.coches.map((c, i) => (
        <span key={c} className={`ic-et ic-et${i + 1}`} aria-hidden="true">
          {c}
        </span>
      ))}
    </figure>
  );
}

export function CorpsIaCustom2027() {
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
        visuel={<Coupe f={f} />}
      />
      <Raccord de="sable" vers="ivoire" forme="arche" />
      <EnBref texte={f.enBref} />

      <Section id="installe" etiquette="t-inst">
        <div className="ic-tete">
          <div>
            <Titre niveau={2} large id="t-inst" texte={f.h2Installe} />
            <p className="imp-lead">{f.intro}</p>
            <ol className="ic-fil">
              {f.scene.map(([icone, texte]) => (
                <li key={texte}>
                  <span aria-hidden="true">
                    <Picto nom={icone} />
                  </span>
                  {texte}
                </li>
              ))}
            </ol>
          </div>
          <figure className="ic-ex">
            <figcaption className="imp-ex">Exemple fictif</figcaption>
            <p className="ic-ex-q">
              <b>{f.exemple.recu}</b>
              {f.exemple.detail}
            </p>
            <p className="ic-ex-r">
              <b>{f.exemple.prepare}</b>
              {f.exemple.texte}
            </p>
            <p className="ic-ex-e">
              <Picto nom="t-shield" />
              {f.exemple.etat}
            </p>
          </figure>
        </div>
        <CartesImp items={f.benefices} variante="rangs" classe="ic-cartes" />
      </Section>

      <Raccord de="ivoire" vers="brique" forme="arche" />
      <Section id="etapes" etiquette="t-et" fond="brique">
        <Titre niveau={2} large id="t-et" texte={{ avant: "Quatre ", accent: "étapes" }} />
        <EtapesImp etapes={f.etapes} variante="escalier" />
      </Section>
      <Raccord de="brique" vers="ivoire" forme="biais" />

      <FaqBrique f={f} />
      <SuiteBrique f={f} />
    </CadrePage2027>
  );
}
