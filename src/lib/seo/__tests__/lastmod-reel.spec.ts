/** K8 : lecture des dates de modification réelles et repli sur la date actuelle. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { seoPageEmpreinte: { findMany: m.lire } } }));

import { cheminDuPlan, lecteurLastmod, TAILLE_LOT_LECTURE, texteLastmod } from "../lastmod-reel";

const BASE = "https://axion-ia.com";
const ALLUME = { SITEMAP_LASTMOD_REEL_ENABLED: "true", DATABASE_URL: "postgresql://x/y" };
const MAINTENANT = new Date("2026-12-24T12:00:00.000Z");
const REPLI = new Date("2026-06-08T00:00:00.000Z");
const REELLE = new Date("2026-12-15T02:14:07.123Z");
const A = `${BASE}/fr/a`;

const lecteur = (env: Record<string, string>, urls: string[] = [A]) =>
  lecteurLastmod(urls, { env, maintenant: MAINTENANT });

beforeEach(() => {
  m.lire.mockReset().mockResolvedValue([{ chemin: "/fr/a", modifieeLe: REELLE }]);
});

describe("lecteurLastmod · éteint ou base factice", () => {
  it.each([
    ["variable absente", { DATABASE_URL: "postgresql://x/y" }],
    ["autre valeur que « true »", { ...ALLUME, SITEMAP_LASTMOD_REEL_ENABLED: "1" }],
    ["build stub.invalid", { ...ALLUME, DATABASE_URL: "postgresql://stub:stub@stub.invalid/s" }],
  ])("%s : le repli lui-même, aucune lecture", async (_nom, env) => {
    const lastmodPour = await lecteur(env as Record<string, string>);
    expect(lastmodPour(A, REPLI)).toBe(REPLI);
    expect(lastmodPour(A, undefined)).toBeUndefined();
    expect(m.lire).not.toHaveBeenCalled();
  });
});

describe("lecteurLastmod · allumé", () => {
  it("sert la date réelle, et le repli pour une page inconnue de la table", async () => {
    const lastmodPour = await lecteur(ALLUME);
    expect(lastmodPour(A, REPLI)).toEqual(REELLE);
    expect(lastmodPour(`${BASE}/fr/b`, REPLI)).toBe(REPLI);
  });

  it("date une page qui n'a aucune date aujourd'hui", async () => {
    expect((await lecteur(ALLUME))(A, undefined)).toEqual(REELLE);
  });

  it("refuse une date future ou illisible", async () => {
    for (const modifieeLe of [new Date(MAINTENANT.getTime() + 1), new Date("nimporte")]) {
      m.lire.mockResolvedValue([{ chemin: "/fr/a", modifieeLe }]);
      expect((await lecteur(ALLUME))(A, REPLI)).toBe(REPLI);
    }
  });

  it.each([
    ["table absente", Object.assign(new Error("P2021"), { code: "P2021" })],
    ["base injoignable", new Error("ECONNREFUSED")],
  ])("%s : repli, jamais d'exception", async (_nom, erreur) => {
    const alerte = vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.lire.mockRejectedValue(erreur);
    expect((await lecteur(ALLUME))(A, REPLI)).toBe(REPLI);
    expect(alerte).toHaveBeenCalledOnce();
    alerte.mockRestore();
  });

  it("panne sur un seul lot : aucune date réelle, jamais un plan à moitié daté", async () => {
    const alerte = vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.lire.mockResolvedValueOnce([{ chemin: "/fr/a", modifieeLe: REELLE }]);
    m.lire.mockRejectedValueOnce(new Error("boum"));
    const urls = [A, ...Array.from({ length: TAILLE_LOT_LECTURE }, (_, i) => `${BASE}/fr/p${i}`)];
    expect((await lecteur(ALLUME, urls))(A, REPLI)).toBe(REPLI);
    expect(m.lire).toHaveBeenCalledTimes(2);
    alerte.mockRestore();
  });

  it("ne lit que les chemins du plan, une fois chacun ; plan vide : aucune lecture", async () => {
    await lecteur(ALLUME, [A, A, `${BASE}/fr/b?x=1`, "pas une adresse"]);
    expect(m.lire).toHaveBeenCalledOnce();
    expect(m.lire.mock.calls[0]![0].where).toEqual({ chemin: { in: ["/fr/a", "/fr/b?x=1"] } });
    m.lire.mockClear();
    await lecteur(ALLUME, []);
    expect(m.lire).not.toHaveBeenCalled();
  });
});

describe("lecteurLastmod · accueil du blog", () => {
  const BLOG = `${BASE}/fr/blog`;
  const AVANT = new Date("2026-12-14T00:00:00.000Z");
  const PARUTION = new Date("2026-12-20T08:00:00.000Z");
  const FUTUR = new Date(MAINTENANT.getTime() + 1);
  beforeEach(() => {
    m.lire.mockResolvedValue([
      { chemin: "/fr/blog", modifieeLe: REELLE },
      { chemin: "/fr/a", modifieeLe: REELLE },
    ]);
  });

  it("un article paru après la date relevée fait avancer la date", async () => {
    expect((await lecteur(ALLUME, [BLOG]))(BLOG, PARUTION)).toBe(PARUTION);
  });

  it("date relevée plus récente, repli absent, futur ou illisible : la date relevée", async () => {
    const lastmodPour = await lecteur(ALLUME, [BLOG]);
    for (const repli of [AVANT, undefined, FUTUR, "bientôt"])
      expect(lastmodPour(BLOG, repli)).toEqual(REELLE);
  });

  it("les autres pages gardent la seule date relevée", async () => {
    expect((await lecteur(ALLUME, [A]))(A, PARUTION)).toEqual(REELLE);
  });
});

describe("clé et écriture", () => {
  it("même clé que le relevé des empreintes : chemin + requête, 1 000 caractères au plus", () => {
    expect(cheminDuPlan(`${BASE}/fr/é?a=1#x`)).toBe("/fr/%C3%A9?a=1");
    expect(cheminDuPlan(`${BASE}/${"a".repeat(1500)}`)).toHaveLength(1000);
    expect(cheminDuPlan("pas une adresse")).toBeNull();
  });

  it("une chaîne de repli sort telle quelle, une date en ISO", () => {
    expect(texteLastmod("2026-06-08")).toBe("2026-06-08");
    expect(texteLastmod(REELLE)).toBe("2026-12-15T02:14:07.123Z");
  });
});
