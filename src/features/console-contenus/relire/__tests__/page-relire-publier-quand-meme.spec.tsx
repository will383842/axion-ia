// @vitest-environment jsdom
// La vraie page « À relire » vue par un super_admin : problèmes calculés côté serveur (lectures
// groupées), Liste et Bloques, quarantaine, et libellés.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin",
  jobs: [] as Array<Record<string, unknown>>,
  quarantaine: [] as Array<Record<string, unknown>>,
  dementis: [] as Array<{
    claim: string;
    article: { id: string; generatedByJobId: string };
  }>,
  adresses: [] as string[],
  panne: false,
  lectures: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      findMany: async (a: { where: { status: unknown } }) =>
        a.where.status === "needs_review" ? h.jobs : h.quarantaine,
    },
    factCheckClaim: {
      findMany: async () => {
        h.lectures("faits");
        if (h.panne) throw new Error("base");
        return h.dementis;
      },
    },
    articleTranslation: {
      findMany: async () => {
        h.lectures("adresses");
        return h.adresses.map((slug) => ({ slug }));
      },
    },
    articleSlugHistory: { findMany: async () => [] },
    article: { findMany: async () => [] },
  },
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: h.role } }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/server/content-gen/config-store", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/config-store")>()),
  readContentGenConfigDirect: async (_k: string, d: unknown) => d,
}));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
  compterARelire: async () => h.jobs.length,
  rafraichirCompteurs: vi.fn(),
}));
vi.mock("../actions", () => ({
  approuverDepuisConsole: vi.fn(),
  demanderModifsDepuisConsole: vi.fn(),
  ecarterDepuisConsole: vi.fn(),
  approuverEnForcantDepuisConsole: vi.fn(),
}));
vi.mock("@/components/admin/content-gen/SubmitButton", () => ({
  SubmitButton: ({ children }: { children: React.ReactNode }) => (
    <button type="submit">{children}</button>
  ),
}));
vi.mock("@/components/admin/ui/ConfirmSubmitButton", () => ({
  ConfirmSubmitButton: ({ children }: { children: React.ReactNode }) => (
    <button type="submit">{children}</button>
  ),
}));

import PageARelire from "@/app/[locale]/(console-contenus)/[adminPrefix]/contenus/relire/page";
import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import { ApprouverQuandMeme } from "../ApprouverQuandMeme";
import { enPhrases, problemesAvantPublication } from "../points-en-doute";

function job(id: string, note: number, status = "needs_review") {
  return {
    id: `job${id}`,
    createdAt: new Date("2026-12-20T09:00:00Z"),
    completedAt: null,
    contentType: "blog_from_title",
    anchorVilleSlug: null,
    qualityScore: note,
    outputJsonRaw: { title: `T${id}`, slug: `adresse-${id}`, bodyHtml: `<p>Corps ${id}.</p>` },
    campaign: null,
    reviewQueue: { id: `r${id}`, status: "pending" },
    errorMessage: null,
    inputPayload: null,
    status,
    outputBlogPostId: null,
  };
}

const rendre = async () =>
  renderToStaticMarkup(
    await PageARelire({
      params: Promise.resolve({ adminPrefix: "px" }),
      searchParams: Promise.resolve({}),
    }),
  );

/** Le HTML d'une seule fiche. */
const fiche = (html: string, id: string) => {
  const debut = html.indexOf(`id="fiche-r${id}"`);
  expect(debut).toBeGreaterThan(-1);
  const suite = html.indexOf('id="fiche-r', debut + 1);
  return html.slice(debut, suite < 0 ? undefined : suite);
};

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "super_admin";
  h.panne = false;
  h.jobs = [job("1", 90), job("2", 30)];
  h.quarantaine = [job("3", 90, "quarantined_critical")];
  h.dementis = [{ claim: "Le marché a doublé.", article: { id: "a", generatedByJobId: "job1" } }];
  h.adresses = ["adresse-2"];
});

describe("page « À relire », super_admin", () => {
  it("fait démenti avant la case, adresse prise annoncée, chacun sur sa fiche", async () => {
    const html = await rendre();
    const liste = fiche(html, "1");
    expect(liste.indexOf("Le marché a doublé.")).toBeGreaterThan(-1);
    expect(liste.indexOf("Le marché a doublé.")).toBeLessThan(liste.indexOf('type="checkbox"'));
    const bloquee = fiche(html, "2");
    expect(bloquee).toContain("adresse numérotée : « adresse-2 »");
    expect(bloquee).not.toContain("Le marché a doublé.");
    expect(liste).not.toContain("adresse numérotée");
  });

  it("Liste et Bloques proposent « Publier quand même » avec l'empreinte du texte", async () => {
    const html = await rendre();
    for (const [id, j] of [
      ["1", h.jobs[0]!],
      ["2", h.jobs[1]!],
      ["3", h.quarantaine[0]!],
    ] as const) {
      const bloc = fiche(html, id);
      expect(bloc).toContain("Publier quand même</button>");
      expect(bloc).toContain('name="derogation"');
      expect(bloc).toContain(`value="${empreinteSortie(j.outputJsonRaw)}"`);
      expect(bloc).toContain("La publication peut attendre le lendemain");
    }
    expect(html.indexOf('id="bloques"')).toBeLessThan(html.indexOf('id="fiche-r3"'));
    expect(fiche(html, "3")).toContain("rejeté par le contrôle qualité");
  });

  it("une seule lecture par sujet pour toute la page", async () => {
    await rendre();
    expect(h.lectures.mock.calls.map((c) => c[0]).sort()).toEqual(["adresses", "faits"]);
  });

  it("lecture en panne : « Contrôle impossible à lire », jamais « Aucun problème »", async () => {
    h.panne = true;
    h.adresses = [];
    const bloc = fiche(await rendre(), "1");
    expect(bloc).toContain("Contrôle impossible à lire : faits démentis");
    expect(bloc).not.toContain("Aucun problème relevé");
  });

  it("autre rôle : ni quarantaine, ni dérogation, ni lecture des problèmes", async () => {
    h.role = "admin";
    const html = await rendre();
    expect(html).not.toContain('id="fiche-r3"');
    expect(html).not.toContain('name="derogation"');
    expect(h.lectures).not.toHaveBeenCalled();
  });
});

describe("textes", () => {
  it("problèmes non calculés : « Contrôle impossible à lire »", () => {
    const html = renderToStaticMarkup(
      <ApprouverQuandMeme fiche={{ reviewId: "r", titre: "T", empreinte: null }} superAdmin />,
    );
    expect(html).toContain("Contrôle impossible à lire");
    expect(html).not.toContain("Aucun problème relevé");
  });

  it("codes internes en français, avec le passage cité", () => {
    const phrases = enPhrases(
      problemesAvantPublication("blog_from_title", {
        title: "T",
        bodyHtml: "<p>x</p>",
        bodyText: "x",
        doctrineHardFaults: [
          "depuis-2023",
          "formule-refusee:chez vous",
          "tva-non-facturee",
          "prix-barre",
          "texte-admin",
          "ancrage-local",
        ].map((pattern) => ({ pattern, reason: `Lu « passage ${pattern.length} »` })),
      }),
    ).join("\n");
    for (const attendu of [
      "Date de création",
      "Formule refusée « chez vous »",
      "TVA annoncée",
      "Prix barré",
      "Consigne interne",
      "Présence locale affirmée : « passage 13 »",
    ]) {
      expect(phrases).toContain(attendu);
    }
    expect(phrases).not.toMatch(/(^|\n)(depuis-2023|texte-admin|ancrage-local)/);
  });

  it("Google : annoncé pour un article sous 70, jamais pour une actualité", () => {
    const lire = (type: string) =>
      enPhrases(problemesAvantPublication(type, {}, null, { note: 40 })).join("\n");
    expect(lire("blog_from_title")).toContain("Google ne la montrera pas");
    expect(lire("blog_from_rss")).not.toContain("Google");
  });
});
