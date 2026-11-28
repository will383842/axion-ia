/**
 * Avenant 2.8 (#2512, lot S3) — le texte FIGÉ de l'avenant et ses empreintes.
 *
 * Le texte est identique pour tous les apporteurs éligibles (aucune donnée personnelle) :
 * il décrit le remplacement de la version signée par la version 2.8, sans rien dire de la
 * règle du rendez-vous ni de la bascule des présentations (S5 s'en charge, en silence —
 * verrouillé par `apporteur-avenant.spec.tsx`, lot S4).
 *
 * `texteContratSha256` est l'empreinte du texte 2.8 canonique (`CONTRAT_V2_MARKDOWN`) :
 * elle identifie LA version du contrat que l'avenant met en place, pas le contrat rempli
 * d'un apporteur donné.
 *
 * Module léger : `node:crypto` + `contrat-v2.ts`, ni Prisma, ni `server-only`.
 */

import { createHash } from "node:crypto";

import { CONTRAT_V2_MARKDOWN } from "../contrat-v2";

/** Version que l'avenant met en place. */
export const VERSION_AVENANT_CIBLE = "2.8";

export const TEXTE_AVENANT_2_8 = `Avenant n° 2.8 au contrat d'apporteur d'affaires

Entre :

AXION IA, société par actions simplifiée, ci-après « la Société »,

et

l'Apporteur, déjà lié à la Société par un contrat d'apporteur d'affaires dans sa version 2.6, ci-après « l'Apporteur »,

il a été convenu ce qui suit.

Article 1 — Remplacement de la version du contrat.

Le contrat d'apporteur d'affaires conclu entre les parties dans sa version 2.6 est remplacé, dans son intégralité, par la version 2.8 dont le texte est joint au présent avenant. La version 2.8 et ses annexes se substituent à la version 2.6 et à ses annexes.

Article 2 — Prise d'effet.

La version 2.8 s'applique à compter de la date à laquelle la Société notifie à l'Apporteur avoir enregistré son acceptation, conformément à l'article 13.5 de cette version. Les déclarations enregistrées avant cette date, ainsi que les commandes et les commissions qui s'y rattachent, restent régies jusqu'à leur extinction par la version 2.6.

Article 3 — Absence d'acceptation.

Le refus ou l'absence de signature du présent avenant n'est pas un manquement et n'emporte aucune conséquence : l'Apporteur conserve l'intégralité de ses droits sous la version 2.6.

Article 4 — Maintien des autres stipulations.

Les autres stipulations du contrat demeurent inchangées, sous réserve de ce qui précède.
`;

/** Empreinte SHA-256 hexadécimale d'un texte, en UTF-8. */
export function sha256Texte(texte: string): string {
  return createHash("sha256").update(texte, "utf8").digest("hex");
}

export const TEXTE_AVENANT_SHA256 = sha256Texte(TEXTE_AVENANT_2_8);
export const TEXTE_CONTRAT_SHA256 = sha256Texte(CONTRAT_V2_MARKDOWN);
