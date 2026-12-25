/**
 * `/implementation/no-code` v2027. Idée visuelle propre à la page : LES BLOCS QUI S'EMBOÎTENT. Le héros est un jeu
 * de construction : votre scénario est déjà posé, le bloc d'IA vient s'y emboîter de biais ; l'exemple fictif est
 * lui-même un bloc. Serveur seulement. Feuille : `implementation-no-code.css`.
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

const SLUG = "no-code";

/** Jeu de construction : trois blocs à tenons, celui de l'IA arrive de biais. */
function Blocs({ f, pose }: { f: FicheBrique; pose: string }) {
  return (
    <figure
      className="nc-blocs"
      role="img"
      aria-label={`${f.scene.map((s) => s[1]).join(" puis ")}.`}
    >
      <span className="nc-tache" aria-hidden="true" />
      {f.scene.map(([icone, texte], i) => (
        <span key={texte} className={`nc-b nc-b${i + 1}`} aria-hidden="true">
          <Picto nom={icone} />
          {texte}
        </span>
      ))}
      <span className="nc-pose" aria-hidden="true">
        {pose}
      </span>
      <span className="nc-mini nc-mini1" aria-hidden="true" />
      <span className="nc-mini nc-mini2" aria-hidden="true" />
    </figure>
  );
}

export function CorpsNoCode2027() {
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
        visuel={<Blocs f={f} pose={brique.vers[1]} />}
        sens="visuel-gauche"
      />
      <EnBref texte={f.enBref} />

      <Section id="installe" etiquette="t-inst">
        <div className="nc-tete">
          <div>
            <Titre niveau={2} large id="t-inst" texte={f.h2Installe} />
            <p className="imp-lead">{f.intro}</p>
          </div>
          <figure className="nc-ex">
            <figcaption className="imp-ex">Exemple fictif</figcaption>
            <p className="nc-ex-q">
              <b>{f.exemple.recu}</b>
              {f.exemple.detail}
            </p>
            <p className="nc-ex-r">
              <b>{f.exemple.prepare}</b>
              {f.exemple.texte}
            </p>
            <p className="nc-ex-e">
              <Picto nom="t-shield" />
              {f.exemple.etat}
            </p>
          </figure>
        </div>
        <CartesImp items={f.benefices} variante="eventail" classe="nc-cartes" />
      </Section>

      <Raccord de="ivoire" vers="safran" forme="arche" />
      <Section id="etapes" etiquette="t-et" fond="safran">
        <div className="nc-et-tete">
          <Titre niveau={2} large id="t-et" texte={{ avant: "Quatre ", accent: "étapes" }} />
          <ul className="nc-coches" aria-hidden="true">
            {f.coches.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        <EtapesImp etapes={f.etapes} variante="piles" />
      </Section>
      <Raccord de="safran" vers="ivoire" forme="biais" />

      <FaqBrique f={f} />
      <SuiteBrique f={f} />
    </CadrePage2027>
  );
}
