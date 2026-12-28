// « Mes statistiques » : accès, sélecteur de période, chiffres sans pourcentage ni « 0 € ».
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  vue: null as unknown,
  commissions: true,
  challenges: true,
  lire: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: (...a: unknown[]) => {
    h.lire(...a);
    return h.vue;
  },
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import type { StatsEspaceVue } from "@/features/apporteurs-reseau/stats-espace";

import Page, { generateMetadata } from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BASE = `/apporteur/dossier/${ID}/jeton-valide`;

const params = (id = ID, mois?: string) => ({
  params: Promise.resolve({ id, jeton: "jeton-valide" }),
  searchParams: Promise.resolve(mois === undefined ? {} : { mois }),
});
const rendre = async (id = ID, mois?: string) => renderToStaticMarkup(await Page(params(id, mois)));
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const vide: StatsEspaceVue = {
  periode: 6,
  mois: [
    { cle: "2026-09", libelle: "sept.", verseCents: 0, declarees: 0 },
    { cle: "2026-10", libelle: "oct.", verseCents: 0, declarees: 0 },
    { cle: "2026-11", libelle: "nov.", verseCents: 0, declarees: 0 },
  ],
  entonnoir: { declarees: 0, validees: 0, reglees: 0, versees: 0 },
  parType: [],
  verseCentsPeriode: 0,
  verseBrutCentsPeriode: 0,
  reprisesCentsPeriode: 0,
  maxVerseCents: 0,
  maxDeclarees: 0,
  tronque: false,
  vide: true,
};

const riche: StatsEspaceVue = {
  periode: 3,
  mois: [
    { cle: "2026-09", libelle: "sept.", verseCents: 0, declarees: 2 },
    { cle: "2026-10", libelle: "oct.", verseCents: 50_000, declarees: 1 },
    { cle: "2026-11", libelle: "nov.", verseCents: 0, declarees: 0 },
  ],
  entonnoir: { declarees: 3, validees: 2, reglees: 1, versees: 1 },
  parType: [{ libelle: "Formation", cents: 50_000, nombre: 1 }],
  verseCentsPeriode: 50_000,
  verseBrutCentsPeriode: 50_000,
  reprisesCentsPeriode: 0,
  maxVerseCents: 50_000,
  maxDeclarees: 2,
  tronque: false,
  vide: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  h.dossier = { id: ID, statut: "signe", prenom: "Marie", restreint: false };
  h.commissions = true;
  h.challenges = true;
  h.vue = vide;
});

describe("accès", () => {
  it("noindex", async () => {
    const m = await generateMetadata({ params: Promise.resolve({ id: "x", jeton: "j" }) });
    expect(m.robots).toMatchObject({ index: false, follow: false, nocache: true });
    expect(m.title).toBe("Mes statistiques — Axion-IA.com");
  });

  it.each([
    ["interrupteur éteint", () => (h.commissions = false)],
    ["lien invalide", () => (h.dossier = null)],
    ["mode restreint", () => (h.dossier = { ...(h.dossier as object), restreint: true })],
    [
      "dossier non signé",
      () => (h.dossier = { ...(h.dossier as object), statut: "dossier_en_cours" }),
    ],
  ])("%s : 404", async (_n, regler) => {
    regler();
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.lire).not.toHaveBeenCalled();
  });

  it("lien d'exemple : écran d'exemple, jamais un 404, sans lire la base", async () => {
    h.dossier = null;
    const html = await rendre(ID_DOSSIER_EXEMPLE);
    expect(texte(html)).toContain("lien d'exemple");
    expect(h.lire).not.toHaveBeenCalled();
  });

  it("lit l'identifiant du dossier, pas celui de l'adresse", async () => {
    await rendre("AUTRE-ID-DANS-L-ADRESSE");
    expect(h.lire).toHaveBeenCalledWith(ID, expect.any(Date), 6);
  });
});

describe("sélecteur de période", () => {
  it("le mois demandé porte aria-current et le fond mocha", async () => {
    const html = await rendre(ID, "12");
    const lien = new RegExp(`<a[^>]*href="${BASE}/stats\\?mois=12"[^>]*>`).exec(html);
    expect(lien?.[0]).toContain('aria-current="true"');
    expect(lien?.[0]).toContain("bg-mocha");
    expect(h.lire).toHaveBeenLastCalledWith(ID, expect.any(Date), 12);
  });

  it("sans paramètre, six mois est la période active", async () => {
    const html = await rendre();
    const lien = new RegExp(`<a[^>]*href="${BASE}/stats\\?mois=6"[^>]*>`).exec(html);
    expect(lien?.[0]).toContain('aria-current="true"');
    expect(html).toContain(`${BASE}/stats?mois=3`);
    expect(html).toContain(`${BASE}/stats?mois=12`);
  });
});

describe("rendu", () => {
  it("montre les chiffres et les libellés de l'entonnoir", async () => {
    h.vue = riche;
    const t = texte(await rendre());
    expect(t).toContain("Versé sur la période");
    expect(t).toContain("500,00 €");
    expect(t).toContain("Entreprises déclarées");
    expect(t).toContain("Entreprises validées");
    expect(t).toContain("Clients ayant réglé");
    expect(t).toContain("Validées (rendez-vous tenu)");
    expect(t).toContain("Formation — 500,00 € · 1");
    expect(t).toContain("Seulement vos propres chiffres");
  });

  it("n'affiche ni pourcentage, ni « 0 € »", async () => {
    h.vue = riche;
    const t = texte(await rendre());
    expect(t).not.toContain("%");
    expect(t).not.toMatch(/(?<!\d)0,00 €|\b0 €/);
  });

  it("un montant nul se dit avec un tiret, jamais « 0 € »", async () => {
    h.vue = { ...riche, verseCentsPeriode: 0, parType: [] };
    const t = texte(await rendre());
    expect(t).toContain("—");
    expect(t).not.toMatch(/(?<!\d)0,00 €|\b0 €/);
  });

  it("état vide : une phrase et le lien vers les entreprises", async () => {
    const html = await rendre();
    const t = texte(html);
    expect(t).toContain("Pas encore de chiffres sur cette période.");
    expect(html).toContain(`${BASE}/entreprises`);
    expect(t).not.toMatch(/(?<!\d)0,00 €|\b0 €/);
  });

  it("données tronquées : la phrase de borne s'ajoute", async () => {
    h.vue = { ...riche, tronque: true };
    expect(texte(await rendre())).toContain("Seules les données les plus récentes sont affichées.");
  });

  it("un seul h1", async () => {
    h.vue = riche;
    const html = await rendre();
    expect(html.match(/<h1/g)?.length ?? 0).toBe(1);
  });
});
