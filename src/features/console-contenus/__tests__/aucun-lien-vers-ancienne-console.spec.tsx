// Essai de garde : plus aucune porte de la console contenus, de la cloche ni du bandeau ne mène à
// l'ancien dessin. Trois contrôles : la source, le rendu, les alertes.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const P = "pfx-essai";
const RACINE_V2 = `/fr/${P}/contenus`;

const m = vi.hoisted(() => ({
  alertes: [] as Array<{ key: string; value: unknown }>,
  bannieres: [] as Array<{ budget: string; niveau: string; message: string; ecran: string }>,
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "super_admin" } }) }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  usePathname: () => "/",
  useRouter: () => ({}),
}));
vi.mock("next/cache", () => ({
  revalidatePath: () => undefined,
  unstable_cache: (f: unknown) => f,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenConfig: { findMany: async () => m.alertes },
    keyword: { count: async () => 3 },
    imageAsset: { count: async () => 3 },
    knowledgeEntry: { count: async () => 3 },
  },
}));
vi.mock("@/server/content-gen/alertes-budget-lecture", () => ({
  lireBannieresBudget: async () => m.bannieres,
}));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  rafraichirCompteurs: () => undefined,
}));
vi.mock("@/features/console-contenus/campagne/campagne.css", () => ({}));
vi.mock("@/features/console-contenus/campagnes/campagnes.css", () => ({}));
vi.mock("@/features/console-contenus/campagnes/titres.css", () => ({}));
vi.mock("@/features/console-contenus/reglages/reglages.css", () => ({}));
vi.mock("@/features/console-contenus/fiche/fiche.css", () => ({}));
vi.mock("@/features/console-contenus/campagnes/lire-stats", () => ({
  lireStatsCampagnes: async () =>
    new Map([["c1", { depenseUsd: 3, echecs: 2, bloques: 1, annules: 0, aRelire: 1 }]]),
}));
vi.mock("@/features/console-contenus/campagnes/lire-lancer", () => ({
  lireLancement: async () => ({ ok: false, message: "" }),
}));
vi.mock("@/features/console-contenus/campagne/lire-articles", () => ({
  lireArticlesCampagne: async () => ({
    total: 2,
    page: 1,
    pages: 2,
    lignes: [
      { cle: "a-art1", titre: "Mon guide", sorte: "Guide", etat: "Publié" },
      { cle: "j-job2", titre: null, sorte: "Guide", etat: "En file d'attente" },
    ],
  }),
}));
const CAMPAGNE = {
  id: "c1",
  name: "Villes de Bretagne",
  status: "running",
  scope: "national",
  villeScopeMode: "global_queue",
  nbVillesChoisies: 0,
  nbVillesAncrees: 0,
  anchorVilleSlugs: [],
  anchorDepartementCodes: [],
  anchorRegionSlugs: [],
  typeDistribution: { blog_article: 100 },
  audienceMix: { default: 100 },
  searchIntentMix: null,
  durationMode: "fixed",
  totalTargetCount: 10,
  publishedCount: 4,
  createdAt: new Date("2026-12-01T10:00:00Z"),
  startDate: null,
  startedAt: null,
  endDate: null,
  completedAt: null,
  archivedAt: null,
};
vi.mock("@/server/actions/content-gen/coverage", () => ({
  getCampaign: async () => CAMPAGNE,
  listCampaigns: async () => ({ rows: [] }),
  archiveCampaign: async () => undefined,
  unarchiveCampaign: async () => undefined,
  cancelCampaign: async () => undefined,
  deleteCampaignPermanently: async () => undefined,
  incrementCampaignTarget: async () => undefined,
  scheduleCampaign: async () => undefined,
  pauseCampaign: async () => undefined,
  resumeCampaign: async () => undefined,
  launchCampaign: async () => undefined,
}));
vi.mock("@/server/actions/content-gen/campaign-wizard", () => ({
  createCampaignFromWizard: async () => ({ ok: false, message: "" }),
}));
vi.mock("@/server/content-gen/campaigns/ajout", () => ({ lireAjout: async () => null }));
vi.mock("@/server/content-gen/campaigns/lancement", () => ({
  controlerSousVerrou: async () => null,
}));
vi.mock("@/server/actions/content-gen/kill-switch", () => ({
  getKillSwitch: async () => ({ active: false }),
  activateKillSwitch: async () => ({ ok: true }),
  deactivateKillSwitch: async () => ({ ok: true }),
}));
vi.mock("@/server/actions/content-gen/plan-365", () => ({ getParJourPlan365: async () => 2 }));
vi.mock("@/server/actions/content-gen/rss-sources", () => ({
  listRssSourcesFromDb: async () => [{}],
}));
vi.mock("@/server/actions/content-gen/plan-2027-console", () => ({
  getEcranPlan2027: async () => null,
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: async () => [],
}));
vi.mock("@/server/actions/content-gen/geo", () => ({
  getCostsStats: async () => ({ totalMonthUsd: 1, providers: [] }),
}));
vi.mock("@/server/actions/content-gen/banned-phrases", () => ({
  listBannedPhrases: async () => [{}],
}));
vi.mock("@/features/console-contenus/fiche/lire-fiche", () => ({
  lireFiche: async () => ({
    genre: "r",
    titre: "Article retiré",
    famille: "guide",
  }),
}));
vi.mock("@/features/console-contenus/fiche/lire-gestes", () => ({ lireGestes: async () => null }));
vi.mock("@/features/console-contenus/fiche/actions", () => ({}));
vi.mock("@/features/console-contenus/fiche/actions-article", () => ({}));

import ContentGenLayout from "../../../app/[locale]/(admin)/[adminPrefix]/content-gen/layout";
import PageFiche from "../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/article/[cle]/page";
import PageCampagne from "../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/campagnes/[id]/page";
import PageReglages from "../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/page";
import { Cartes, type Campagne } from "../campagnes/Cartes";

const RACINE = process.cwd();

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    if (nom === "__tests__") return [];
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.tsx?$/.test(nom) ? [chemin] : [];
  });
}

/** Retire les commentaires et les noms de modules `"@/…"`, qui ne sont pas des adresses. */
function sansCommentairesNiModules(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1")
    .replace(/["']@\/[^"']*["']/g, '""');
}

const liens = (html: string): string[] =>
  [...html.matchAll(/href="([^"]*)"/g)].map((x) => x[1]!.replaceAll("&amp;", "&"));

/** Liens internes qui sortent de la console contenus. */
const horsConsole = (html: string, permis: readonly string[] = []): string[] =>
  liens(html).filter(
    (h) =>
      h.startsWith("/") &&
      !(h === RACINE_V2 || (/^[/?#]/.test(h.slice(RACINE_V2.length)) && h.startsWith(RACINE_V2))) &&
      !permis.includes(h),
  );

describe("garde : la source de la console contenus", () => {
  const tous = ["src/app/[locale]/(console-contenus)", "src/features/console-contenus"].flatMap(
    (d) => fichiers(join(RACINE, d)),
  );

  it("aucune adresse de l'ancien générateur", () => {
    expect(tous.length).toBeGreaterThan(40);
    const fautifs = tous.filter((f) =>
      /\/content-gen(\/|["'`?#]|$)|lien(Nouvelle)?CampagneAxion/m.test(
        sansCommentairesNiModules(readFileSync(f, "utf8")),
      ),
    );
    expect(fautifs).toEqual([]);
  });

  it("aucune adresse vers les anciens écrans Connaissances ou Banque d'images", () => {
    const fautifs = tous.filter((f) =>
      /(\}|["'`]|\/fr\/[^"'`/\s]+)\/(connaissances|image-bank)(?![A-Za-z0-9_.-])/.test(
        sansCommentairesNiModules(readFileSync(f, "utf8")),
      ),
    );
    expect(fautifs).toEqual([]);
  });

  it("le retour vers la console Axion-IA.com ne sert qu'au menu", () => {
    const fautifs = tous.filter(
      (f) =>
        !/[\\/](liens\.ts|contrat\.ts|Menu\.tsx)$/.test(f) &&
        /lienConsoleAxion/.test(sansCommentairesNiModules(readFileSync(f, "utf8"))),
    );
    expect(fautifs).toEqual([]);
  });
});

describe("garde : les liens rendus restent dans la console contenus", () => {
  const params = Promise.resolve({ adminPrefix: P });

  it("cartes des campagnes", () => {
    const html = renderToStaticMarkup(
      <Cartes
        campagnes={[
          CAMPAGNE as unknown as Campagne,
          { ...CAMPAGNE, id: "c2", status: "draft" } as unknown as Campagne,
          { ...CAMPAGNE, id: "c3", status: "completed" } as unknown as Campagne,
        ]}
        adminPrefix={P}
        ecriture
        maintenant={new Date("2026-12-31T12:00:00Z")}
        stats={null}
      />,
    );
    expect(liens(html).length).toBeGreaterThan(0);
    expect(horsConsole(html)).toEqual([]);
  });

  it("réglages", async () => {
    const html = renderToStaticMarkup(await PageReglages({ params }));
    expect(liens(html).length).toBeGreaterThanOrEqual(6);
    // Seule sortie admise : le bloc « Écrans techniques » (gestes non repris), liste fermée.
    const techniques = [
      "publications",
      "publications-status",
      "hero-images",
      "rss/import",
      "coverage/presets",
    ].map((e) => `/fr/${P}/content-gen/${e}?ancien=1`);
    expect(horsConsole(html)).toEqual(techniques);
  });

  it("fiche d'une campagne", async () => {
    const html = renderToStaticMarkup(
      await PageCampagne({ params: Promise.resolve({ adminPrefix: P, id: "c1" }) }),
    );
    expect(liens(html).length).toBeGreaterThan(0);
    expect(horsConsole(html)).toEqual([]);
  });

  it("fiche d'un article", async () => {
    const html = renderToStaticMarkup(
      await PageFiche({ params: Promise.resolve({ adminPrefix: P, cle: "a-art1" }) }),
    );
    expect(liens(html).length).toBeGreaterThan(0);
    expect(horsConsole(html)).toEqual([]);
  });
});

describe("garde : le bandeau du générateur et la cloche", () => {
  async function bandeau(): Promise<string> {
    return renderToStaticMarkup(
      await ContentGenLayout({
        children: <p>page</p>,
        params: Promise.resolve({ locale: "fr", adminPrefix: P }),
      }),
    );
  }

  it("fil d'Ariane, « Nouvelle campagne » et alertes mènent à la console contenus", async () => {
    m.alertes = [
      { key: "cost_cap_80_active", value: { active: true, pct: 85, provider: "x" } },
      { key: "alert_pipeline_stall", value: { active: true, message: "à l'arrêt" } },
    ];
    m.bannieres = [
      { budget: "jour_generateur", niveau: "bloque", message: "jour", ecran: "settings/policies" },
      { budget: "registre_depenses", niveau: "bloque", message: "registre", ecran: "costs" },
    ];
    const html = await bandeau();
    expect(liens(html).length).toBeGreaterThanOrEqual(6);
    expect(horsConsole(html)).toEqual([]);
  });

  it("anomalies : « En panne » pour la chaîne arrêtée seulement, la qualité sinon", async () => {
    const enPanne = `/fr/${P}/contenus/relire#en-panne`;
    const qualite = `/fr/${P}/content-gen/quality`;
    m.bannieres = [];
    for (const [cles, attendus] of [
      [["alert_quality_drop"], [qualite]],
      [["alert_reject_spike"], [qualite]],
      [["alert_pipeline_stall"], [enPanne]],
      [
        ["alert_pipeline_stall", "alert_quality_drop"],
        [enPanne, qualite],
      ],
    ] as const) {
      m.alertes = cles.map((key) => ({ key, value: { active: true, message: key } }));
      const vus = liens(await bandeau()).filter((h) => h === enPanne || h === qualite);
      expect(vus, cles.join(",")).toEqual(attendus);
    }
  });

  it("les deux budgets sans page dans la console contenus gardent leur écran", async () => {
    m.alertes = [];
    m.bannieres = [
      { budget: "blog_mois", niveau: "bloque", message: "mois", ecran: "settings/providers" },
      {
        budget: "boucle_qualite_mois",
        niveau: "bloque",
        message: "boucle",
        ecran: "settings/quality-loop",
      },
    ];
    expect(horsConsole(await bandeau())).toEqual([
      `/fr/${P}/content-gen/settings/providers`,
      `/fr/${P}/content-gen/settings/quality-loop`,
    ]);
  });

  it("les liens de la cloche mènent à la console contenus", () => {
    const source = readFileSync(
      join(RACINE, "src/app/[locale]/(admin)/[adminPrefix]/layout.tsx"),
      "utf8",
    );
    const bloc = source.slice(
      source.indexOf("// Build notification items"),
      source.indexOf("// Sort: destructive first"),
    );
    const hrefs = [...bloc.matchAll(/href: (.+),$/gm)].map((x) => x[1]!);
    expect(hrefs).toHaveLength(3);
    for (const h of hrefs) expect(h).toMatch(/^lien(Console|Reglage)\(adminPrefix, /);
  });
});
