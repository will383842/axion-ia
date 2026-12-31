/**
 * REFONTE-502 (G2) — la contresignature relit le registre SANS demander la liste
 * publique (`sourceRegistreAnnuaire`). Le motif inscrit reste `liste_of_muette`
 * (la preuve enregistrée ne change pas) : son libellé ne doit pas affirmer que la
 * liste « n'a pas répondu ».
 */

import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { sourceRegistreAnnuaire } from "@/server/qualiopi/documents/signature/contrat-cadre-signature";

import { jugerControleRegistre, LIBELLES_MOTIFS } from "../controle-regles";

describe("liste publique non demandée", () => {
  it("la source de contresignature ne la demande pas, et le motif reste le même", async () => {
    const source = sourceRegistreAnnuaire();
    await expect(source.lireListeOF("123456789", "84691234569")).resolves.toBeNull();
    const v = jugerControleRegistre({
      siret: "12345678900012",
      nda: "84691234569",
      entreprise: null,
      listeOF: null,
    });
    expect(v.motifs).toContain("liste_of_muette");
  });

  it("le libellé reste vrai que la liste ait été demandée ou non", () => {
    expect(LIBELLES_MOTIFS.liste_of_muette).not.toMatch(/n'a pas répondu/);
    expect(LIBELLES_MOTIFS.liste_of_muette).toMatch(/n'a pas été lue .* à contrôler/);
  });
});
