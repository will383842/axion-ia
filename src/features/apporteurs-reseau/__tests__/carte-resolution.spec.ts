import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  carte: vi.fn(),
  apporteur: vi.fn(),
  membre: vi.fn(),
  retraitDe: vi.fn(),
  fiche: vi.fn(),
  limite: vi.fn(),
  ecritures: vi.fn(),
  sentry: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurCarteCode: {
      findUnique: h.carte,
      create: h.ecritures,
      update: h.ecritures,
      upsert: h.ecritures,
    },
    apporteurReseau: {
      findUnique: h.apporteur,
      update: h.ecritures,
      create: h.ecritures,
      upsert: h.ecritures,
    },
    teamMember: {
      findUnique: h.membre,
      update: h.ecritures,
      create: h.ecritures,
      upsert: h.ecritures,
    },
    $executeRaw: h.ecritures,
    $executeRawUnsafe: h.ecritures,
  },
}));
vi.mock("../retrait", () => ({ retraitDe: h.retraitDe }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: h.fiche }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: h.limite }));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: h.sentry }));

import { SITE_URL } from "@/lib/site-url";
import { cibleDuScan, resoudreScanCarte } from "../carte-resolution";

const ACCUEIL = `${SITE_URL}/fr`;
const CODE = "abcdefghjk";
const ID = "3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b";
const SLUG = "lea-m-3f2b";
const entetes = () => new Headers({ "x-real-ip": "203.0.113.9" });

function nominal() {
  h.limite.mockResolvedValue({ allowed: true, count: 1, remaining: 29, resetAt: 0, panne: false });
  h.carte.mockResolvedValue({ apporteurId: ID });
  h.apporteur.mockResolvedValue({ statut: "signe", effaceLe: null, resilieAt: null });
  h.retraitDe.mockResolvedValue(null);
  h.membre.mockResolvedValue({ slug: SLUG });
  h.fiche.mockResolvedValue({ type: "membre", membre: { slug: SLUG, category: "apporteur" } });
}

beforeEach(() => {
  for (const f of Object.values(h)) f.mockReset();
  nominal();
});

describe("cibleDuScan (pure)", () => {
  const ok = {
    apporteur: { statut: "signe", effaceLe: null, resilieAt: null },
    retrait: null,
    slug: SLUG,
    fiche: { type: "membre" as const, slug: SLUG, category: "apporteur" },
  };
  it("page en ligne → /fr/equipe/<slug>", () => expect(cibleDuScan(ok)).toBe(`/fr/equipe/${SLUG}`));
  it("page provisoire visible → /fr/equipe/<slug> (jamais une 404)", () =>
    expect(
      cibleDuScan({ ...ok, fiche: { type: "provisoire", slug: SLUG, category: "apporteur" } }),
    ).toBe(`/fr/equipe/${SLUG}`));
  it("page provisoire d'une autre adresse → accueil", () =>
    expect(
      cibleDuScan({ ...ok, fiche: { type: "provisoire", slug: "autre", category: "apporteur" } }),
    ).toBe("/fr"));
  it("code désactivé depuis la console → /fr (accueil)", () =>
    expect(cibleDuScan({ ...ok, desactive: true })).toBe("/fr"));
  it.each([
    ["apporteur absent", { ...ok, apporteur: null }],
    ["résilié", { ...ok, apporteur: { ...ok.apporteur, statut: "resilie" } }],
    ["resilieAt posé", { ...ok, apporteur: { ...ok.apporteur, resilieAt: new Date() } }],
    ["effacé", { ...ok, apporteur: { ...ok.apporteur, effaceLe: new Date() } }],
    ["retiré", { ...ok, retrait: new Date() }],
    ["sans fiche", { ...ok, slug: null, fiche: null }],
    ["fiche retirée", { ...ok, fiche: { type: "retire" as const, slug: null, category: null } }],
    ["autre catégorie", { ...ok, fiche: { ...ok.fiche, category: "salarie" } }],
    ["slug différent", { ...ok, fiche: { ...ok.fiche, slug: "autre" } }],
    ["slug non conforme", { ...ok, slug: "../x", fiche: { ...ok.fiche, slug: "../x" } }],
  ])("%s → accueil", (_n, etat) => expect(cibleDuScan(etat)).toBe("/fr"));
});

describe("resoudreScanCarte", () => {
  it("1. page publiée, apporteur signé → fiche, sans « ? »", async () => {
    const c = await resoudreScanCarte([CODE], entetes());
    expect(c).toBe(`${SITE_URL}/fr/equipe/${SLUG}`);
    expect(c).not.toContain("?");
  });
  it("1 bis. page provisoire visible → la page ; masquée (résolution vide) → accueil", async () => {
    h.fiche.mockResolvedValue({ type: "provisoire", fiche: { slug: SLUG } });
    expect(await resoudreScanCarte([CODE], entetes())).toBe(`${SITE_URL}/fr/equipe/${SLUG}`);
    h.fiche.mockResolvedValue(null);
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
  });
  it("2. résilié, ou resilieAt posé alors que le statut est encore signe → accueil", async () => {
    h.apporteur.mockResolvedValue({ statut: "resilie", effaceLe: null, resilieAt: new Date() });
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
    h.apporteur.mockResolvedValue({ statut: "signe", effaceLe: null, resilieAt: new Date() });
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
  });
  it.each([{ type: "retire" }, null, { type: "deplace", slug: "x" }])(
    "3. page éteinte %j → accueil",
    async (r) => {
      h.fiche.mockResolvedValue(r);
      expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
    },
  );
  it("4. code inconnu → accueil ; code mal formé → accueil SANS appel à Prisma", async () => {
    h.carte.mockResolvedValue(null);
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
    h.carte.mockClear();
    for (const mal of ["", "abc", "../../etc", ID, "abcdefghil"]) {
      expect(await resoudreScanCarte([mal], entetes())).toBe(ACCUEIL);
    }
    expect(h.carte).not.toHaveBeenCalled();
    expect(h.apporteur).not.toHaveBeenCalled();
  });
  it("5. retiré du réseau, ou effacé → accueil", async () => {
    h.retraitDe.mockResolvedValue(new Date());
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
    h.retraitDe.mockResolvedValue(null);
    h.apporteur.mockResolvedValue({ statut: "signe", effaceLe: new Date(), resilieAt: null });
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
  });
  it("6. pas de fiche, autre catégorie, slug non conforme → accueil", async () => {
    h.membre.mockResolvedValue(null);
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
    nominal();
    h.fiche.mockResolvedValue({ type: "membre", membre: { slug: SLUG, category: "salarie" } });
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
    nominal();
    h.membre.mockResolvedValue({ slug: "Lea M/../x" });
    h.fiche.mockResolvedValue({
      type: "membre",
      membre: { slug: "Lea M/../x", category: "apporteur" },
    });
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
  });
  it("7. Prisma lève une erreur ou P2021 → accueil", async () => {
    h.carte.mockRejectedValue(new Error("base en panne"));
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
    h.carte.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
    nominal();
    h.fiche.mockRejectedValue(new Error("x"));
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
  });
  it("8. limite dépassée → accueil sans lecture ; la clé ne contient pas le code ; surPanne laisser-passer", async () => {
    h.limite.mockResolvedValue({
      allowed: false,
      count: 31,
      remaining: 0,
      resetAt: 0,
      panne: false,
    });
    expect(await resoudreScanCarte([CODE], entetes())).toBe(ACCUEIL);
    expect(h.carte).not.toHaveBeenCalled();
    const [cle, conf] = h.limite.mock.calls[0] ?? [];
    expect(cle).toMatch(/^carte:scan:/);
    expect(cle).not.toContain(CODE);
    expect(cle).not.toContain("203.0.113.9");
    expect(conf).toEqual({ limit: 30, windowSec: 60, surPanne: "laisser-passer" });
  });
  it("9. aucune écriture, aucun console.*, aucun Sentry", async () => {
    const espions = (["log", "warn", "error", "info", "debug"] as const).map((m) =>
      vi.spyOn(console, m),
    );
    await resoudreScanCarte([CODE], entetes());
    h.carte.mockRejectedValue(new Error("x"));
    await resoudreScanCarte([CODE], entetes());
    expect(h.ecritures).not.toHaveBeenCalled();
    expect(h.sentry).not.toHaveBeenCalled();
    for (const e of espions) expect(e).not.toHaveBeenCalled();
    espions.forEach((e) => e.mockRestore());
  });
  it("10. /c et /c/x/y → accueil (sans lecture en base)", async () => {
    expect(await resoudreScanCarte([], entetes())).toBe(ACCUEIL);
    expect(await resoudreScanCarte([CODE, "y"], entetes())).toBe(ACCUEIL);
    expect(h.carte).not.toHaveBeenCalled();
  });
  it("les lectures n'ont que des select explicites, sans colonne chiffrée", async () => {
    await resoudreScanCarte([CODE], entetes());
    expect(h.apporteur.mock.calls[0]?.[0]).toEqual({
      where: { id: ID },
      select: { statut: true, effaceLe: true, resilieAt: true },
    });
    expect(h.membre.mock.calls[0]?.[0]).toEqual({
      where: { apporteurReseauId: ID },
      select: { slug: true },
    });
  });
});
