import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const checkRateLimit = vi.fn();
const appliquer = vi.fn();
const refuser = vi.fn();
const reporter = vi.fn();
const retourArriere = vi.fn();

vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => checkRateLimit(...a),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("@/server/content-gen/chaine/vue-console-io", () => ({
  lireVueChaine: vi.fn(),
}));
vi.mock("@/server/content-gen/chaine/analyse-hebdo/application-prisma", () => ({
  appliquerPropositionPrisma: (...a: unknown[]) => appliquer(...a),
  refuserPropositionPrisma: (...a: unknown[]) => refuser(...a),
  reporterPropositionPrisma: (...a: unknown[]) => reporter(...a),
  retourArrierePropositionPrisma: (...a: unknown[]) => retourArriere(...a),
  listerPropositions: vi.fn(),
}));

import { deciderPropositionAction } from "../chaine-editoriale";

function formulaire(decision: string): FormData {
  const fd = new FormData();
  fd.set("id", "prop-1");
  fd.set("decision", decision);
  fd.set("retour", "/admin/content-gen/chaine-editoriale");
  return fd;
}

describe("deciderPropositionAction : interrupteur de la chaîne", () => {
  beforeEach(() => {
    auth.mockReset().mockResolvedValue({
      user: { id: "u1", email: "admin@axion-ia.com", role: "admin" },
    });
    checkRateLimit.mockReset().mockResolvedValue({ allowed: true });
    appliquer.mockReset().mockResolvedValue({
      ok: true,
      statut: "appliquee",
      templateVersionRef: null,
    });
    refuser.mockReset();
    reporter.mockReset();
    retourArriere.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuse toute décision quand CONTENT_CHAINE_EDITORIALE n'est pas « true »", async () => {
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "");
    await expect(deciderPropositionAction(formulaire("appliquer"))).rejects.toThrow(
      /redirect:.*erreur=/,
    );
    expect(appliquer).not.toHaveBeenCalled();

    await expect(deciderPropositionAction(formulaire("refuser"))).rejects.toThrow(
      /redirect:.*erreur=/,
    );
    expect(refuser).not.toHaveBeenCalled();
  });

  it("laisse passer la décision quand l'interrupteur vaut exactement « true »", async () => {
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
    await expect(deciderPropositionAction(formulaire("appliquer"))).rejects.toThrow(
      /redirect:.*decision=appliquer/,
    );
    expect(appliquer).toHaveBeenCalledWith("prop-1", "admin@axion-ia.com");
  });
});
