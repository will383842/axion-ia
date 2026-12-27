// Export de la liste des apporteurs : administrateurs seulement, aucun compte bancaire, formules
// neutralisées, export inscrit au journal.
import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin" as string | null,
  fiches: [] as Array<Record<string, unknown>>,
  select: {} as Record<string, unknown>,
  where: {} as Record<string, unknown>,
  horsConsole: null as Response | null,
  journal: vi.fn(async (_: unknown) => ({})),
}));

/** Comme la base : seules les colonnes de commissions DEMANDÉES sont rendues. */
const selon = (fiches: Array<Record<string, unknown>>, select: unknown) => {
  const cles = Object.keys(
    (select as { commissions: { select: Record<string, true> } }).commissions.select,
  );
  return (
    fiches &&
    fiches.map((f) => ({
      ...f,
      commissions: (f.commissions as Array<Record<string, unknown>>).map((c) =>
        Object.fromEntries(cles.map((k) => [k, c[k]])),
      ),
    }))
  );
};

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({
  auth: async () => (h.role === null ? null : { user: { id: "u1", role: h.role } }),
}));
vi.mock("@/server/auth/garde-route-console", () => ({
  refuserSiHorsConsole: async () => h.horsConsole,
}));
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
      findMany: async ({ select, where }: Record<"select" | "where", Record<string, unknown>>) => {
        h.where = where;
        h.select = select;
        return selon(h.fiches, select);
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
  h.horsConsole = null;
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

  it("exporte « Versé » net des reprises", async () => {
    const commun = { statut: "versee", activite: "formation", releveMois: null };
    h.fiches = [
      fiche(1, {
        commissions: [
          { ...commun, montantCents: 50_000, verseeAt: new Date("2026-11-05T10:00:00Z") },
          {
            statut: "reprise",
            activite: "reprise",
            montantCents: -12_000,
            verseeAt: new Date("2026-12-05T10:00:00Z"),
            releveMois: "2026-12",
          },
        ],
      }),
    ];
    expect(await (await appeler()).text()).toContain('"0,00";"380,00";');
  });

  it("un « Versé » total négatif sort comme un nombre", async () => {
    h.fiches = [
      fiche(1, {
        commissions: [
          {
            statut: "versee",
            activite: "formation",
            releveMois: null,
            montantCents: 10_000,
            verseeAt: new Date("2026-11-05T10:00:00Z"),
          },
          {
            statut: "reprise",
            activite: "reprise",
            releveMois: "2026-12",
            montantCents: -25_050,
            verseeAt: new Date("2026-12-05T10:00:00Z"),
          },
        ],
      }),
    ];
    const texte = await (await appeler()).text();
    expect(texte).toContain('"0,00";"-150,50";');
    expect(texte).not.toContain("'-150");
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

  it("applique la recherche, les filtres et le tri de l'écran", async () => {
    h.fiches = [
      fiche(1, { nom: "Beta", adresse: "Lyon" }),
      fiche(2, { nom: "Alpha", adresse: "Lyon" }),
      fiche(3, { nom: "Gamma", adresse: "Bourg" }),
    ];
    const rep = await appeler("onglet=en_cours&tri=nom&ville=lyon&tva=assujetti&parrain=sans");
    const noms = (await rep.text()).trimEnd().split("\r\n").slice(1);
    expect(noms.map((l) => l.split(";")[0])).toEqual(["Prénom Alpha", "Prénom Beta"]);
    expect(h.where).toMatchObject({
      effaceLe: null,
      regimeTva: "assujetti",
      parrainId: null,
      statut: { in: ["dossier_en_cours", "a_verifier", "a_completer"] },
    });
    expect(await (await appeler("onglet=actifs&q=gam")).text()).not.toMatch(/Alpha|Beta/);
  });

  it("n'exporte que les colonnes affichées à l'écran", async () => {
    const texte = await (await appeler("onglet=actifs&col=etat,entree")).text();
    expect(texte.replace("\uFEFF", "").split("\r\n")[0]).toBe("Apporteur;Dénomination;État;Entrée");
    expect(texte).not.toContain("12,50");
  });

  it("jamais mis en cache, et introuvable hors de la console", async () => {
    expect((await appeler()).headers.get("cache-control")).toBe("private, no-store");
    h.horsConsole = new Response("not found", { status: 404 });
    expect((await appeler()).status).toBe(404);
    expect(h.journal).toHaveBeenCalledTimes(1);
  });

  it("journal en panne : aucun fichier ne part", async () => {
    h.journal.mockRejectedValueOnce(new Error("panne"));
    await expect(appeler()).rejects.toThrow("panne");
  });
});
