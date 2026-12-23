/**
 * Éléments PARTAGÉS par le hub « Ce que l'IA fait pour vous » et ses cas (une seule source pour les 4 pages) :
 * prix et règle lus du code, micro-ligne d'appel, mention de production (A12), dates.
 * Aucun montant n'est tapé ici : le prix vient de `pricing.ts`, le seuil de `journee-ia-commun.ts`.
 */
import Link from "next/link";

import { REGLE_REMBOURSEMENT, SEUIL_REMBOURSEMENT_EUR } from "@/content/journee-ia-commun";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatAmount, formatTierPrice } from "@/content/pricing";

import { CHEMIN_HUB, DATE_MAJ_ISO } from "./donnees";

/** Prix de la Journée IA, formaté par `pricing.ts`. */
export const PRIX_HT: string = formatTierPrice(JOURNEE_IA_TIER, "fr");

/**
 * Pour l'AFFICHAGE seulement : `pricing.ts` sépare les milliers par une espace fine insécable (U+202F), que la police
 * Manrope 2027 rend sur 0,08 em (« 1490 € », lu collé, surtout en grand corps). La maquette emploie l'espace insécable
 * (U+00A0). `PRIX_HT`, lu aussi par les réponses de FAQ et le JSON-LD, reste tel quel.
 */
const lisible = (montant: string): string => montant.replace(/\u202f/g, "\u00a0");

/** Prix de la Journée IA tel qu'il s'affiche dans les blocs de prix et le texte courant des pages. */
export const PRIX_HT_AFFICHE: string = lisible(PRIX_HT);

/** « 10 000 € » (mise en forme de `formatAmount`) ; la phrase y ajoute « HT ». */
const SEUIL = lisible(formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true }));

/** La règle courte, mot pour mot (grille 9,5). */
export const REGLE_COURTE = `Au moins ${SEUIL}\u00a0HT de gains identifiés par an. Sinon, la journée est remboursée intégralement.`;

/** La condition de présence, lue à la source. */
export const CONDITION: string = REGLE_REMBOURSEMENT.condition;

/** Micro-ligne sous le bouton principal (A13). */
export const MICRO_APPEL = `${PREMIER_CONTACT[0]?.toUpperCase()}${PREMIER_CONTACT.slice(1).replace(", sans engagement", " et sans engagement")}.`;

/** Dates de la fiche (`dateModified` = date visible). */
export const DATE_PUBLICATION_ISO = "2026-12-17";
export { DATE_MAJ_ISO };
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

/** Racine de l'adresse de la famille. */
export { CHEMIN_HUB };
export const URL_SITE = "https://axion-ia.com";

/**
 * Mention de production (A12) : UNE source de texte pour les 4 pages. `v` choisit les classes de la feuille de la page
 * (`cu` : cas, `hb` : page d'ensemble).
 */
export function MentionProduction({ v }: { v: "cu" | "hb" }) {
  return (
    <footer className={`${v}-src`} aria-label="Sources et statut">
      <div className={v === "cu" ? "cu-in" : "in"}>
        <p>
          Rédigé par l’équipe <span className="cu-nw">Axion-IA.com</span> avec l’aide d’une IA, sous
          la responsabilité de Williams Jullin, fondateur.{" "}
          <Link href="/fr/equipe/williams" prefetch={false}>
            Qui est derrière
          </Link>
        </p>
        <p>
          Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>. Exemple type, sur
          données fictives : pas encore d’essai chez un client.
        </p>
      </div>
    </footer>
  );
}
