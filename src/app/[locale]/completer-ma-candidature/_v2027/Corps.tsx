/**
 * « Compléter ma candidature » (vos tarifs) v2027, corps SERVEUR. Page atteinte par le lien personnel d'un e-mail, donc
 * pensée d'abord pour le téléphone : un titre, une ligne, les champs. Le jeton est lu par `page.tsx` (inchangé) ; les
 * formulaires (`CompleterCandidatureForm`, `DeposerVideos`) sont reçus en enfants, inchangés. Page `noindex`.
 * Idée visuelle : l'étiquette de prix à ficelle, encore vierge. CSS : `candidature-formulaire.css` + `completer-candidature.css`.
 */
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import { CLE_COMPLETER, FEUILLE_FORMULAIRE, marqueComplete } from "../../carrieres/_v2027/cles";
import { Picto } from "../../carrieres/_v2027/pictos";
import { ZoneFormulaire } from "../../carrieres/_v2027/ZoneFormulaire";

const CONTACT = "contact@axion-ia.com";

/** L'étiquette de prix, sa ficelle et son œillet. */
function EtiquettePrix() {
  return (
    <svg
      viewBox="0 0 300 280"
      width="300"
      height="280"
      role="img"
      aria-label="Illustration : une étiquette de prix encore vierge"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="196" cy="170" r="92" className="cfo-s-peche" />
      <path d="M150 6c-40 30-58 62-46 96" className="cfo-s-ligne cfo-s-ligne--brique cco-ficelle" />
      <g className="cco-etiquette">
        <path
          d="M104 78l56 18a16 16 0 0 1 11 15v130a16 16 0 0 1-16 16H53a16 16 0 0 1-16-16V111a16 16 0 0 1 11-15z"
          className="cfo-s-brique"
        />
        <path
          d="M114 70l56 18a16 16 0 0 1 11 15v130a16 16 0 0 1-16 16H63a16 16 0 0 1-16-16V103a16 16 0 0 1 11-15z"
          className="cfo-s-safran"
        />
        <circle cx="114" cy="104" r="11" className="cfo-s-ivoire" />
        <text
          x="114"
          y="196"
          textAnchor="middle"
          fontSize="78"
          className="cfo-s-mot cfo-s-mot--encre"
        >
          €
        </text>
        <rect x="76" y="216" width="76" height="9" rx="4.5" className="cfo-s-mocha" />
      </g>
    </svg>
  );
}

export function CorpsCompleterCandidature2027({
  prenom,
  poste,
  children,
}: {
  prenom: string | null | undefined;
  poste: string;
  children: ReactNode;
}) {
  return (
    <CadrePage2027 cle={CLE_COMPLETER}>
      <FeuillePage2027 cle={FEUILLE_FORMULAIRE} />
      <FeuillePage2027 cle="completer-candidature" />
      <ZoneFormulaire
        classe="cco"
        h1={{ avant: "Vos ", accent: "tarifs" }}
        appui={
          <>
            <p className="cco-qui">
              {prenom ? `${prenom} · ` : ""}
              {marqueComplete(poste)}
            </p>
            <p className="cco-note">
              <Picto nom="euro" />
              Nous comparons toutes les propositions : indiquez directement votre meilleur prix.
            </p>
          </>
        }
        visuel={<EtiquettePrix />}
        titreFeuille="Vos réponses"
      >
        {children}
      </ZoneFormulaire>
    </CadrePage2027>
  );
}

/** Lien expiré ou invalide : un seul écran, sobre, avec l'adresse pour écrire. Ne dit jamais si un dossier existe. */
export function CorpsLienInvalide2027({ expire }: { expire: boolean }) {
  return (
    <CadrePage2027 cle={CLE_COMPLETER}>
      <FeuillePage2027 cle={FEUILLE_FORMULAIRE} />
      <FeuillePage2027 cle="completer-candidature" />
      <section className="cfo-zone cco cco-invalide">
        <div className="p27-in">
          <div className="cco-carte" role="alert">
            <span className="cco-rompu" aria-hidden="true">
              <Picto nom="lien" />
            </span>
            <h1 className="p27-h p27-h--2">
              {expire ? "Ce lien a expiré." : "Ce lien n’est pas valide."}
            </h1>
            <p>
              Répondez directement à notre e-mail, ou écrivez à{" "}
              <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
            </p>
          </div>
        </div>
      </section>
    </CadrePage2027>
  );
}
