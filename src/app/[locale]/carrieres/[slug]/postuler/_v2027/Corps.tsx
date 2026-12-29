/**
 * « Postuler à une offre » v2027, corps SERVEUR. Rendu seulement si `pageNouvelle(CLE_POSTULER, locale)`.
 * Le formulaire est celui de l'ancienne page, construit par `page.tsx` avec les MÊMES props (champs, envoi, contrôles
 * inchangés) et reçu ici en enfant : seule la présentation autour change.
 * Idée visuelle : l'enveloppe ouverte d'où sort la lettre ; le formulaire est la feuille. Page `noindex` (inchangé).
 * CSS : `candidature-formulaire.css` + `carriere-postuler.css`.
 */
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

import { typo } from "../../../../presse/_v2027/Morceaux";
import { CLE_POSTULER, FEUILLE_FORMULAIRE, marqueComplete } from "../../../_v2027/cles";
import { ZoneFormulaire, type Repere } from "../../../_v2027/ZoneFormulaire";

export type VariantePostuler = "standard" | "court" | "intervenant" | "independant";

const REPERES: Record<VariantePostuler, ReadonlyArray<Repere>> = {
  standard: [
    { picto: "contrat", texte: "CV optionnel" },
    { picto: "horloge", texte: "Réponse rapide" },
    { picto: "coche", texte: "Parcours simple" },
    { picto: "cadenas", texte: "Données protégées" },
  ],
  court: [
    { picto: "horloge", texte: "2 minutes" },
    { picto: "contrat", texte: "Sans CV" },
    { picto: "euro", texte: "Vos prix" },
    { picto: "lien", texte: "Vos réalisations" },
  ],
  intervenant: [
    { picto: "horloge", texte: "Quelques minutes" },
    { picto: "boussole", texte: "Parcours en étapes" },
    { picto: "coche", texte: "Parcours simple" },
    { picto: "cadenas", texte: "Données protégées" },
  ],
  independant: [
    { picto: "horloge", texte: "Quelques minutes" },
    { picto: "lieu", texte: "Partout en France" },
    { picto: "cadenas", texte: "Données protégées" },
  ],
};

const H1: Record<VariantePostuler, TexteAccent> = {
  standard: { avant: "Postulez en ", accent: "quelques minutes" },
  court: { avant: "Postulez en ", accent: "quelques minutes" },
  intervenant: { avant: "Postulez en ", accent: "quelques minutes" },
  independant: { avant: "Proposer ma ", accent: "candidature" },
};

/** L'enveloppe ouverte et sa lettre. */
function Enveloppe() {
  return (
    <svg
      viewBox="0 0 320 280"
      width="320"
      height="280"
      role="img"
      aria-label="Illustration : une lettre de candidature sort d’une enveloppe ouverte"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="232" cy="92" r="78" className="cfo-s-safran" />
      <path
        d="M36 150 160 70l124 80v108a14 14 0 0 1-14 14H50a14 14 0 0 1-14-14z"
        className="cfo-s-brique-fonce"
      />
      <g className="cpo-lettre">
        <rect x="70" y="34" width="180" height="190" rx="14" className="cfo-s-blanc" />
        <rect x="92" y="60" width="84" height="12" rx="6" className="cfo-s-brique" />
        <rect x="92" y="88" width="136" height="8" rx="4" className="cfo-s-trait" />
        <rect x="92" y="108" width="118" height="8" rx="4" className="cfo-s-trait" />
        <rect x="92" y="128" width="136" height="8" rx="4" className="cfo-s-trait" />
        <circle cx="216" cy="64" r="15" className="cfo-s-peche" />
      </g>
      <path
        d="M36 150l124 76 124-76v108a14 14 0 0 1-14 14H50a14 14 0 0 1-14-14z"
        className="cfo-s-brique"
      />
      <path d="M40 266l92-62M280 266l-92-62" className="cfo-s-ligne cfo-s-ligne--clair cpo-pli" />
      <path d="M22 54l6 14 14 6-14 6-6 14-6-14-14-6 14-6z" className="cfo-s-brique" />
    </svg>
  );
}

export function CorpsPostuler2027({
  slug,
  titre,
  variante,
  phraseVivier = null,
  children,
}: {
  slug: string;
  titre: string;
  variante: VariantePostuler;
  /** Offre en vivier : phrase visible avant le formulaire. */
  phraseVivier?: string | null;
  /** Le formulaire de l'ancienne page, inchangé. */
  children: ReactNode;
}) {
  const poste = marqueComplete(titre);
  return (
    <CadrePage2027 cle={CLE_POSTULER}>
      <FeuillePage2027 cle={FEUILLE_FORMULAIRE} />
      <FeuillePage2027 cle="carriere-postuler" />
      <ZoneFormulaire
        classe="cpo"
        ariane={
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "Carrières", href: "/carrieres" },
              { nom: poste, href: `/carrieres/${slug}` },
              { nom: "Candidature", href: `/carrieres/${slug}/postuler` },
            ]}
          />
        }
        surtitre={
          variante === "independant" ? "Missions en entreprise" : "Nous avons hâte de vous lire"
        }
        h1={H1[variante]}
        appui={
          <>
            {variante === "independant" ? (
              <p>
                <strong>{poste}</strong> · missions en entreprise, partout en France
              </p>
            ) : (
              <p>
                Vous postulez à <strong>{poste}</strong>.
              </p>
            )}
            {phraseVivier ? <p className="cpo-vivier">{typo(phraseVivier)}</p> : null}
          </>
        }
        visuel={<Enveloppe />}
        reperes={REPERES[variante]}
        titreFeuille="Formulaire de candidature"
      >
        {children}
      </ZoneFormulaire>
    </CadrePage2027>
  );
}
