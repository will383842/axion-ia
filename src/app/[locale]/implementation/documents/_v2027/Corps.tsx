/**
 * `/implementation/documents` v2027. Idée visuelle propre à la page : LA FEUILLE QUI SE REMPLIT. Le héros est une
 * feuille de papier inclinée (l'exemple fictif : la demande, le document préparé) frappée d'un tampon rond
 * « Vous relisez », une seconde feuille glissée derrière ; les étapes sont des feuillets empilés de biais.
 * Serveur seulement. Feuille : `implementation-documents.css`.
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

const SLUG = "documents";

/** La feuille : en-tête, demande reçue, corps préparé, lignes dessinées, tampon. */
function Feuille({ f }: { f: FicheBrique }) {
  return (
    <figure className="dc-vis">
      <span className="dc-dos" aria-hidden="true" />
      <div className="dc-feuille">
        <figcaption className="dc-tete">
          <span className="dc-logo" aria-hidden="true" />
          <span className="imp-ex">Exemple fictif</span>
        </figcaption>
        <p className="dc-recu">
          <b>{f.exemple.recu}</b>
          {f.exemple.detail}
        </p>
        <p className="dc-prep">
          <b>{f.exemple.prepare}</b>
          <span>{f.exemple.texte}</span>
        </p>
        <span className="dc-lignes" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <p className="dc-etat">
          <Picto nom="t-shield" />
          {f.exemple.etat}
        </p>
        <span className="dc-tampon" aria-hidden="true">
          <Picto nom="t-pen" />
          {f.scene[2]?.[1]}
        </span>
      </div>
    </figure>
  );
}

export function CorpsDocuments2027() {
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
        visuel={<Feuille f={f} />}
      />
      <EnBref texte={f.enBref} />

      <Section id="installe" etiquette="t-inst">
        <div className="dc-tete2">
          <Titre niveau={2} large id="t-inst" texte={f.h2Installe} />
          <ul className="dc-onglets" aria-hidden="true">
            {f.coches.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        <p className="imp-lead">{f.intro}</p>
        <CartesImp items={f.benefices} variante="numeros" />
      </Section>

      <Raccord de="ivoire" vers="peche" forme="arche" />
      <Section id="etapes" etiquette="t-et" fond="peche">
        <Titre niveau={2} large id="t-et" texte={{ avant: "Quatre ", accent: "étapes" }} />
        <EtapesImp etapes={f.etapes} variante="piles" />
      </Section>
      <Raccord de="peche" vers="ivoire" forme="biais" />

      <FaqBrique f={f} />
      <SuiteBrique f={f} />
    </CadrePage2027>
  );
}
