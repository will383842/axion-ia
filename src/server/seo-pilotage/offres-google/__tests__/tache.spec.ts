import { describe, expect, it, vi } from "vitest";
import { SITE_URL } from "@/lib/seo";
import { offresGoogleActif, tacheOffresGoogle } from "../tache";

const ENV = { GOOGLE_INDEXING_API_ENABLED: "true" };
const MAINTENANT = new Date("2026-12-16T08:12:00Z");

const offre = (slug: string, validThrough: Date | null) => ({
  slug,
  status: "published" as const,
  filledAt: null,
  indexationTier: "tier_1_indexable" as const,
  validThrough,
});

function registre() {
  const cles = new Set<string>();
  return {
    deja: async (cle: string) => cles.has(cle),
    poser: async (cle: string) => void cles.add(cle),
  };
}

function deps(
  offres: ReturnType<typeof offre>[],
  extra: { env?: Record<string, string>; quota?: number | null; absente?: boolean } = {},
) {
  const findMany = vi.fn(async () => {
    if (extra.absente) throw Object.assign(new Error("absente"), { code: "P2021" });
    return offres;
  });
  const envoyer = vi.fn(async () => {});
  return {
    findMany,
    envoyer,
    d: {
      prisma: { jobOffer: { findMany } } as never,
      env: extra.env ?? ENV,
      lireQuota: async () => (extra.quota === undefined ? 0 : extra.quota),
      envoyer,
      retraits: registre(),
      maintenant: () => MAINTENANT,
    },
  };
}

describe("tâche offres-google", () => {
  it("éteinte sans GOOGLE_INDEXING_API_ENABLED=true exact : saute avant toute lecture", async () => {
    const x = deps([], { env: { GOOGLE_INDEXING_API_ENABLED: "1" } });
    expect(offresGoogleActif(x.d.env)).toBe(false);
    expect(await tacheOffresGoogle(x.d)).toEqual({ issue: "saute", motif: "eteint" });
    expect(x.findMany).not.toHaveBeenCalled();
  });

  it("build stub : saute sans lecture", async () => {
    const x = deps([], { env: { ...ENV, DATABASE_URL: "postgresql://a:b@stub.invalid:5432/x" } });
    expect(await tacheOffresGoogle(x.d)).toEqual({ issue: "saute", motif: "stub" });
    expect(x.findMany).not.toHaveBeenCalled();
  });

  it("compteur illisible : saute, n'envoie rien", async () => {
    const x = deps([], { quota: null });
    expect(await tacheOffresGoogle(x.d)).toEqual({ issue: "saute", motif: "quota_illisible" });
    expect(x.envoyer).not.toHaveBeenCalled();
  });

  it("retire l'offre expirée depuis moins de 48 h ; n'envoie jamais d'URL_UPDATED", async () => {
    const x = deps([
      offre("expiree-hier", new Date("2026-12-15T12:00:00Z")),
      offre("expiree-ancienne", new Date("2026-12-01T12:00:00Z")),
      offre("ouverte", new Date("2027-03-01T12:00:00Z")),
    ]);
    const r = await tacheOffresGoogle(x.d);
    expect(r).toEqual({ issue: "fait", retraits: 1, envoyees: 1 });
    expect(x.envoyer).toHaveBeenCalledTimes(1);
    expect(x.envoyer).toHaveBeenCalledWith(
      [`${SITE_URL}/fr/carrieres/expiree-hier`],
      "joboffer-notif-supprime-2026-12-16-expiree-hier",
      "delete",
    );
  });

  it("aucune offre expirée : rien envoyé", async () => {
    const x = deps([offre("ouverte", null)]);
    expect(await tacheOffresGoogle(x.d)).toEqual({ issue: "fait", retraits: 0, envoyees: 0 });
    expect(x.envoyer).not.toHaveBeenCalled();
  });

  it("quota du jour épuisé : aucun retrait envoyé", async () => {
    const x = deps([offre("expiree-hier", new Date("2026-12-15T12:00:00Z"))], { quota: 200 });
    expect(await tacheOffresGoogle(x.d)).toEqual({ issue: "fait", retraits: 0, envoyees: 0 });
    expect(x.envoyer).not.toHaveBeenCalled();
  });

  it("table absente (fenêtre deux conteneurs) : saute sans échec", async () => {
    const x = deps([], { absente: true });
    expect(await tacheOffresGoogle(x.d)).toEqual({ issue: "saute", motif: "table_absente" });
  });

  it("deux passages dans la fenêtre de 48 h : le retrait ne part qu'une fois", async () => {
    const x = deps([offre("expiree-hier", new Date("2026-12-15T12:00:00Z"))]);
    await tacheOffresGoogle(x.d);
    const r = await tacheOffresGoogle({
      ...x.d,
      maintenant: () => new Date("2026-12-17T08:12:00Z"),
    });
    expect(r).toEqual({ issue: "fait", retraits: 0, envoyees: 0 });
    expect(x.envoyer).toHaveBeenCalledTimes(1);
  });

  it("retrait non mis en file : repris au passage suivant", async () => {
    const x = deps([offre("expiree-hier", new Date("2026-12-15T12:00:00Z"))]);
    x.envoyer.mockResolvedValueOnce(false as never);
    expect(await tacheOffresGoogle(x.d)).toEqual({ issue: "fait", retraits: 1, envoyees: 0 });
    expect(await tacheOffresGoogle(x.d)).toEqual({ issue: "fait", retraits: 1, envoyees: 1 });
  });

  it("offre republiée puis de nouveau expirée : nouveau retrait", async () => {
    const x = deps([offre("o", new Date("2026-12-15T12:00:00Z"))]);
    await tacheOffresGoogle(x.d);
    x.findMany.mockResolvedValue([offre("o", new Date("2026-12-16T07:00:00Z"))]);
    await tacheOffresGoogle(x.d);
    expect(x.envoyer).toHaveBeenCalledTimes(2);
  });
});
