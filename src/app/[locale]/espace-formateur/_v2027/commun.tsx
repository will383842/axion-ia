/**
 * Pièces communes des vues v2027 de l'espace formateur : conteneur `.fv` (avec la feuille de la famille et celle de la
 * page), feuillet de date, pastille d'état. SERVEUR, aucun JavaScript client. Présentation seulement : aucune lecture,
 * aucune action. Les dates sont dites à l'heure de Paris.
 */
import type { ReactNode } from "react";

import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

const JOUR = new Intl.DateTimeFormat("fr-FR", { day: "numeric", timeZone: "Europe/Paris" });
const MOIS = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "Europe/Paris" });
const ANNEE = new Intl.DateTimeFormat("fr-FR", { year: "numeric", timeZone: "Europe/Paris" });
const LISIBLE = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

/**
 * Conteneur d'une vue : `feuille` = nom du fichier `public/refonte/pages/<feuille>.css` propre à la page. La feuille du
 * lot B reste liée : elle habille les composants partagés de l'espace (signature, émargement, échéances), inchangés.
 */
export function Vue({
  feuille,
  classe,
  children,
}: {
  feuille: string;
  classe: string;
  children: ReactNode;
}) {
  return (
    <>
      <FeuillePage2027 cle="espace-formateur-b" />
      <FeuillePage2027 cle="formateur-commun" />
      <FeuillePage2027 cle={feuille} />
      <div className={`fv ${classe}`}>{children}</div>
    </>
  );
}

/** Feuillet de calendrier : le mois en bandeau, le jour en grand. Décor doublé d'un texte lu (`<time>`). */
export function Feuillet({ date, classe = "" }: { date: Date; classe?: string }) {
  return (
    <time className={`fv-feuillet ${classe}`.trim()} dateTime={date.toISOString().slice(0, 10)}>
      <span className="fv-sr">{LISIBLE.format(date)}</span>
      <span className="fv-feuillet-m" aria-hidden="true">
        {MOIS.format(date).replace(".", "")}
      </span>
      <span className="fv-feuillet-j" aria-hidden="true">
        {JOUR.format(date)}
      </span>
      <span className="fv-feuillet-a" aria-hidden="true">
        {ANNEE.format(date)}
      </span>
    </time>
  );
}

export type TonPastille = "attente" | "cours" | "fait" | "arret";

/** Pastille d'état : l'état est toujours écrit, la couleur ne fait que l'appuyer (WCAG 1.4.1). */
export function Pastille({ ton, children }: { ton: TonPastille; children: ReactNode }) {
  return <span className={`fv-pastille fv-pastille--${ton}`}>{children}</span>;
}
