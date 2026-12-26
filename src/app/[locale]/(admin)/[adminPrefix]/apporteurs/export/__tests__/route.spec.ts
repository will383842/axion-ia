// Export de la liste des apporteurs : administrateurs seulement, aucun compte bancaire, formules
// neutralisées, export inscrit au journal.
import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin" as string | null,
  fiches: [] as Array<Record<string, unknown>>,
  select: {} as Record<string, unknown>,
  journal: vi.fn(async (_: unknown) => ({})),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({
  auth: async () => (h.role === null ? null : { user: { id: "u1", role: h.role } }),
}));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({ idsRetires: async () => new Set() }));
vi.mock("@/features/apporteurs-reseau/preavis-affichage", () => ({
  LIBELLE_EN_PREAVIS: "En préavis",
  lirePreavisDesApporteurs: async () => ({ a0001: "31/01/2027" }),
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  PAR_PAGE: 100,
  LIBELLE_STATUT_APPORTEUR: { signe: "Signé" },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findMany: async ({ select }: { select: Record<string, unknown> }) => {
        h.select = select;
        return h.fiches;
      },
    },
    pieceApporteur: { groupBy: async () => [] },
    activityLog: { create: h.journal },
  },
}));

import { NextRequest } from "next/server";

import { GET } from "../route";

const fiche = (i: number, plus: Record<string, unknown> = {}) => ({
  id: `a${String(i).padStart(4, "0")}`,
  prenom: "Prénom",
  nom: `Fictif ${i}`,
  email: `f${i}@exemple.test`,
  siren: null,
  adresse: "1 rue des Essais",
  statut: "signe",
  denomination: null,
  creeAt: new Date(Date.UTC(2026, 0, 1) - i * 60_000),
  signeParSocieteAt: null,
  _count: { presentations: 0 },
  commissions: [{ statut: "due", montantCents: 1250 }],
  ...plus,
});

const appeler = (requete = "onglet=actifs") =>
  GET(new NextRequest(`http://x/fr/admin/apporteurs/export?${requete}`), {
    params: Promise.resolve({ locale: "fr", adminPrefix: "admin" }),
  });

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
  h.role = "admin";
  h.fiches = [fiche(1)];
  h.journal.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("export de la liste des apporteurs", () => {
  it("refusé aux rôles limités, sans rien lire ni journaliser", async () => {
    for (const role of ["reader", "editor", "secretaire", "responsable_qualite", ""]) {
      h.role = role;
      expect((await appeler()).status).toBe(403);
    }
    h.role = null;
    expect((await appeler()).status).toBe(401);
    h.role = "super_admin";
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", undefined as unknown as string);
    expect((await appeler()).status).toBe(404);
    expect(h.journal).not.toHaveBeenCalled();
  });

  it("aucun compte bancaire, aucune pièce, aucune coordonnée", async () => {
    const texte = await (await appeler()).text();
    expect(texte).not.toMatch(/iban|rib|exemple\.test|rue des Essais/i);
    expect(Object.keys(h.select)).not.toContain("iban");
    expect(Object.keys(h.select)).not.toContain("pieces");
    expect(texte).toContain('Prénom Fictif 1;;En préavis;0;0;"12,50";"0,00";');
  });

  it("neutralise les cellules qu'un tableur lirait comme une formule", async () => {
    h.fiches = ["=1+1", "+cmd", "-cmd", "@SUM(A1)"].map((d, i) =>
      fiche(i + 2, { denomination: d }),
    );
    const texte = await (await appeler()).text();
    for (const d of ["=1+1", "+cmd", "-cmd", "@SUM(A1)"]) {
      expect(texte).toContain(`;'${d};`);
      expect(texte).not.toContain(`;${d};`);
    }
  });

  it("rend toutes les lignes, au-delà d'une page et d'un lot", async () => {
    h.fiches = Array.from({ length: 1001 }, (_, i) => fiche(i));
    const lignes = (await (await appeler()).text()).trimEnd().split("\r\n");
    expect(lignes).toHaveLength(1002);
    expect(new Set(lignes).size).toBe(1002);
  });

  it("inscrit l'export au journal, sans le texte cherché ni la valeur des filtres", async () => {
    await appeler("onglet=actifs&q=Fictif&ville=Essais");
    expect(h.journal).toHaveBeenCalledTimes(1);
    const trace = JSON.stringify(h.journal.mock.calls[0]![0]);
    expect(trace).toContain('"apporteur.liste_exportee"');
    expect(trace).toContain('"lignes":1');
    expect(trace).not.toMatch(/Fictif|Essais/);
  });

  it("exporte les mêmes onglets, avec les mêmes statuts, que la page", () => {
    const lire = (f: string) =>
      readFileSync(
        path.join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/apporteurs", f),
        "utf8",
      );
    const bloc = /const ONGLETS = \[([\s\S]*?)\] as const;/.exec(lire("page.tsx"))![1]!;
    const page = Object.fromEntries(
      [...bloc.matchAll(/cle: "(\w+)"[\s\S]*?statuts: \[([^\]]*)\]/g)].map((m) => [
        m[1],
        [...m[2]!.matchAll(/"(\w+)"/g)].map((x) => x[1]),
      ]),
    );
    const bloc2 = /const PERIMETRES = \{([\s\S]*?)\} as const;/.exec(lire("export/route.ts"))![1]!;
    const route = Object.fromEntries(
      [...bloc2.matchAll(/(\w+): \{ (?:statuts: \[([^\]]*)\]|retires: true) \}/g)].map((m) => [
        m[1],
        [...(m[2] ?? "").matchAll(/"(\w+)"/g)].map((x) => x[1]),
      ]),
    );
    expect(Object.keys(page)).toHaveLength(5);
    expect(route).toEqual(page);
  });

  it("journal en panne : aucun fichier ne part", async () => {
    h.journal.mockRejectedValueOnce(new Error("panne"));
    await expect(appeler()).rejects.toThrow("panne");
  });
});
