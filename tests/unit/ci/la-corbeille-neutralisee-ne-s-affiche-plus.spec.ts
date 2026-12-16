/**
 * Plan 39-3 — une ligne de `email_outbox` neutralisée (`efface_le` posé) ne se réaffiche plus.
 * Règle : ce qui AFFICHE (ou envoie) filtre `effaceLe: null` ; ce qui compte ou dédoublonne
 * (health, outbox-service, relances, campagnes) reste tel quel — la dédup doit voir la ligne.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const LECTEURS_QUI_AFFICHENT = [
  "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/emails/page.tsx",
  "src/features/dossier-client/fiche/lire-en-tete.ts",
  "src/features/dossier-client/fiche/noms-destinataires.ts",
  "src/components/admin/dossier-client/fiche/QuestionnaireEnBref.tsx",
  "src/server/crm-sync/lire-dossier.ts",
  "src/server/newsletter/console.ts",
  "src/app/api/gdpr-export/route.ts",
];

describe("la corbeille neutralisée ne s'affiche plus", () => {
  it.each(LECTEURS_QUI_AFFICHENT)(
    "%s filtre effaceLe: null sur chaque lecture emailOutbox",
    (f) => {
      const src = readFileSync(join(process.cwd(), f), "utf8");
      const morceaux = src.split(/prisma\.emailOutbox\.(?:findMany|findFirst|count)\(/).slice(1);
      expect(morceaux.length, f).toBeGreaterThan(0);
      for (const m of morceaux) {
        expect(m.slice(0, 400), f).toMatch(/effaceLe:\s*null/);
      }
    },
  );
});
