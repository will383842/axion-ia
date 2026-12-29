/** Lot E2 — écrans des générations : liste tolérante aux filtres d'adresse, détail sans bouton trompeur. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  listJobs: vi.fn(),
  retryJob: vi.fn(),
  cancelJob: vi.fn(),
}));

vi.mock("@/server/actions/content-gen/jobs", () => ({
  listJobs: m.listJobs,
  retryAllFailed: vi.fn(),
  deleteFailedJobs: vi.fn(),
  countDeletableFailedJobs: async () => 0,
  retryJob: m.retryJob,
  cancelJob: m.cancelJob,
}));
vi.mock("@/server/actions/content-gen/jobs-rallonge", () => ({ accorderRallongeBudget: vi.fn() }));
vi.mock("@/server/actions/content-gen/templates", () => ({ listTemplates: async () => [] }));
vi.mock("@/components/admin/content-gen/JobLogStream", () => ({ JobLogStream: () => null }));
vi.mock("@/components/admin/content-gen/JobsLiveStream", () => ({ JobsLiveStream: () => null }));
vi.mock("../[id]/_v2/PanneauEquipe", () => ({ PanneauEquipe: () => null }));
// Le texte de confirmation n'existe que dans un onClick : on le rend visible pour le tester.
vi.mock("@/components/admin/ui/ConfirmSubmitButton", () => ({
  ConfirmSubmitButton: (p: { confirmMessage: string; children: React.ReactNode }) => (
    <button type="submit" data-confirm={p.confirmMessage}>
      {p.children}
    </button>
  ),
}));

import { JobsListV2 } from "../_v2/JobsListV2";
import { JobDetailV2 } from "../[id]/_v2/JobDetailV2";

const VIDE = { rows: [], total: 0, page: 1, totalPages: 1 };

async function rendreListe(sp: Record<string, string | undefined>): Promise<string> {
  return renderToStaticMarkup(await JobsListV2({ adminPrefix: "admin", searchParams: sp }));
}
function filtresEnvoyes(): Record<string, unknown> {
  return m.listJobs.mock.calls[0]![0] as Record<string, unknown>;
}

beforeEach(() => {
  m.listJobs.mockReset();
  m.listJobs.mockResolvedValue(VIDE);
});

describe("liste des générations : adresse tolérante", () => {
  it.each(["abc", "1.5", "0", "-3", "2abc", ""])("?page=%s → page 1", async (page) => {
    await rendreListe({ page });
    expect(filtresEnvoyes()["page"]).toBe(1);
  });

  it("?page=3 est conservée", async () => {
    await rendreListe({ page: "3" });
    expect(filtresEnvoyes()["page"]).toBe(3);
  });

  it("statut, type, secteur et date inconnus sont ignorés", async () => {
    const html = await rendreListe({
      status: "xxx",
      contentType: "n_importe_quoi",
      serviceSector: "zzz",
      dateDebut: "2026-13-45",
      dateFin: "demain",
    });
    const f = filtresEnvoyes();
    for (const k of ["status", "contentType", "serviceSector", "dateDebut", "dateFin"]) {
      expect(f).not.toHaveProperty(k);
    }
    expect(html).toContain("Aucune génération");
    // Rien d'actif : c'est la liste vide « sans filtre ».
    expect(html).not.toContain("Aucune génération ne correspond à ces filtres.");
  });

  it("un paramètre répété (tableau) ne fait pas tomber l'écran", async () => {
    await rendreListe({
      search: ["a", "b"] as unknown as string,
      status: ["failed", "running"] as unknown as string,
    });
    const f = filtresEnvoyes();
    expect(f).not.toHaveProperty("search");
    expect(f).not.toHaveProperty("status");
  });

  it("des valeurs connues passent", async () => {
    await rendreListe({ status: "failed", contentType: "blog_article", serviceSector: "audits" });
    expect(filtresEnvoyes()).toMatchObject({
      status: "failed",
      contentType: "blog_article",
      serviceSector: "audits",
    });
  });

  it("liste vide avec un filtre actif : phrase dédiée", async () => {
    const html = await rendreListe({ status: "failed" });
    expect(html).toContain("Aucune génération ne correspond à ces filtres.");
  });

  it("?page=99 avec des générations : la page n'existe pas, lien vers la page 1", async () => {
    m.listJobs.mockResolvedValue({ rows: [], total: 12, page: 99, totalPages: 1 });
    const html = await rendreListe({ page: "99", status: "failed" });
    expect(html).toContain("Cette page n&#x27;existe pas");
    expect(html).not.toContain("Aucune génération — lancez-en une");
    expect(html).toContain('href="/fr/admin/content-gen/jobs?status=failed"');
  });

  it("filtre actif et des lignes présentes : pas de « aucune ne correspond »", async () => {
    m.listJobs.mockResolvedValue({ ...VIDE, total: 3 });
    const html = await rendreListe({ status: "failed" });
    expect(html).not.toContain("Aucune génération ne correspond à ces filtres.");
  });

  it("confirmation de « Relancer tous les échecs » : coût écrit en dur", async () => {
    const html = await rendreListe({});
    expect(html).toContain("environ 1,50 $ par contenu (estimation prudente)");
    expect(html).not.toContain("0,05");
  });
});

const BASE = {
  id: "ckabcdefghijklmnopqrstuvw",
  contentType: "blog_from_title",
  status: "failed",
  priority: 0,
  retryCount: 0,
  startedAt: null,
  completedAt: null,
  durationMs: null,
  anchorVilleSlug: null,
  anchorDepartementCode: null,
  anchorRegionSlug: null,
  targetAudienceSize: null,
  targetAudienceOrganisation: null,
  targetSearchIntent: "informational",
  qualityScore: null,
  seoScore: null,
  plagiarismScore: null,
  readabilityScore: null,
  doctrineCheckPassed: null,
  tokensInput: null,
  tokensOutput: null,
  costUsd: null,
  errorMessage: null,
  createdAt: new Date("2026-12-01T10:00:00Z"),
  logs: [],
  idempotencyKey: "autre:1",
  inputPayload: {},
};

function detail(over: Record<string, unknown>): string {
  return renderToStaticMarkup(<JobDetailV2 job={{ ...BASE, ...over }} adminPrefix="admin" />);
}

describe("détail d'une génération", () => {
  it("job ordinaire en échec : « Rejouer » présent avec sa confirmation", () => {
    const html = detail({});
    expect(html).toContain("Rejouer");
    expect(html).toContain(
      "Relancer cette génération ? Le brouillon actuel sera remplacé et une nouvelle dépense aura lieu.",
    );
  });

  it("job du plan 365 : pas de « Rejouer », une phrase d'explication", () => {
    const html = detail({ idempotencyKey: "plan365:v1:C002" });
    expect(html).not.toContain("Rejouer");
    expect(html).toContain("Ce sujet se relance depuis l&#x27;écran Plan 365.");
  });

  it("job du plan 365 réussi : pas de « Rejouer », pas de phrase sur Plan 365", () => {
    const html = detail({ idempotencyKey: "plan365:v1:C002", status: "published" });
    expect(html).not.toContain("Rejouer");
    expect(html).not.toContain("Plan 365");
  });

  it("job du plan 365 annulé : la phrase s'affiche", () => {
    expect(detail({ idempotencyKey: "plan365:v1:C002", status: "cancelled" })).toContain(
      "Plan 365",
    );
  });

  it("job porteur : pas de « Rejouer »", () => {
    expect(detail({ idempotencyKey: "porteur:abc" })).not.toContain("Rejouer");
    expect(detail({ inputPayload: { porteur: true } })).not.toContain("Rejouer");
  });

  it("job d'essai : pas de « Rejouer »", () => {
    expect(detail({ idempotencyKey: "essai-claude-1" })).not.toContain("Rejouer");
    expect(detail({ inputPayload: { essaiClaude: true } })).not.toContain("Rejouer");
  });

  it("« Annuler » demande confirmation", () => {
    const html = detail({ status: "running" });
    expect(html).toContain("Annuler");
    expect(html).toContain('data-confirm="Annuler cette génération ?"');
  });
});

describe("article arrêté par son budget", () => {
  const attente = {
    status: "needs_review",
    errorMessage: "Budget de l'article atteint. Aucune nouvelle dépense sans votre accord.",
  };

  it("propose de continuer, avec le coût, et dit qu'il attend", () => {
    const html = detail(attente);
    expect(html).toContain("Continuer cet article (total autorisé : 6,00\u00a0$)");
    expect(html).toContain('data-confirm="Continuer cet article ?');
    expect(html).toContain("En attente de budget");
  });

  it("dit le vrai maximum : total autorisé moins ce qui est déjà dépensé", () => {
    const html = renderToStaticMarkup(
      <JobDetailV2 job={{ ...BASE, ...attente }} adminPrefix="admin" depenseUsd={0.9} />,
    );
    expect(html).toContain("Continuer cet article (jusqu&#x27;à 5,10\u00a0$ de plus)");
    expect(html).toContain("6,00\u00a0$, dont 0,90\u00a0$ déjà dépensés");
  });

  it("relance restée en plan : le bouton revient, sans annoncer de rallonge de plus", () => {
    const html = detail({
      status: "needs_review",
      errorMessage: "Rallonge accordée : relance en cours",
      inputPayload: { plafondJobUsd: 6, rallongeBudgetUsd: 3 },
      updatedAt: new Date(0),
    });
    expect(html).toContain("Reprendre la relance (total autorisé : 6,00\u00a0$)");
  });

  it("aucun bouton pour un article ordinaire à relire", () => {
    expect(detail({ status: "needs_review", errorMessage: null })).not.toContain(
      "Continuer cet article",
    );
  });
});

describe("report faute de place : en français, et plus rien une fois l'article écrit", () => {
  const motif = "report_plafond_articles: en attente d'une place du jour";
  const phrase = "Reporté à demain : nombre d&#x27;articles du jour atteint";

  it("liste", async () => {
    const ligne = { ...BASE, status: "queued", errorMessage: motif };
    m.listJobs.mockResolvedValue({ ...VIDE, rows: [ligne], total: 1 });
    const attente = await rendreListe({});
    expect(attente).toContain(phrase);
    expect(attente).not.toContain("report_plafond");
    expect(attente).not.toContain("Indéterminée");

    m.listJobs.mockResolvedValue({
      ...VIDE,
      rows: [{ ...ligne, status: "published" }],
      total: 1,
    });
    const ecrit = await rendreListe({});
    expect(ecrit).not.toContain(phrase);
    expect(ecrit).not.toContain("report_plafond");
  });

  it("détail", () => {
    const attente = detail({ status: "queued", errorMessage: motif });
    expect(attente).toContain(phrase);
    expect(attente).not.toContain("report_plafond");
    expect(attente).not.toContain(">Erreur<");
    const ecrit = detail({ status: "needs_review", errorMessage: motif });
    expect(ecrit).not.toContain(phrase);
    expect(ecrit).not.toContain("report_plafond");
  });

  it("budget du jour et campagne en pause", () => {
    const html = detail({
      status: "queued",
      errorMessage:
        "report_plafond_jour: 2 | campagne_arretee : en attente de la reprise de la campagne",
    });
    expect(html).toContain("Reporté à demain : budget du jour atteint (campagne en pause)");
  });

  it("une vraie erreur reste affichée telle quelle", () => {
    expect(detail({ errorMessage: "quality_gate" })).toContain("quality_gate");
  });
});
