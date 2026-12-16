/**
 * Les cinq e-mails du changement d'adresse e-mail, montrés dans les « modèles d'e-mails » de la console
 * (lot 4 du plan 2026-12-12) : LISIBLES, jamais MODIFIABLES.
 *
 * Pourquoi non modifiables : ces e-mails portent des liens signés qui valent preuve (« Je confirme cette
 * adresse », « Ce n'est pas moi »). Un modèle réécrit pourrait les perdre, ou y mettre une adresse. Ils restent
 * donc hors de `GABARITS_MODELES` (voir `modeles-emails.ts`, périmètre fermé) : cette liste-ci ne sert qu'à
 * l'AFFICHAGE, sur la charge d'EXEMPLE (aucune donnée réelle, liens inertes).
 *
 * ⚠️ Ce module importe `server-only` (via `./apercu-masque`) : jamais atteint par le worker.
 */

import "server-only";

import type { ApercuLecteur } from "@/lib/email/apercu-lecteur";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { libelleTemplateEmail } from "@/server/email/outbox-policy";

import { apercuMasque } from "./apercu-masque";

/** Les cinq gabarits, dans l'ordre du parcours de l'apporteur. */
export const GABARITS_CHANGEMENT_ADRESSE = [
  "apporteur-email-a-confirmer",
  "apporteur-email-alerte-ancienne",
  "apporteur-email-deja-utilisee",
  "apporteur-email-change",
  "apporteur-email-demande-bloquee",
] as const;
export type GabaritChangementAdresse = (typeof GABARITS_CHANGEMENT_ADRESSE)[number];

export interface ApercuChangementAdresse {
  readonly gabarit: GabaritChangementAdresse;
  readonly libelle: string;
  /** « Adresse quittée » / « Nouvelle adresse » pour `apporteur-email-change` (deux versions), sinon `null`. */
  readonly variante: string | null;
  readonly sujet: string | null;
  readonly apercu: ApercuLecteur | null;
}

/** Les rendus à montrer : un par gabarit, deux pour `apporteur-email-change`. */
const RENDUS: ReadonlyArray<{
  gabarit: GabaritChangementAdresse;
  variante: string | null;
  pourAdresse?: "ancienne" | "nouvelle";
}> = [
  { gabarit: "apporteur-email-a-confirmer", variante: null },
  { gabarit: "apporteur-email-alerte-ancienne", variante: null },
  { gabarit: "apporteur-email-deja-utilisee", variante: null },
  {
    gabarit: "apporteur-email-change",
    variante: "Envoyé à l'adresse quittée",
    pourAdresse: "ancienne",
  },
  {
    gabarit: "apporteur-email-change",
    variante: "Envoyé à la nouvelle adresse",
    pourAdresse: "nouvelle",
  },
  { gabarit: "apporteur-email-demande-bloquee", variante: null },
];

/** Rend chaque e-mail sur la charge d'exemple. Un rendu qui échoue n'empêche pas les autres. */
export async function lireApercusChangementAdresse(): Promise<ApercuChangementAdresse[]> {
  return Promise.all(
    RENDUS.map(async (r) => {
      const libelle = libelleTemplateEmail(r.gabarit);
      try {
        const rendu = await apercuMasque(
          r.gabarit,
          "fr",
          { ...PAYLOAD_EXEMPLE, ...(r.pourAdresse ? { pourAdresse: r.pourAdresse } : {}) },
          "camille@exemple.invalid",
        );
        return {
          gabarit: r.gabarit,
          libelle,
          variante: r.variante,
          sujet: rendu.sujet,
          apercu: rendu.apercu,
        };
      } catch {
        return { gabarit: r.gabarit, libelle, variante: r.variante, sujet: null, apercu: null };
      }
    }),
  );
}
