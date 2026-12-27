/**
 * « Candidature spontanée » v2027, corps SERVEUR. Rendu seulement si `pageNouvelle(CLE_SPONTANEE, locale)`.
 * Le formulaire est celui de l'ancienne page (`JobApplicationForm` sans offre), reçu en enfant, inchangé.
 * Idée visuelle : l'annonce à trou. Une petite annonce dont l'intitulé est laissé en blanc, à écrire par le candidat.
 * Page `noindex` (inchangé). CSS : `candidature-formulaire.css` + `candidature-spontanee.css`.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { SITE_URL, buildWebPageJsonLd } from "@/lib/seo";

import { CLE_SPONTANEE, FEUILLE_FORMULAIRE } from "../../_v2027/cles";
import { ZoneFormulaire } from "../../_v2027/ZoneFormulaire";

const CHEMIN = "/carrieres/candidature-spontanee";
/** Dernière modification du texte de la page. */
const DATE_MAJ_ISO = "2026-12-25";
const APPUI =
  "Dites-nous ce que vous cherchez. Nous gardons votre dossier et revenons vers vous dès qu’un poste s’ouvre.";

/** L'annonce dont le poste reste à écrire, et son crayon. */
function AnnonceATrou() {
  return (
    <svg
      viewBox="0 0 320 280"
      width="320"
      height="280"
      role="img"
      aria-label="Illustration : une annonce dont l’intitulé du poste est laissé en blanc, avec un crayon"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="54" y="40" width="226" height="214" rx="26" className="cfo-s-brique" />
      <rect x="34" y="22" width="226" height="214" rx="26" className="cfo-s-blanc" />
      <rect x="58" y="46" width="96" height="30" rx="15" className="cfo-s-safran" />
      <text x="106" y="67" textAnchor="middle" fontSize="17" className="cfo-s-mot cfo-s-mot--encre">
        Poste
      </text>
      <rect x="58" y="94" width="178" height="52" rx="14" className="cfo-s-ivoire" />
      <rect x="58" y="94" width="178" height="52" rx="14" className="cfo-s-pointille" />
      <text x="147" y="128" textAnchor="middle" fontSize="22" className="cfo-s-mot">
        le vôtre
      </text>
      <rect x="58" y="166" width="150" height="9" rx="4.5" className="cfo-s-trait" />
      <rect x="58" y="186" width="118" height="9" rx="4.5" className="cfo-s-trait" />
      <rect x="58" y="206" width="134" height="9" rx="4.5" className="cfo-s-trait" />
      <g className="csp-crayon">
        <path d="M226 168l62-62 22 22-62 62z" className="cfo-s-safran" />
        <path
          d="M288 106l10-10a8 8 0 0 1 11 0l11 11a8 8 0 0 1 0 11l-10 10z"
          className="cfo-s-peche"
        />
        <path d="M226 168l-8 30 30-8z" className="cfo-s-mocha" />
      </g>
    </svg>
  );
}

export function CorpsCandidatureSpontanee2027({ children }: { children: ReactNode }) {
  return (
    <CadrePage2027 cle={CLE_SPONTANEE}>
      <FeuillePage2027 cle={FEUILLE_FORMULAIRE} />
      <FeuillePage2027 cle="candidature-spontanee" />
      <JsonLd
        graphe={[
          buildWebPageJsonLd({
            locale: "fr",
            path: CHEMIN,
            name: "Candidature spontanée",
            description: APPUI,
            inLanguage: "fr-FR",
            dateModified: DATE_MAJ_ISO,
            breadcrumb: { "@id": `${SITE_URL}/fr${CHEMIN}#breadcrumb` },
            speakable: { selectors: ["#cfo-h1"] },
          }),
        ]}
      />
      <ZoneFormulaire
        classe="csp"
        ariane={
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "Carrières", href: "/carrieres" },
              { nom: "Candidature spontanée", href: CHEMIN },
            ]}
          />
        }
        surtitre="Nous lisons tout"
        h1={{ avant: "Aucune offre ne ", accent: "correspond", apres: " ?" }}
        appui={
          <>
            <p>{APPUI}</p>
            <p>
              <Link
                href="/fr/carrieres"
                prefetch={false}
                className="inline-flex min-h-11 items-center"
              >
                Voir les offres ouvertes
              </Link>
            </p>
          </>
        }
        visuel={<AnnonceATrou />}
        reperes={[
          { picto: "contrat", texte: "CV optionnel" },
          { picto: "cible", texte: "Poste libre" },
          { picto: "coche", texte: "Parcours simple" },
          { picto: "cadenas", texte: "Données protégées" },
        ]}
        titreFeuille="Formulaire de candidature spontanée"
      >
        {children}
      </ZoneFormulaire>
    </CadrePage2027>
  );
}
