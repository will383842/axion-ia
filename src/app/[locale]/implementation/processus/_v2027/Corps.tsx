/**
 * `/implementation/processus` v2027. Idée visuelle propre à la page : LE CIRCUIT. Le héros est un parcours en
 * serpentin : les étapes s'enchaînent le long du tracé et le circuit s'arrête sur un gros bouton de validation ;
 * les quatre étapes reprennent le zigzag sur fond sombre. Serveur seulement. Feuille : `implementation-processus.css`.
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

const SLUG = "processus";

/** Circuit en serpentin : trois stations, puis le bouton de validation. */
function Circuit({ f }: { f: FicheBrique }) {
  return (
    <figure
      className="pr-circuit"
      role="img"
      aria-label={`${f.scene.map((s) => s[1]).join(" puis ")}.`}
    >
      <svg viewBox="0 0 500 400" aria-hidden="true" focusable="false">
        <path
          d="M30 70H390a60 60 0 0 1 0 120H110a60 60 0 0 0 0 120H400"
          fill="none"
          strokeWidth="26"
          strokeLinecap="round"
          style={{ stroke: "var(--color-sand-deep)" }}
        />
        <path
          className="pr-trait"
          d="M30 70H390a60 60 0 0 1 0 120H110a60 60 0 0 0 0 120H400"
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="2 14"
          style={{ stroke: "var(--color-terracotta)" }}
        />
      </svg>
      {f.scene.map(([icone, texte], i) => (
        <span key={texte} className={`pr-st pr-st${i + 1}`} aria-hidden="true">
          <i>
            <Picto nom={icone} />
          </i>
          {texte}
        </span>
      ))}
      <span className="pr-ok" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path
            d="M5 12.5l4.5 4.5L19 7.5"
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ stroke: "var(--color-paper)" }}
          />
        </svg>
      </span>
    </figure>
  );
}

export function CorpsProcessus2027() {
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
        visuel={<Circuit f={f} />}
        secondaire={{ href: "#etapes", libelle: "Quatre étapes" }}
      />
      <EnBref texte={f.enBref} />

      <Raccord de="ivoire" vers="peche" forme="vague" />
      <Section id="installe" etiquette="t-inst" fond="peche">
        <Titre niveau={2} large id="t-inst" texte={f.h2Installe} />
        <p className="imp-lead">{f.intro}</p>
        <CartesImp items={f.benefices} variante="numeros" classe="pr-cartes" />
        <figure className="pr-ex">
          <figcaption className="imp-ex">Exemple fictif</figcaption>
          <p className="pr-ex-q">
            <b>{f.exemple.recu}</b>
            {f.exemple.detail}
          </p>
          <span className="pr-ex-f" aria-hidden="true">
            <Picto nom="i-arrow" />
          </span>
          <p className="pr-ex-r">
            <b>{f.exemple.prepare}</b>
            {f.exemple.texte}
          </p>
          <p className="pr-ex-e">
            <Picto nom="t-shield" />
            {f.exemple.etat}
          </p>
        </figure>
      </Section>

      <Raccord de="peche" vers="mocha" forme="biais" />
      <Section id="etapes" etiquette="t-et" fond="mocha">
        <Titre niveau={2} large id="t-et" texte={{ avant: "Quatre ", accent: "étapes" }} />
        <EtapesImp etapes={f.etapes} variante="serpentin" />
      </Section>
      <Raccord de="mocha" vers="ivoire" forme="vague" />

      <FaqBrique f={f} />
      <SuiteBrique f={f} />
    </CadrePage2027>
  );
}
