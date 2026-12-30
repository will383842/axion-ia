// @vitest-environment node
/** La saisie refusée sur une session d'essai dit pourquoi, et quoi faire. */

import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ adresse: "" }));

vi.mock("next/navigation", () => ({
  redirect: (adresse: string) => {
    h.adresse = adresse;
    throw new Error("redirection");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireHabilitation: async () => ({ userId: "u-1" }),
}));
vi.mock("@/server/qualiopi/formateurs-independants/suivi-qualite/reglages-lecture", () => ({
  lireReglagesSuiviQualite: async () => ({ texteMinCaracteres: 10 }),
}));
vi.mock("@/server/qualiopi/formateurs-independants/suivi-qualite/service", () => ({
  MOTIF_MAX_CARACTERES: 2000,
  enregistrerDecision: async () => ({ ok: false, erreur: "introuvable" }),
  enregistrerGrille: async () => ({ ok: false, erreur: "session_essai" }),
}));

import { enregistrerGrilleSuiviFormAction } from "@/server/actions/qualiopi/suivi-qualite-formateurs";

describe("refus sur une session d'essai", () => {
  it("le message affiché nomme l'essai et renvoie vers une session réelle", async () => {
    const fd = new FormData();
    fd.set("trainerId", "11111111-1111-4111-8111-111111111111");
    fd.set("sessionId", "22222222-2222-4222-8222-222222222222");
    fd.set("type", "observation");
    await expect(enregistrerGrilleSuiviFormAction(fd)).rejects.toThrow("redirection");
    expect(decodeURIComponent(h.adresse)).toContain(
      "?erreur=Session d'essai : la grille n'est pas enregistrée, car elle ne compterait pas",
    );
  });
});
