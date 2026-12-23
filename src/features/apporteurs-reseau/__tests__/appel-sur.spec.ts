import { afterEach, describe, expect, it, vi } from "vitest";

import { appelSur, MESSAGE_HORS_LIGNE, MESSAGE_ERREUR_SERVEUR } from "../appel-sur";

afterEach(() => vi.unstubAllGlobals());

describe("appelSur : un message exact selon la cause", () => {
  it("réponse normale : rendue telle quelle", async () => {
    const r = await appelSur(async () => ({ ok: true as const, message: "Fait." }));
    expect(r).toEqual({ ok: true, message: "Fait." });
  });

  it("erreur du serveur, navigateur en ligne : PAS « Connexion perdue », et aucun détail", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    const r = await appelSur(async () => {
      throw new Error("Prisma P2002 secret@exemple.fr");
    });
    expect(r.ok).toBe(false);
    expect(r.message).toBe(MESSAGE_ERREUR_SERVEUR);
    expect(r.message).not.toMatch(/connexion perdue/i);
    expect(r.message).not.toMatch(/prisma|secret|P2002/);
  });

  it("navigateur hors ligne : le message de connexion, lui, est juste", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const r = await appelSur(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(r).toEqual({ ok: false, message: MESSAGE_HORS_LIGNE });
  });
});
