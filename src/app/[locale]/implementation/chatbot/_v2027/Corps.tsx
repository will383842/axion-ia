/**
 * `/implementation/chatbot` v2027. Idée visuelle propre à la page : LA CONVERSATION. Le héros est une fenêtre de
 * discussion (la question du client, la réponse tirée des documents, la source citée) ; les bénéfices sont des bulles
 * qui se répondent, à gauche puis à droite. Serveur seulement. Feuille : `implementation-chatbot.css`.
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

const SLUG = "chatbot";

/** Fenêtre de discussion : l'exemple fictif de la fiche, mis en scène. */
function Discussion({ f }: { f: FicheBrique }) {
  return (
    <figure className="cb-chat">
      <span className="cb-rond" aria-hidden="true" />
      <div className="cb-fen">
        <figcaption className="cb-barre">
          <span className="cb-pastilles" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="imp-ex">Exemple fictif</span>
        </figcaption>
        <p className="cb-q">
          <b>{f.exemple.recu}</b>
          {f.exemple.detail}
        </p>
        <p className="cb-pts" aria-hidden="true">
          <i />
          <i />
          <i />
        </p>
        <p className="cb-r">
          <b>{f.exemple.prepare}</b>
          {f.exemple.texte}
        </p>
        <p className="cb-src">
          <Picto nom="t-shield" />
          {f.exemple.etat}
        </p>
      </div>
      <span className="cb-etq" aria-hidden="true">
        <Picto nom="t-spark" />
        {f.scene[2]?.[1]}
      </span>
    </figure>
  );
}

export function CorpsChatbot2027() {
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
        visuel={<Discussion f={f} />}
        secondaire={{ href: "#etapes", libelle: "Voir les quatre étapes" }}
      />
      <EnBref texte={f.enBref} />

      <Section id="installe" etiquette="t-inst">
        <div className="cb-tete">
          <div>
            <Titre niveau={2} large id="t-inst" texte={f.h2Installe} />
            <p className="imp-lead">{f.intro}</p>
          </div>
          <ol className="cb-fil" aria-label="Le trajet d’une question">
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
        <CartesImp items={f.benefices} variante="rangs" classe="cb-bulles" />
      </Section>

      <Raccord de="ivoire" vers="mocha" forme="vague" />
      <Section id="etapes" etiquette="t-et" fond="mocha">
        <Titre niveau={2} large id="t-et" texte={{ avant: "Quatre ", accent: "étapes" }} />
        <EtapesImp etapes={f.etapes} variante="frise" />
      </Section>
      <Raccord de="mocha" vers="ivoire" forme="arche" />

      <FaqBrique f={f} />
      <SuiteBrique f={f} />
    </CadrePage2027>
  );
}
