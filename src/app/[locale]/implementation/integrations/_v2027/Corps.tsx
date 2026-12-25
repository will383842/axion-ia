/**
 * `/implementation/integrations` v2027. Idée visuelle propre à la page : LES FILS QUI RELIENT. Le héros est un
 * faisceau de câbles qui partent de vos outils et se rejoignent en un nœud ; la bande sombre montre le trajet d'un
 * message le long d'un câble, avec l'exemple fictif. Serveur seulement. Feuille : `implementation-integrations.css`.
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

const SLUG = "integrations";

const CABLES: ReadonlyArray<readonly [string, string]> = [
  ["M70 70C170 40 150 200 250 200", "var(--color-terracotta)"],
  ["M430 70C330 40 350 200 250 200", "var(--color-pep-safran)"],
  ["M70 330C170 360 150 200 250 200", "var(--color-mocha)"],
  ["M430 330C330 360 350 200 250 200", "var(--color-terracotta)"],
];
const OUTILS = ["t-mail", "t-chat", "t-doc", "t-chart"] as const;

/** Faisceau de câbles : quatre outils reliés à un nœud central. */
function Fils({ f }: { f: FicheBrique }) {
  return (
    <figure
      className="ig-fils"
      role="img"
      aria-label={`${f.scene.map((s) => s[1]).join(" puis ")}.`}
    >
      <svg viewBox="0 0 500 400" aria-hidden="true" focusable="false">
        {CABLES.map(([d, couleur]) => (
          <g key={d} fill="none" strokeLinecap="round">
            <path d={d} strokeWidth="9" style={{ stroke: couleur }} />
            <path
              className="ig-flux"
              d={d}
              strokeWidth="3"
              style={{ stroke: "var(--color-paper)" }}
            />
          </g>
        ))}
      </svg>
      {OUTILS.map((o, i) => (
        <span key={o} className={`ig-n ig-n${i + 1}`} aria-hidden="true">
          <Picto nom={o} />
        </span>
      ))}
      <span className="ig-c" aria-hidden="true">
        <Picto nom="t-box" />
      </span>
      <span className="ig-t ig-t1" aria-hidden="true">
        {f.scene[0]?.[1]}
      </span>
      <span className="ig-t ig-t2" aria-hidden="true">
        {f.scene[2]?.[1]}
      </span>
    </figure>
  );
}

export function CorpsIntegrations2027() {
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
        visuel={<Fils f={f} />}
      />
      <EnBref texte={f.enBref} />

      <Section id="installe" etiquette="t-inst">
        <Titre niveau={2} large id="t-inst" texte={f.h2Installe} />
        <p className="imp-lead">{f.intro}</p>
        <CartesImp items={f.benefices} variante="bento" classe="ig-bento" />
      </Section>

      <Raccord de="ivoire" vers="mocha" forme="biais" />
      <div className="p27-sec p27-sec--mocha ig-scene">
        <div className="p27-in ig-scene-g">
          <ol className="ig-trajet">
            {f.scene.map(([icone, texte]) => (
              <li key={texte}>
                <span aria-hidden="true">
                  <Picto nom={icone} />
                </span>
                {texte}
              </li>
            ))}
          </ol>
          <figure className="ig-ex">
            <figcaption className="imp-ex">Exemple fictif</figcaption>
            <p className="ig-ex-q">
              <b>{f.exemple.recu}</b>
              {f.exemple.detail}
            </p>
            <p className="ig-ex-r">
              <b>{f.exemple.prepare}</b>
              {f.exemple.texte}
            </p>
            <p className="ig-ex-e">
              <Picto nom="t-shield" />
              {f.exemple.etat}
            </p>
          </figure>
        </div>
      </div>
      <Raccord de="mocha" vers="sable" forme="vague" />

      <Section id="etapes" etiquette="t-et" fond="sable">
        <Titre niveau={2} large id="t-et" texte={{ avant: "Quatre ", accent: "étapes" }} />
        <EtapesImp etapes={f.etapes} variante="frise" />
      </Section>
      <Raccord de="sable" vers="ivoire" forme="arche" />

      <FaqBrique f={f} />
      <SuiteBrique f={f} />
    </CadrePage2027>
  );
}
