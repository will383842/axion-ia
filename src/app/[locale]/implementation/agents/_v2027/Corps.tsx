/**
 * `/implementation/agents` v2027. Idée visuelle propre à la page : LE BON À VALIDER. Le héros est une fiche d'action
 * préparée par l'assistant (l'exemple fictif de la fiche), posée sur son journal, avec un gros interrupteur
 * « Vous validez » ; les étapes montent en escalier, comme l'autonomie. Serveur seulement.
 * Feuille : `implementation-agents.css`.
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

const SLUG = "agents";

/** Le bon à valider : demande reçue, action préparée, interrupteur ; le journal dépasse derrière. */
function Bon({ f }: { f: FicheBrique }) {
  return (
    <figure className="ag-vis">
      <div className="ag-journal" aria-hidden="true">
        {f.coches.map((c) => (
          <span key={c}>
            <i />
            {c}
            <u />
          </span>
        ))}
      </div>
      <div className="ag-bon">
        <figcaption className="imp-ex">Exemple fictif</figcaption>
        <p className="ag-recu">
          <b>{f.exemple.recu}</b>
          {f.exemple.detail}
        </p>
        <p className="ag-prep">
          <b>{f.exemple.prepare}</b>
          <span>{f.exemple.texte}</span>
        </p>
        <p className="ag-val">
          <span className="ag-inter" aria-hidden="true">
            <i />
          </span>
          <strong>{f.scene[2]?.[1]}</strong>
        </p>
        <p className="ag-etat">
          <Picto nom="t-shield" />
          {f.exemple.etat}
        </p>
      </div>
    </figure>
  );
}

export function CorpsAgents2027() {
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
        visuel={<Bon f={f} />}
        sens="visuel-gauche"
      />
      <EnBref texte={f.enBref} />

      <Section id="installe" etiquette="t-inst">
        <Titre niveau={2} large id="t-inst" texte={f.h2Installe} />
        <p className="imp-lead">{f.intro}</p>
        <ol className="ag-tampons" aria-label="Le trajet d’une tâche">
          {f.scene.map(([icone, texte]) => (
            <li key={texte}>
              <span aria-hidden="true">
                <Picto nom={icone} />
              </span>
              {texte}
            </li>
          ))}
        </ol>
        <CartesImp items={f.benefices} variante="eventail" />
      </Section>

      <Raccord de="ivoire" vers="mocha" forme="biais" />
      <Section id="etapes" etiquette="t-et" fond="mocha">
        <Titre niveau={2} large id="t-et" texte={{ avant: "Quatre ", accent: "étapes" }} />
        <EtapesImp etapes={f.etapes} variante="escalier" />
      </Section>
      <Raccord de="mocha" vers="ivoire" forme="vague" />

      <FaqBrique f={f} />
      <SuiteBrique f={f} />
    </CadrePage2027>
  );
}
