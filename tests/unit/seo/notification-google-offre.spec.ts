// N1 — Quand une offre passe en vivier (ou en sort), Google doit relire la page
// (URL_UPDATED) : la page répond toujours 200. URL_DELETED est réservé aux pages
// qui disparaissent (archivées, supprimées).
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/careers/offre-ouverte", () => ({
  estOffreVivier: (slug: string) => slug !== "offre-ouverte-test",
  estOffreExplicitementOuverte: (slug: string) => slug === "offre-ouverte-test",
}));

import { typeNotificationGoogle } from "@/lib/careers/notification-google-offre";
import { SITE_URL } from "@/lib/seo";
import { notifierViviers, QUOTA_JOUR } from "@/server/careers/notifier-viviers";

const indexable = {
  status: "published" as const,
  filledAt: null,
  indexationTier: "tier_1_indexable" as const,
  validThrough: null,
};

describe("typeNotificationGoogle", () => {
  it("vivier publié (page 200) : URL_UPDATED, jamais URL_DELETED", () => {
    expect(typeNotificationGoogle("un-vivier", "publish", indexable)).toBe("update");
  });
  it("vivier marqué pourvu (page 200 en noindex) : URL_UPDATED", () => {
    expect(typeNotificationGoogle("un-vivier", "filled")).toBe("update");
  });
  it("vivier publié mais non indexable (tier 2 ou expiré) : rien à la publication", () => {
    expect(
      typeNotificationGoogle("un-vivier", "publish", {
        ...indexable,
        indexationTier: "tier_2_noindex_follow" as const,
      }),
    ).toBeNull();
    expect(
      typeNotificationGoogle("un-vivier", "publish", {
        ...indexable,
        validThrough: new Date("2020-01-01T00:00:00.000Z"),
      }),
    ).toBeNull();
  });
  it("vivier archivé ou supprimé (404) : URL_DELETED", () => {
    expect(typeNotificationGoogle("un-vivier", "delete")).toBe("delete");
  });
  it("offre ouverte indexable : URL_UPDATED à la publication", () => {
    expect(typeNotificationGoogle("offre-ouverte-test", "publish", indexable)).toBe("update");
  });
  it("offre ouverte non indexable : rien à la publication", () => {
    expect(
      typeNotificationGoogle("offre-ouverte-test", "publish", {
        ...indexable,
        indexationTier: "tier_2_noindex_follow" as const,
      }),
    ).toBeNull();
  });
  it("offre ouverte pourvue : comportement inchangé (URL_DELETED)", () => {
    expect(typeNotificationGoogle("offre-ouverte-test", "filled")).toBe("delete");
  });
});

describe("notifierViviers", () => {
  it("essai à blanc : liste les adresses, n'appelle rien", async () => {
    const envoyer = vi.fn();
    const fetchEspion = vi.spyOn(globalThis, "fetch");
    const r = await notifierViviers({
      appliquer: false,
      interrupteurAllume: true,
      lister: async () => ["a", "b"],
      envoyer,
    });
    expect(r.adresses).toEqual([`${SITE_URL}/fr/carrieres/a`, `${SITE_URL}/fr/carrieres/b`]);
    expect(r.envoyees).toBe(0);
    expect(envoyer).not.toHaveBeenCalled();
    expect(fetchEspion).not.toHaveBeenCalled();
  });
  it("--appliquer sans interrupteur Google : refuse", async () => {
    const envoyer = vi.fn();
    const r = await notifierViviers({
      appliquer: true,
      interrupteurAllume: false,
      lister: async () => ["a"],
      envoyer,
    });
    expect(r.refus).toMatch(/GOOGLE_INDEXING_API_ENABLED/);
    expect(envoyer).not.toHaveBeenCalled();
  });
  it("--appliquer : envoie URL_UPDATED, plafonné au quota du jour", async () => {
    const envoyer = vi.fn(async () => {});
    const slugs = Array.from({ length: QUOTA_JOUR + 5 }, (_, i) => `s${i}`);
    const r = await notifierViviers({
      appliquer: true,
      interrupteurAllume: true,
      lister: async () => slugs,
      envoyer,
    });
    expect(QUOTA_JOUR).toBe(200);
    expect(envoyer).toHaveBeenCalledTimes(QUOTA_JOUR);
    expect(r.envoyees).toBe(QUOTA_JOUR);
    expect(r.restantes).toBe(5);
  });
});
