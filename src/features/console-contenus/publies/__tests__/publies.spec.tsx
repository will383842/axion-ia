// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  count: vi.fn(),
  visites: vi.fn(),
  findMany: vi.fn(),
  jobs: vi.fn(),
  campagne: vi.fn(),
}));
vi.mock("@/server/seo-pilotage/sources-site/plausible", () => ({
  LIMITE_LIGNES_PLAUSIBLE: 1000,
  configPlausible: () => ({ api: "https://mesure.test", cle: "c", site: "s" }),
  interrogerPlausible: mocks.visites,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      count: mocks.count,
      findMany: mocks.findMany,
    },
    contentGenJob: { findMany: mocks.jobs },
    coverageCampaign: { findUnique: mocks.campagne },
  },
}));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import PagePublies from "../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/publies/page";
import { lireFiltre, lirePage, lirePublies } from "../lire-publies";
import { aujourdhuiParis, debutSemaineLundi } from "../../contrat";
import { periodesDeComparaison, viderCacheVisites } from "../visites";

const P = "pfx-essai";
const ART = (id: string, extra: object = {}) => ({
  id,
  publishedAt: new Date("2026-12-18T10:00:00Z"),
  isNews: false,
  generatedByJobId: null,
  translations: [{ title: `Titre ${id}`, slug: `slug-${id}` }],
  ...extra,
});

/** Visites par adresse : le mois en cours, puis le mois précédent. */
function mesurer(mois: Record<string, number>, avant: Record<string, number> = {}) {
  const courant = aujourdhuiParis(new Date()).slice(0, 7);
  mocks.visites.mockImplementation(async (_c: unknown, corps: { date_range: string[] }) =>
    Object.entries(corps.date_range[0]!.startsWith(courant) ? mois : avant).map(([p, n]) => ({
      dimensions: [p],
      metrics: [n],
    })),
  );
}

function brancher(articles: object[], total = articles.length) {
  mocks.count.mockResolvedValue(total);
  mocks.jobs.mockResolvedValue([]);
  mocks.findMany.mockResolvedValue(articles);
}

async function rendre(sp: Record<string, string> = {}) {
  render(
    await PagePublies({
      params: Promise.resolve({ adminPrefix: P }),
      searchParams: Promise.resolve(sp),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  viderCacheVisites();
  mesurer({});
});

describe("lecture des paramètres", () => {
  it("page invalide → 1 ; filtre inconnu → tout", () => {
    for (const v of [undefined, "0", "-2", "abc", "1.5", ""]) expect(lirePage(v)).toBe(1);
    expect(lirePage("3")).toBe(3);
    expect(lireFiltre("nimporte")).toBe("tout");
    expect(lireFiltre("ville")).toBe("ville");
  });
  it("lundi de Paris (dimanche soir UTC = déjà lundi à Paris)", () => {
    const lundi = (d: string) => debutSemaineLundi(aujourdhuiParis(new Date(d)));
    expect(lundi("2026-12-20T12:00:00Z")).toBe("2026-12-14");
    expect(lundi("2026-12-20T23:30:00Z")).toBe("2026-12-21");
  });
});

describe("page Publiés", () => {
  it("encarts, tableau, lien de chaque ligne", async () => {
    brancher([ART("a1"), ART("a2", { isNews: true })], 2);
    // Date fixée : le 1er du mois, il n'y a pas de comparaison.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
    mesurer(
      { "/fr/blog/slug-a1": 1200, "/fr/actualites/slug-a2/": 34, "/fr/blog/autre": 999 },
      { "/fr/blog/slug-a1": 1000 },
    );
    await rendre();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("articles en ligne")).toBeTruthy();
    expect(screen.getByText("visites d'articles ce mois-ci")).toBeTruthy();
    expect(screen.getByText("bientôt")).toBeTruthy();
    // Seules les adresses des articles en ligne comptent.
    expect(screen.getByText(/^1\s234$/, { selector: ".cc-gros" })).toBeTruthy();
    expect(screen.getByText(/^\+23 % par rapport à /)).toBeTruthy();
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").length).toBe(5);
    expect(within(table).getByText("34")).toBeTruthy();
    const liens = within(table).getAllByRole("link");
    expect(liens.map((a) => a.getAttribute("href"))).toEqual([
      `/fr/${P}/contenus/article/a-a1`,
      `/fr/${P}/contenus/article/a-a2`,
    ]);
    expect(within(table).getByText("Actualité")).toBeTruthy();
    vi.useRealTimers();
  });

  it("mesure en panne : un tiret, jamais un faux zéro", async () => {
    brancher([ART("a1")]);
    mocks.visites.mockRejectedValue(new Error("http_500"));
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    await rendre();
    expect(screen.getByText("indisponibles pour le moment")).toBeTruthy();
    const table = screen.getByRole("table");
    expect(within(table).getByTitle("Visites indisponibles")).toBeTruthy();
    expect(within(table).queryByText("0")).toBeNull();
    erreur.mockRestore();
  });

  it("mesure lue, article sans visite : un vrai zéro, sans comparaison", async () => {
    brancher([ART("a1")]);
    await rendre();
    expect(within(screen.getByRole("table")).getByText("0")).toBeTruthy();
    expect(screen.getByText(/^pas de comparaison avec /)).toBeTruthy();
  });

  it("au-delà de 1 000 lignes, la suite est demandée ; lecture gardée 10 minutes", async () => {
    brancher([ART("a1")]);
    mocks.visites.mockImplementation(
      async (_c: unknown, corps: { pagination: { offset: number } }) =>
        corps.pagination.offset === 0
          ? Array.from({ length: 1000 }, (_, i) => ({
              dimensions: [`/fr/blog/x${i}`],
              metrics: [1],
            }))
          : [{ dimensions: ["/fr/blog/slug-a1"], metrics: [7] }],
    );
    const maintenant = new Date("2026-12-20T12:00:00Z");
    const d = await lirePublies("tout", 1, maintenant);
    expect(d.visites).toBe(7);
    const appels = mocks.visites.mock.calls.length;
    await lirePublies("tout", 1, maintenant);
    expect(mocks.visites.mock.calls.length).toBe(appels);
  });

  it("jusqu'à la VEILLE des deux côtés, même durée", () => {
    expect(periodesDeComparaison("2026-12-20")).toEqual({
      mois: ["2026-12-01", "2026-12-20"],
      compare: ["2026-12-01", "2026-12-19"],
      precedent: ["2026-11-01", "2026-11-19"],
    });
    expect(periodesDeComparaison("2027-03-31")).toEqual({
      mois: ["2027-03-01", "2027-03-31"],
      compare: ["2027-03-01", "2027-03-28"],
      precedent: ["2027-02-01", "2027-02-28"],
    });
    expect(periodesDeComparaison("2027-01-05").precedent).toEqual(["2026-12-01", "2026-12-04"]);
  });

  it("le 1er du mois : pas de comparaison", async () => {
    expect(periodesDeComparaison("2027-01-01")).toEqual({
      mois: ["2027-01-01", "2027-01-01"],
      compare: null,
      precedent: null,
    });
    brancher([ART("a1")]);
    mocks.visites.mockResolvedValue([{ dimensions: ["/fr/blog/slug-a1"], metrics: [7] }]);
    const d = await lirePublies("tout", 1, new Date("2027-01-01T12:00:00Z"));
    expect(d.visites).toBe(7);
    expect(d.evolution).toBeNull();
    expect(mocks.visites).toHaveBeenCalledTimes(1);
  });

  it("« Retirés » : les articles archivés, les chiffres restent ceux du site", async () => {
    brancher([ART("a9")], 3);
    await rendre({ filtre: "retires" });
    expect(mocks.findMany.mock.calls.some((c) => c[0].where.status === "archived")).toBe(true);
    expect(screen.getByRole("link", { name: "Retirés" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("table", { name: /Articles retirés du site/ })).toBeTruthy();
    expect(screen.getByText("articles en ligne")).toBeTruthy();
  });

  it("aucun article retiré", async () => {
    brancher([], 0);
    await rendre({ filtre: "retires" });
    expect(screen.getByText("Aucun article retiré.")).toBeTruthy();
  });

  it("filtre par famille", async () => {
    brancher([ART("a1"), ART("a2", { isNews: true })]);
    await rendre({ filtre: "actualite" });
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("link")).toHaveLength(1);
    expect(within(table).getByText("Titre a2")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Actualité" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("pagination : 50 lignes, page invalide → 1, adresses conservant le filtre", async () => {
    brancher([ART("a1")], 120);
    await rendre({ page: "zzz" });
    expect(mocks.findMany.mock.calls.some((c) => c[0].skip === 0 && c[0].take === 50)).toBe(true);
    expect(screen.getByText("Page 1 sur 3")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Page suivante" }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/publies?page=2`,
    );
    expect(screen.queryByRole("link", { name: "Page précédente" })).toBeNull();
  });

  it("état vide", async () => {
    brancher([], 0);
    await rendre();
    expect(screen.getByText("Aucun article publié pour ce filtre")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("base factice : ne plante pas", async () => {
    mocks.count.mockRejectedValue(new Error("stub"));
    mocks.findMany.mockRejectedValue(new Error("stub"));
    const d = await lirePublies("tout", 1, new Date());
    expect(d.lignes).toEqual([]);
    expect(d.indisponible).toBe(true);
    await rendre();
    expect(screen.getByText(/Lecture impossible pour le moment/)).toBeTruthy();
    expect(screen.queryByText("articles en ligne")).toBeNull();
  });

  it("la panne de contentGenJob.findMany remonte : indisponible", async () => {
    brancher([ART("a1", { generatedByJobId: "job1" })]);
    mocks.jobs.mockRejectedValue(new Error("panne jobs"));
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    const d = await lirePublies("tout", 1, new Date());
    expect(d.indisponible).toBe(true);
    expect(d.lignes).toEqual([]);
    expect(erreur).toHaveBeenCalled();
    erreur.mockRestore();
  });

  it("filtre : message quand la fenêtre de 1 000 est pleine", async () => {
    brancher(Array.from({ length: 1000 }, (_, i) => ART(`x${i}`, { isNews: true })));
    await rendre({ filtre: "actualite" });
    expect(screen.getByText("Résultats limités aux 1 000 plus récents.")).toBeTruthy();
  });
});

describe("filtre par campagne", () => {
  const CID = "cm1234567890abcdefghijklm";
  const wheres = () =>
    [...mocks.count.mock.calls, ...mocks.findMany.mock.calls].map((c) => c[0].where);

  function campagneAvec(jobs: string[], articles: object[], total = articles.length) {
    brancher(articles, total);
    mocks.campagne.mockResolvedValue({ name: "Guides BTP" });
    mocks.jobs.mockImplementation(async (a: { where: { campaignId?: string } }) =>
      a.where.campaignId ? jobs.map((id) => ({ id })) : [],
    );
  }

  it("chiffres, total et liste portent tous sur la campagne ; bandeau et retour", async () => {
    campagneAvec(["j1", "j2"], [ART("a1", { generatedByJobId: "j1" })]);
    await rendre({ campagne: CID });
    expect(mocks.jobs).toHaveBeenCalledWith(
      expect.objectContaining({ where: { campaignId: CID }, select: { id: true } }),
    );
    expect(wheres().length).toBeGreaterThanOrEqual(4);
    for (const w of wheres()) expect(w.generatedByJobId).toEqual({ in: ["j1", "j2"] });
    expect(screen.getByText("Articles de la campagne « Guides BTP ».")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Voir tous les articles publiés" }).getAttribute("href"),
    ).toBe(`/fr/${P}/contenus/publies`);
  });

  it("zéro travail = zéro article, jamais tout le site", async () => {
    campagneAvec([], [], 0);
    await rendre({ campagne: CID });
    for (const w of wheres()) expect(w.generatedByJobId).toEqual({ in: [] });
    expect(screen.getByText("Aucun article de cette campagne n'est encore en ligne.")).toBeTruthy();
  });

  it("filtres et pagination gardent la campagne", async () => {
    campagneAvec(["j1"], [ART("a1")], 120);
    await rendre({ campagne: CID });
    expect(screen.getByRole("link", { name: "Page suivante" }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/publies?page=2&campagne=${CID}`,
    );
    expect(screen.getByRole("link", { name: "Actualité" }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/publies?filtre=actualite&campagne=${CID}`,
    );
  });

  it("campagne inconnue : alerte et liste vide", async () => {
    campagneAvec([], [ART("a1")]);
    mocks.campagne.mockResolvedValue(null);
    await rendre({ campagne: CID });
    expect(screen.getByRole("alert").textContent).toContain("Cette campagne n'existe plus.");
    expect(screen.queryByRole("table")).toBeNull();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("identifiant mal formé : refusé sans lecture, jamais « tout »", async () => {
    campagneAvec([], [ART("a1")]);
    await rendre({ campagne: "../x" });
    expect(screen.getByRole("alert").textContent).toContain("Cette campagne n'existe plus.");
    expect(mocks.campagne).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
