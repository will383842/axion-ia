/**
 * Corps de la maintenance v2027 : SERVEUR, sans JavaScript client (le bouton « Réessayer » est un lien vers l'accueil
 * (le site y répond dès la fin de l'intervention ; la maquette utilisait `location.reload()`)). Aucune durée promise. Statut inchangé (page statique, comme l'ancienne ;
 * le 503 avec `Retry-After` reste à poser à la bascule).
 */
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  APPUI_MAINTENANCE,
  CLE_ERREUR,
  H1_MAINTENANCE,
  PUCE_MAINTENANCE,
  REESSAYER,
  URGENCE,
} from "./contenu-2027";

export function CorpsMaintenance2027() {
  return (
    <CadrePage2027 cle={CLE_ERREUR}>
      <FeuillePage2027 cle={CLE_ERREUR} />
      <main className="err-plein">
        <div className="err-hero">
          <p className="err-puce">{PUCE_MAINTENANCE}</p>
          <Titre niveau={1} texte={H1_MAINTENANCE} />
          <p className="err-appui">{APPUI_MAINTENANCE}</p>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- document autonome : lien natif, sans JavaScript client */}
          <a className="p27-btn" href="/fr">
            {REESSAYER}
          </a>
          <p className="err-urgence">
            {URGENCE.texte} <a href={`mailto:${URGENCE.mail}`}>{URGENCE.mail}</a>
          </p>
        </div>
      </main>
    </CadrePage2027>
  );
}
