/**
 * « Supprimer ma candidature » v2027, corps SERVEUR, aucun JavaScript client. CETTE PAGE N'EFFACE RIEN : elle affiche.
 * La lecture du jeton, les quatre états (à confirmer, fait, lien inutilisable, dossier du personnel) et le formulaire
 * qui POSTe vers l'action serveur sont ceux de `page.tsx`, inchangés ; le formulaire est reçu tel quel (`formulaire`).
 * Un lien inutilisable garde un seul message neutre : la page ne dit jamais si un dossier existe.
 * Idée visuelle : la chemise du dossier. Pleine avant, vide et cochée après. Page `noindex, nofollow` (inchangé).
 * CSS : `public/refonte/pages/candidature-supprimer.css`.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

import { CLE_SUPPRIMER, FEUILLE_FORMULAIRE, marqueComplete } from "../../../carrieres/_v2027/cles";

const CONTACT = "contact@axion-ia.com";

export type EtatDossier = "plein" | "vide" | "ferme" | "inconnu";

function Contact() {
  return <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;
}

/** La chemise cartonnée : feuilles dedans (plein), vide et cochée (vide), fermée d'un cadenas (ferme), en pointillé (inconnu). */
function Chemise({ etat }: { etat: EtatDossier }) {
  const LIBELLES: Record<EtatDossier, string> = {
    plein: "un dossier de candidature encore complet",
    vide: "un dossier de candidature vide, marqué d’une coche",
    ferme: "un dossier fermé par un cadenas",
    inconnu: "le contour en pointillé d’un dossier",
  };
  return (
    <svg
      className={`csu-chemise csu-chemise--${etat}`}
      viewBox="0 0 340 300"
      width="340"
      height="300"
      role="img"
      aria-label={`Illustration : ${LIBELLES[etat]}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="238" cy="112" r="88" className={etat === "vide" ? "cfo-s-lime" : "cfo-s-peche"} />
      {etat === "inconnu" ? (
        <path
          d="M40 96a18 18 0 0 1 18-18h70l22 26h132a18 18 0 0 1 18 18v130a18 18 0 0 1-18 18H58a18 18 0 0 1-18-18z"
          className="cfo-s-pointille"
        />
      ) : (
        <>
          <path
            d="M40 96a18 18 0 0 1 18-18h70l22 26h132a18 18 0 0 1 18 18v130a18 18 0 0 1-18 18H58a18 18 0 0 1-18-18z"
            className="cfo-s-brique-fonce"
          />
          {etat === "plein" ? (
            <g className="csu-feuilles">
              <rect
                x="74"
                y="60"
                width="170"
                height="150"
                rx="10"
                className="cfo-s-sable"
                transform="rotate(-5 160 135)"
              />
              <rect
                x="88"
                y="54"
                width="170"
                height="150"
                rx="10"
                className="cfo-s-blanc"
                transform="rotate(4 172 130)"
              />
              <rect
                x="112"
                y="84"
                width="84"
                height="10"
                rx="5"
                className="cfo-s-brique"
                transform="rotate(4 172 130)"
              />
              <rect
                x="112"
                y="108"
                width="120"
                height="8"
                rx="4"
                className="cfo-s-trait"
                transform="rotate(4 172 130)"
              />
              <rect
                x="112"
                y="128"
                width="100"
                height="8"
                rx="4"
                className="cfo-s-trait"
                transform="rotate(4 172 130)"
              />
            </g>
          ) : null}
          <path
            d="M30 150a16 16 0 0 1 16-16h248a16 16 0 0 1 16 16l-10 106a16 16 0 0 1-16 14H56a16 16 0 0 1-16-14z"
            className="cfo-s-brique"
          />
          {etat === "vide" ? (
            <>
              <circle cx="170" cy="202" r="40" className="cfo-s-ivoire" />
              <path d="M152 203l13 13 24-28" className="cfo-s-ligne cfo-s-ligne--brique" />
            </>
          ) : null}
          {etat === "ferme" ? (
            <>
              <path
                d="M152 196v-14a18 18 0 0 1 36 0v14"
                className="cfo-s-ligne cfo-s-ligne--clair"
              />
              <rect x="142" y="194" width="56" height="44" rx="10" className="cfo-s-ivoire" />
              <circle cx="170" cy="216" r="6" className="cfo-s-brique-fonce" />
            </>
          ) : null}
        </>
      )}
    </svg>
  );
}

export function CorpsSupprimerCandidature2027({
  etat,
  titre,
  appui,
  poste,
  message,
  detail,
  alerte,
  formulaire,
  retour = false,
  children,
}: {
  etat: EtatDossier;
  titre: TexteAccent;
  appui: string;
  /** Poste concerné, seulement quand le lien est valide et la suppression à confirmer. */
  poste?: string;
  /** Encadré de résultat (états « fait », « lien inutilisable », « dossier du personnel »). */
  message?: string;
  detail?: string;
  /** Trop de demandes : message d'alerte (le contenu est construit par `page.tsx`). */
  alerte?: ReactNode;
  /** Le formulaire de confirmation, inchangé (jeton caché, action serveur). */
  formulaire?: ReactNode;
  retour?: boolean;
  children?: ReactNode;
}) {
  return (
    <CadrePage2027 cle={CLE_SUPPRIMER}>
      <FeuillePage2027 cle={FEUILLE_FORMULAIRE} />
      <FeuillePage2027 cle="candidature-supprimer" />
      <section className={`cfo-zone csu csu--${etat}`} aria-labelledby="csu-h1">
        <div className="p27-in">
          <div className="csu-g">
            <div className="csu-t">
              <p className="cfo-kick">Vos données · Candidature</p>
              <Titre niveau={1} id="csu-h1" texte={titre} />
              <p className="csu-appui">{appui}</p>
              <figure className="csu-fig">
                <Chemise etat={etat} />
                {poste ? (
                  <figcaption className="csu-poste">
                    <span>Poste concerné</span>
                    <b>{marqueComplete(poste)}</b>
                  </figcaption>
                ) : null}
              </figure>
            </div>
            <div className="csu-c">
              {message ? (
                <div role="status" className="csu-resultat">
                  <p>
                    <b>{message}</b>
                  </p>
                  {detail ? <p>{detail}</p> : null}
                </div>
              ) : null}
              {poste ? (
                <p className="csu-poste--mobile">
                  <span>Poste concerné</span>
                  <b>{marqueComplete(poste)}</b>
                </p>
              ) : null}
              {poste ? (
                <p className="csu-definitif">
                  La suppression est <strong>définitive</strong> : votre CV, vos documents et
                  l’historique de nos échanges seront effacés, et nous ne pourrons plus revenir vers
                  vous au sujet de cette candidature.
                </p>
              ) : null}
              {alerte ? (
                <div role="alert" className="csu-alerte">
                  {alerte}
                </div>
              ) : null}
              {formulaire}
              {children ? <div className="csu-suite">{children}</div> : null}
              {poste ? (
                <p className="csu-ecrire">
                  Vous préférez nous écrire ? <Contact />
                </p>
              ) : null}
              {retour ? (
                <Link className="p27-btn" href="/fr" prefetch={false}>
                  Retour à l’accueil
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </CadrePage2027>
  );
}
