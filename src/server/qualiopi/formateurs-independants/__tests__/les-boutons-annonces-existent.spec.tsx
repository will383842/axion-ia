/**
 * @vitest-environment node
 */
// Avec l'adresse posée par l'émetteur, chaque variante de ces textes rend un bouton, SANS
// changer le texte : l'empreinte validée couvre le libellé, jamais l'adresse.
import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "@/lib/email/templates";
import { TEXTES_FORMATEUR } from "@/lib/email/templates/formateur-independant-textes";
import {
  cleDuTexte,
  empreinteDuTexte,
  TEXTES_FORMATEURS_A_VALIDER,
} from "@/server/email/textes-formateurs-a-valider";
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

// Empreintes relevées sur `main` AVANT l'ajout des boutons : une validation déjà donnée reste
// bonne. Si l'un de ces textes change VOLONTAIREMENT, il se revalide : mettre la valeur à jour.
const EMPREINTES_AVANT: Record<string, string> = {
  "textes_valides.formateur-nda-a-transmettre":
    "409774febca7bb057b494ffd3ba2de2ba8f7e6c2b175312bf7e3ca0b8e1a198c",
  "textes_valides.formateur-mission-en-attente":
    "1072ad757618f7ab0194379c72168a81fe717691574bc3254f0d9d9739b5824a",
  "textes_valides.formateur-feuilles-manquantes":
    "3f82860c9dbbad73708db0b346c22bd239fba8086f0724662be26df7aa4d5637",
  "textes_valides.formateur-virement-en-attente":
    "6866ea60f31d93ab4c5804a5e393b67961ed36c588c8718c8a4e41b93e98452e",
  "textes_valides.formateur-vigilance":
    "fa86923c25400013e706c350977c4ab94f38eff72817f84eeb33d8a1f4966b24",
  "textes_valides.formateur-vigilance#approche-seuil":
    "79d6b1d5512597a889f407e07ce2faaf062a45d466a417fdb5cc8b5cb47d4b2b",
  "textes_valides.formateur-piece-a-renouveler":
    "e59b2f6a9f9548a0e4185fe2ca49ceadcae6342fa160a1724be0dc0ae8888a07",
};

describe("textes validés des formateurs", () => {
  it("l'empreinte des textes qui gagnent leur bouton est inchangée", () => {
    const actuelles = Object.fromEntries(
      TEXTES_FORMATEURS_A_VALIDER.filter((t) => cleDuTexte(t) in EMPREINTES_AVANT).map((t) => [
        cleDuTexte(t),
        empreinteDuTexte(t),
      ]),
    );
    expect(actuelles).toEqual(EMPREINTES_AVANT);
  });
});
