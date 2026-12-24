/**
 * Le texte F47 (fin de collaboration) tel qu'il part. À part des règles de
 * `fin-collaboration.ts`, qui sont lues par un écran de la console : ce module importe tous
 * les textes formateurs, qui n'ont rien à faire dans le JavaScript du navigateur.
 */

import { TEXTES_FORMATEUR } from "@/lib/email/templates/formateur-independant-textes";
import { avecPreavis, type MotifFin } from "./fin-collaboration";

const DATE_FR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

/**
 * Le texte F47 tel qu'il part : la variante (avec ou sans préavis) du texte soumis à la
 * validation, date et motif remplis. `null` : aucun e-mail (décès).
 */
export function texteFinCollaboration(
  motif: MotifFin,
  dateEffet: Date,
  preavis: 30 | 60 | 90,
): string | null {
  if (motif === "deces") return null;
  const raison: Record<Exclude<MotifFin, "deces">, string> = {
    initiative_formateur: "à votre demande",
    initiative_axion: `à notre demande, avec un préavis de ${preavis} jours`,
    siret_cesse: "entreprise ou numéro de déclaration devenus caducs",
    nda_caduc: "entreprise ou numéro de déclaration devenus caducs",
    manquement: "manquement grave",
  };
  const [avec, sans] = TEXTES_FORMATEUR["formateur-fin-collaboration"].variantes;
  return (avecPreavis(motif) ? avec : sans).paragraphes
    .join("\n\n")
    .replace("[date]", DATE_FR.format(dateEffet))
    .replace(/\[motif[^\]]*\]/, raison[motif]);
}
