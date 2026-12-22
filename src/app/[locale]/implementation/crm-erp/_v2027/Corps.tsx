/**
 * `/implementation/crm-erp` v2027. Idée visuelle propre à la page : LA FICHE QUI SE MET À JOUR SEULE. Héros sombre
 * (mocha) : une fiche client claire dont les champs se cochent un à un, étiquette « Fiche enrichie » collée de biais.
 * Serveur seulement. Feuille : `implementation-crm-erp.css`.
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

const SLUG = "crm-erp";
/** Les trois champs cités par l'exemple fictif de la fiche (« Secteur, taille et dernier échange … »). */
const CHAMPS = ["Secteur", "Taille", "Dernier échange"] as const;

function FicheClient({ f, brique }: { f: FicheBrique; brique: BriqueV2027 }) {
  return (
    <figure className="cr-vis">
      <div className="cr-fiche">
        <figcaption className="cr-tete">
          <span className="cr-avatar" aria-hidden="true">
            <Picto nom="t-people" />
          </span>
          <span className="cr-nom">
            <b>{f.exemple.recu}</b>
            {f.exemple.detail}
          </span>
          <span className="imp-ex">Exemple fictif</span>
        </figcaption>
        <ul className="cr-champs" aria-label={f.exemple.texte}>
          {CHAMPS.map((c) => (
            <li key={c}>
              <span>{c}</span>
              <i aria-hidden="true" />
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <circle cx="12" cy="12" r="11" style={{ fill: "var(--color-pep-vert)" }} />
                <path
                  d="M7 12.5l3.2 3.2L17 9"
                  fill="none"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ stroke: "var(--color-paper)" }}
                />
              </svg>
            </li>
          ))}
        </ul>
        <p className="cr-etat">
          <Picto nom="t-shield" />
          {f.exemple.etat}
        </p>
      </div>
      <span className="cr-etq" aria-hidden="true">
        <Picto nom={brique.vers[0]} />
        {brique.vers[1]}
      </span>
    </figure>
  );
}

export function CorpsCrmErp2027() {
  const { f, brique } = lireBrique(SLUG);
  return (
    <CadrePage2027 cle="mise-en-place-brique">
      <FeuillesImp page={SLUG} />
      <JsonLd graphe={grapheBrique(f)} />
      <div className="cr-nuit">
        <HeroImp
          fil={filBrique(f, brique)}
          titre={f.h1}
          appui={f.appui}
          depuis={depuisHero(SLUG)}
          visuel={<FicheClient f={f} brique={brique} />}
        />
      </div>
      <EnBref texte={f.enBref} />

      <Section id="installe" etiquette="t-inst">
        <div className="cr-tete2">
          <div>
            <Titre niveau={2} large id="t-inst" texte={f.h2Installe} />
            <p className="imp-lead">{f.intro}</p>
          </div>
          <ol className="cr-trajet" aria-label="Le trajet d’un contact">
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
        <CartesImp items={f.benefices} variante="rangs" classe="cr-rangs" />
        <p className="cr-ex">
          <span className="imp-ex">Exemple fictif</span>
          <b>{f.exemple.prepare}</b>
          {f.exemple.texte}
          <i>{f.exemple.etat}</i>
        </p>
      </Section>

      <Raccord de="ivoire" vers="peche" forme="vague" />
      <Section id="etapes" etiquette="t-et" fond="peche">
        <Titre niveau={2} large id="t-et" texte={{ avant: "Quatre ", accent: "étapes" }} />
        <EtapesImp etapes={f.etapes} variante="frise" />
      </Section>
      <Raccord de="peche" vers="ivoire" forme="arche" />

      <FaqBrique f={f} />
      <SuiteBrique f={f} />
    </CadrePage2027>
  );
}
