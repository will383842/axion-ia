import { describe, it, expect, vi } from "vitest";
import { SITE_URL } from "@/lib/seo";
import {
  notifierOffresGoogle,
  urlsOffresAnnoncees,
  urlsOffresExpireesDepuis,
} from "../notifier-offres-google";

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
      "update",
    );
  });
});

describe("offres expirées (URL_DELETED)", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const expireeIl = (h: number, slug: string) => ({
    ...base,
    slug,
    validThrough: new Date(now.getTime() - h * 3_600_000),
  });

  it("expirée depuis 24 h : retirée ; depuis 72 h : non", () => {
    const o = [expireeIl(24, "recente"), expireeIl(72, "ancienne")] as never[];
    expect(urlsOffresExpireesDepuis(o, now)).toEqual([`${SITE_URL}/fr/carrieres/recente`]);
  });

  it("ni pourvue, ni tier 2, ni non expirée ne sont retirées", () => {
    const o = [
      { ...expireeIl(24, "pourvue"), filledAt: now },
      { ...expireeIl(24, "tier2"), indexationTier: "tier_2_noindex_follow" },
      { ...base, slug: "valide", validThrough: new Date("2030-01-01") },
    ] as never[];
    expect(urlsOffresExpireesDepuis(o, now)).toEqual([]);
  });

  it("DELETED partent d'abord, et le total reste ≤ 200 (quota partagé)", async () => {
    const dels = Array.from({ length: 5 }, (_, i) => expireeIl(10, `exp-${i}`));
    const ups = Array.from({ length: 300 }, (_, i) => ({ ...base, slug: `up-${i}` }));
    const appels: Array<[number, string]> = [];
    const r = await notifierOffresGoogle({
      offres: [...ups, ...dels] as never[],
      appliquer: true,
      interrupteurAllume: true,
      now,
      envoyer: async (urls, _id, evt) => {
        appels.push([urls.length, evt]);
      },
    });
    expect(appels[0]).toEqual([5, "delete"]);
    expect(appels[1]).toEqual([195, "update"]);
    expect(r.envoyees).toBe(200);
  });

  it("le déjà-envoyé du jour réduit la place disponible", async () => {
    const dels = Array.from({ length: 5 }, (_, i) => expireeIl(10, `exp-${i}`));
    const r = await notifierOffresGoogle({
      offres: dels as never[],
      appliquer: true,
      interrupteurAllume: true,
      dejaEnvoyees: 198,
      now,
      envoyer: async () => undefined,
    });
    expect(r.envoyees).toBe(2);
  });
});
