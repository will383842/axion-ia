// Correctif E2 point 6 : en console, l'équipe reçoit le motif précis du refus ; l'apporteur, lui, ne reçoit que le
// message neutre (identique pour les deux refus).
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ r: { ok: false } as Record<string, unknown> }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "U", role: "super_admin" } }) }));
vi.mock("@/features/admin-calendly/acces", () => ({ peutVoirLesAppels: () => true }));
vi.mock("../presentations", async (orig) => ({
  ...(await orig<typeof import("../presentations")>()),
  creerPresentation: async () => h.r,
}));

import { creerPresentationAction } from "../actions-presentations";
import {
  MESSAGE_COORDONNEES_APPORTEUR,
  MESSAGE_EQUIPE_COORDONNEES_APPORTEUR,
  MESSAGE_EQUIPE_ENTREPRISE_APPORTEUR,
} from "../presentations";

const fd = () => {
  const f = new FormData();
  f.set("apporteurId", "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b");
  f.set("siret", "73282932000074");
  return f;
};

describe("console : refus « propre entreprise » / « propres coordonnées »", () => {
  it("l'équipe reçoit un message adapté à l'équipe, pas le message neutre de l'apporteur", async () => {
    for (const messageEquipe of [
      MESSAGE_EQUIPE_COORDONNEES_APPORTEUR,
      MESSAGE_EQUIPE_ENTREPRISE_APPORTEUR,
    ]) {
      h.r = {
        ok: false,
        message: MESSAGE_COORDONNEES_APPORTEUR,
        messageEquipe,
        refus: "coordonnees_apporteur",
      };
      const r = await creerPresentationAction({ etat: "initial" } as never, fd());
      expect(r).toEqual({ etat: "erreur", message: messageEquipe });
      expect(r).not.toEqual({ etat: "erreur", message: MESSAGE_COORDONNEES_APPORTEUR });
    }
  });
  it("sans motif d'équipe : le message du refus est rendu tel quel", async () => {
    h.r = { ok: false, message: "Numéro SIRET invalide : vérifiez les 14 chiffres." };
    expect(await creerPresentationAction({ etat: "initial" } as never, fd())).toEqual({
      etat: "erreur",
      message: "Numéro SIRET invalide : vérifiez les 14 chiffres.",
    });
  });
});
