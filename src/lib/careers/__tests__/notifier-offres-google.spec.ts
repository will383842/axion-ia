import { describe, it, expect, vi } from "vitest";
import { SITE_URL } from "@/lib/seo";
import { notifierOffresGoogle, urlsOffresAnnoncees } from "../notifier-offres-google";

const base = {
  status: "published",
  filledAt: null,
  indexationTier: "tier_1_indexable",
  validThrough: null,
} as const;
const offres = [
  { ...base, slug: "a-vivier" },
  { ...base, slug: "b-pourvue", filledAt: new Date() },
  { ...base, slug: "c-archivee", status: "archived" },
  { ...base, slug: "d-tier2", indexationTier: "tier_2_noindex_follow" },
  { ...base, slug: "e-expiree", validThrough: new Date("2020-01-01") },
  { ...base, slug: "responsable-qualite-qualiopi" }, // redirigée
] as never[];

describe("notifier-offres-google", () => {
  it("ne retient que les offres qui portent un JobPosting", () => {
    expect(urlsOffresAnnoncees(offres)).toEqual([`${SITE_URL}/fr/carrieres/a-vivier`]);
  });
  it("essai à blanc : liste, n'envoie rien", async () => {
    const envoyer = vi.fn();
    const r = await notifierOffresGoogle({
      offres,
      appliquer: false,
      interrupteurAllume: true,
      envoyer,
    });
    expect(r.urls).toHaveLength(1);
    expect(envoyer).not.toHaveBeenCalled();
  });
  it("--appliquer sans interrupteur : rien envoyé", async () => {
    const envoyer = vi.fn();
    const r = await notifierOffresGoogle({
      offres,
      appliquer: true,
      interrupteurAllume: false,
      envoyer,
    });
    expect(r.raison).toBe("interrupteur-eteint");
    expect(envoyer).not.toHaveBeenCalled();
  });
  it("--appliquer avec interrupteur : un envoi, identifiant daté (idempotent)", async () => {
    const envoyer = vi.fn(async () => undefined);
    const now = new Date("2026-12-10T10:00:00Z");
    await notifierOffresGoogle({ offres, appliquer: true, interrupteurAllume: true, envoyer, now });
    expect(envoyer).toHaveBeenCalledWith(
      [`${SITE_URL}/fr/carrieres/a-vivier`],
      "joboffer-notif-2026-12-10",
    );
  });
});
