// Lot C3 : les anciens écrans analytics, keyword-tracking et keyword-strategy redirigent en 308
// (permanentRedirect) vers l'écran « Visibilité ». Aucune lecture, aucune garde : rien à rendre.

import { beforeEach, describe, expect, it, vi } from "vitest";

const permanentRedirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const redirect = vi.fn();
vi.mock("next/navigation", () => ({
  permanentRedirect: (u: string) => permanentRedirect(u),
  redirect: (u: string) => redirect(u),
}));

import Analytics from "../page";
import KeywordStrategy from "../../content-gen/keyword-strategy/page";
import KeywordTracking from "../../content-gen/keyword-tracking/page";

const props = { params: Promise.resolve({ locale: "fr", adminPrefix: "admin-x" }) };
const CIBLE = "/fr/admin-x/content-gen/pilotage";

describe("redirections 308 vers Visibilité", () => {
  beforeEach(() => {
    permanentRedirect.mockClear();
    redirect.mockClear();
  });

  it.each([
    ["analytics", Analytics, `${CIBLE}?onglet=prospects`],
    ["content-gen/keyword-tracking", KeywordTracking, `${CIBLE}?onglet=google`],
    ["content-gen/keyword-strategy", KeywordStrategy, `${CIBLE}?onglet=google`],
  ])("%s → %s", async (_nom, Page, cible) => {
    await expect(Page(props)).rejects.toThrow(`NEXT_REDIRECT:${cible}`);
    expect(permanentRedirect).toHaveBeenCalledTimes(1);
    expect(permanentRedirect).toHaveBeenCalledWith(cible);
    // 308 permanent, jamais un redirect temporaire (307).
    expect(redirect).not.toHaveBeenCalled();
  });

  it("garde la langue de l'adresse reçue", async () => {
    await expect(
      Analytics({ params: Promise.resolve({ locale: "en", adminPrefix: "p" }) }),
    ).rejects.toThrow("NEXT_REDIRECT:/en/p/content-gen/pilotage?onglet=prospects");
  });
});
