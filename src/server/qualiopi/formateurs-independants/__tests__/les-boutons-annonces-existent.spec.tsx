/**
 * @vitest-environment node
 */
// Avec l'adresse posée par l'émetteur, chaque variante de ces textes rend un bouton, SANS
// changer le texte : l'empreinte validée couvre le libellé, jamais l'adresse.
import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "@/lib/email/templates";
import { TEXTES_FORMATEUR } from "@/lib/email/templates/formateur-independant-textes";
import type { EmailJobName } from "@/server/queue/types";

const GABARITS = [
  "formateur-feuilles-manquantes",
  "formateur-virement-en-attente",
  "formateur-vigilance",
  "formateur-piece-a-renouveler",
  "formateur-nda-a-transmettre",
  "formateur-mission-en-attente",
] as const;

const LIEN = "https://axion-ia.com/fr/espace-formateur/dossier";

describe("boutons annoncés aux formateurs", () => {
  it.each(GABARITS)("%s", async (g) => {
    for (const [i, v] of TEXTES_FORMATEUR[g].variantes.entries()) {
      const r = await renderEmailTemplate(g as EmailJobName, "fr", { etape: i + 1, lien: LIEN });
      expect(v.boutons.length).toBeGreaterThan(0);
      expect(r.html).toContain(`href="${LIEN}"`);
    }
  });
});
