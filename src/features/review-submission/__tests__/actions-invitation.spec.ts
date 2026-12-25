// Actions des deux formulaires à jeton : un refus corrigible rend l'erreur ET la saisie, sans redirection.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  client: vi.fn(),
  collaborateur: vi.fn(),
  capture: vi.fn(),
  lire: vi.fn(),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: m.capture }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECTION ${u}`);
  },
}));
vi.mock("../depot-invitation", () => ({ deposerAvisInvitation: m.client }));
vi.mock("@/features/avis-collaborateurs/depot", () => ({
  deposerAvisCollaborateur: m.collaborateur,
}));

vi.mock("@/server/reviews/invitation-lecture", () => ({ lireInvitation: m.lire }));

import { donnerAvisCollaborateurAction } from "@/features/avis-collaborateurs/actions";
import { donnerAvisParInvitationAction } from "../actions-invitation";

const formulaire = () => {
  const f = new FormData();
  f.set("invitationId", "id-1");
  f.set("jeton", "12.abc");
  f.set("$ACTION_ID_x", "");
  f.set("comment", "Mon avis complet");
  f.set("consent", "on");
  f.set("photo", new File(["x"], "p.gif"));
  return f;
};

describe.each([
  ["donner", donnerAvisParInvitationAction, m.client, "client"],
  ["collaborateur", donnerAvisCollaborateurAction, m.collaborateur, "collaborateur"],
] as const)("action de /avis/%s", (segment, action, depot, publicCible) => {
  beforeEach(() => vi.clearAllMocks());

  it.each(["champs", "consentement", "photo", "trop-de-tentatives", "erreur", "indisponible"])(
    "refus « %s » : message et saisie, aucune redirection",
    async (code) => {
      depot.mockResolvedValue({ ok: false, code, message: "Un refus." });
      const r = await action(null, formulaire());
      expect(r?.message).toBeTruthy();
      expect(r?.saisie).toEqual({ comment: "Mon avis complet", consent: "on" });
    },
  );
  it("exception inattendue : la saisie revient aussi, l'erreur est signalée", async () => {
    depot.mockRejectedValue(new Error("base coupée"));
    const r = await action(null, formulaire());
    expect(r?.saisie["comment"]).toBe("Mon avis complet");
    expect(m.capture).toHaveBeenCalledOnce();
  });
  it.each(["utilisee", "revoquee", "expiree", "invalide"])(
    "lien « %s » : retour sur la page, qui l'explique",
    async (code) => {
      m.lire.mockResolvedValue({ ok: false, etat: code });
      depot.mockResolvedValue({ ok: false, code, message: "x" });
      await expect(action(null, formulaire())).rejects.toThrow(
        `REDIRECTION /fr/avis/${segment}/id-1/12.abc`,
      );
    },
  );
  it("« revoquee » alors que l'invitation reste ouverte : message et saisie, aucune redirection", async () => {
    depot.mockResolvedValue({ ok: false, code: "revoquee", message: "x" });
    m.lire.mockResolvedValue({ ok: true, invitation: {} });
    const r = await action(null, formulaire());
    expect(r?.message).toContain("n'est plus d'actualité");
    expect(r?.message).toContain("page Contact");
    expect(r?.saisie).toEqual({ comment: "Mon avis complet", consent: "on" });
    expect(m.lire).toHaveBeenCalledWith("id-1", "12.abc", publicCible);
  });
  it("envoi réussi : page de remerciement", async () => {
    depot.mockResolvedValue({ ok: true, reviewId: "r" });
    await expect(action(null, formulaire())).rejects.toThrow("?merci=1");
  });
});

it("collaborateur, « invalide » (rôle non collaborateur) et invitation ouverte : message et saisie", async () => {
  m.collaborateur.mockResolvedValue({ ok: false, code: "invalide", message: "x" });
  m.lire.mockResolvedValue({ ok: true, invitation: {} });
  const r = await donnerAvisCollaborateurAction(null, formulaire());
  expect(r?.message).toContain("ne correspond pas à un avis de collaborateur");
  expect(r?.saisie["comment"]).toBe("Mon avis complet");
});
