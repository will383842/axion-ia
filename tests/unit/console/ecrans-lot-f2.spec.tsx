/**
 * Lot F2 — écrans de la console : « Démarrer maintenant » (liste et fiche), pause/reprise,
 * « Relancer tous les échecs », refus renvoyés au lieu d'être levés (confirmation de dérogation).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactElement, ReactNode } from "react";

const h = vi.hoisted(() => ({
  launch: vi.fn(),
  cancel: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  retryAll: vi.fn(),
  deleteFailed: vi.fn(),
  list: vi.fn(),
  derogation: vi.fn(),
  askEdits: vi.fn(),
  auth: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: h.auth }));
vi.mock("@/lib/prisma", () => ({
  prisma: { articleFeedback: { create: vi.fn(), findFirst: vi.fn(async () => null) } },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  listCampaigns: h.list,
  pauseCampaign: h.pause,
  resumeCampaign: h.resume,
  launchCampaign: h.launch,
  archiveCampaign: vi.fn(),
  unarchiveCampaign: vi.fn(),
  deleteCampaignPermanently: vi.fn(),
  cancelCampaign: h.cancel,
  incrementCampaignTarget: vi.fn(),
}));
vi.mock("@/server/actions/content-gen/jobs", () => ({
  retryAllFailed: h.retryAll,
  deleteFailedJobs: h.deleteFailed,
  countDeletableFailedJobs: vi.fn(async () => 3),
  listJobs: vi.fn(async () => ({ rows: [], total: 0, page: 1, totalPages: 1 })),
}));
vi.mock("@/server/actions/content-gen/templates", () => ({ listTemplates: vi.fn(async () => []) }));
vi.mock("@/server/actions/content-gen/review", () => ({
  approveReview: vi.fn(),
  approveReviewMalgreReserves: h.derogation,
  approveReviewMalgreScore: vi.fn(),
  promoteToTier1: vi.fn(),
  rejectReview: vi.fn(),
  requestEdits: h.askEdits,
  listReviewPaginated: vi.fn(),
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: vi.fn(async () => ({})),
}));
vi.mock("@/server/content-gen/shared/preview-token", () => ({ createPreviewToken: vi.fn() }));
vi.mock("@/components/admin/ui", () => {
  const Passthrough = ({ children }: { children?: ReactNode }) => children;
  return {
    AdminPageShell: Passthrough,
    AdminPageHeader: ({ actions }: { actions?: ReactNode }) => actions ?? null,
    AdminCard: Passthrough,
    AdminTable: ({
      rows,
      columns,
      rowAction,
    }: {
      rows: unknown[];
      columns: Array<{ cell: (r: unknown) => ReactNode }>;
      rowAction?: (r: unknown) => ReactNode;
    }) => rows.map((r) => [columns.map((c) => c.cell(r)), rowAction?.(r) ?? null]),
    AdminBadge: Passthrough,
    AdminEmptyState: Passthrough,
    AdminPagination: Passthrough,
  };
});

import { CoverageListV2 } from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/coverage/_v2/CoverageListV2";
import { CoverageDetailV2 } from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/coverage/[id]/_v2/CoverageDetailV2";
import { QueueV2 } from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/queue/_v2/QueueV2";
import { ReviewDetailV2 } from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/review-queue/[id]/_v2/ReviewDetailV2";
import { CODE_BARRIERE_FAITS } from "@/server/content-gen/fact-check/derogation-reserves";

interface Noeud {
  type: unknown;
  props: Record<string, unknown>;
}

/** Parcourt l'arbre en rendant les composants SERVEUR sans état ; les composants client restent opaques. */
function parcourir(node: unknown, visite: (n: Noeud) => void): void {
  if (Array.isArray(node)) return node.forEach((n) => parcourir(n, visite));
  if (node && typeof node === "object" && "props" in node) {
    const el = node as ReactElement<Record<string, unknown>> & Noeud;
    visite(el);
    if (
      typeof el.type === "function" &&
      !(el.type as { name: string }).name.startsWith("Formulaire")
    ) {
      try {
        const rendu = (el.type as (p: unknown) => unknown)(el.props);
        if (!(rendu instanceof Promise)) parcourir(rendu, visite);
      } catch {
        /* composant client non rendable hors contexte */
      }
    }
    parcourir(el.props["children"], visite);
  }
}

function noeuds(arbre: unknown): Noeud[] {
  const out: Noeud[] = [];
  parcourir(arbre, (n) => out.push(n));
  return out;
}

type Action = (...a: unknown[]) => Promise<{ ok: boolean; message?: string }>;

/** Formulaire (FormulaireAction / FormulaireAvecRefus) dont le bouton porte ce libellé. */
function formulaireDuBouton(arbre: unknown, libelle: RegExp): Noeud {
  const tous = noeuds(arbre);
  const forms = tous.filter(
    (n) =>
      typeof n.type === "function" && (n.type as { name: string }).name.startsWith("Formulaire"),
  );
  const texte = (x: unknown): string =>
    typeof x === "string"
      ? x
      : Array.isArray(x)
        ? x.map(texte).join(" ")
        : x && typeof x === "object" && "props" in x
          ? texte((x as Noeud).props["children"])
          : "";
  const trouve = forms.find((f) => libelle.test(texte(f.props["children"])));
  if (!trouve) throw new Error(`aucun formulaire pour ${libelle}`);
  return trouve;
}

const campagne = (status: string) => ({
  id: "camp-1",
  name: "Grenoble",
  scope: "ville",
  status,
  totalTargetCount: 10,
  generatedCount: 0,
  publishedCount: 0,
  failedCount: 0,
  qualityImprovedCount: 0,
  serviceSector: null,
  estimatedCostUsd: null,
  createdAt: new Date("2026-12-01T00:00:00Z"),
  anchorVilleSlugs: [],
  anchorDepartementCodes: [],
  anchorRegionSlugs: [],
  typeDistribution: {},
  audienceMix: {},
  searchIntentMix: null,
  estimatedDurationMinutes: null,
  startedAt: null,
  completedAt: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.auth.mockResolvedValue({ user: { email: "moi@example.test", role: "super_admin" } });
});

describe("« Démarrer maintenant »", () => {
  const CONFIRM = "Démarrer « Grenoble » maintenant, sans attendre sa date de début ?";

  it("liste : confirmation, lancement avec le statut affiché, refus renvoyé", async () => {
    h.list.mockResolvedValue({ rows: [campagne("scheduled")], total: 1, page: 1, pageSize: 25 });
    const arbre = await CoverageListV2({ adminPrefix: "console", searchParams: {} });
    const form = formulaireDuBouton(arbre, /Démarrer maintenant/);
    const bouton = noeuds(form).find((n) => n.props["confirmMessage"] === CONFIRM);
    expect(bouton).toBeDefined();
    h.launch.mockResolvedValue({ ok: true });
    expect(await (form.props["action"] as Action)(new FormData())).toEqual({ ok: true });
    expect(h.launch).toHaveBeenCalledWith("camp-1", "scheduled");
    h.launch.mockRejectedValue(new Error("campaign_changed"));
    const refus = await (form.props["action"] as Action)(new FormData());
    expect(refus.ok).toBe(false);
    expect(refus.message).toBeTruthy();
  });

  it("fiche : confirmation, lancement avec le statut affiché, refus renvoyé", async () => {
    const arbre = CoverageDetailV2({ campaign: campagne("scheduled"), adminPrefix: "console" });
    const form = formulaireDuBouton(arbre, /Démarrer maintenant/);
    expect(noeuds(form).some((n) => n.props["confirmMessage"] === CONFIRM)).toBe(true);
    h.launch.mockResolvedValue({ ok: true });
    expect(await (form.props["action"] as Action)(new FormData())).toEqual({ ok: true });
    expect(h.launch).toHaveBeenCalledWith("camp-1", "scheduled");
    h.launch.mockRejectedValue(new Error("campaign_changed"));
    expect((await (form.props["action"] as Action)(new FormData())).ok).toBe(false);
  });
});

describe("pause et reprise : le refus de l'action arrive à l'écran", () => {
  it("liste : pause renvoyée telle quelle", async () => {
    h.list.mockResolvedValue({ rows: [campagne("running")], total: 1, page: 1, pageSize: 25 });
    h.pause.mockResolvedValue({ ok: false, message: "L'état de la campagne a changé" });
    const arbre = await CoverageListV2({ adminPrefix: "console", searchParams: {} });
    const form = noeuds(arbre).find(
      (n) =>
        typeof n.props["action"] === "function" &&
        (n.props["action"] as { name: string }).name.includes("pauseRow"),
    )!;
    expect(await (form.props["action"] as Action)(new FormData())).toEqual({
      ok: false,
      message: "L'état de la campagne a changé",
    });
  });

  it("fiche : pause et reprise renvoient le refus, sans lever", async () => {
    h.pause.mockResolvedValue({ ok: false, message: "pause refusée" });
    h.resume.mockResolvedValue({ ok: false, message: "reprise refusée" });
    const pause = formulaireDuBouton(
      CoverageDetailV2({ campaign: campagne("running"), adminPrefix: "console" }),
      /Pause/,
    );
    expect(await (pause.props["action"] as Action)(new FormData())).toEqual({
      ok: false,
      message: "pause refusée",
    });
    const reprise = formulaireDuBouton(
      CoverageDetailV2({ campaign: campagne("paused"), adminPrefix: "console" }),
      /Reprendre/,
    );
    expect(await (reprise.props["action"] as Action)(new FormData())).toEqual({
      ok: false,
      message: "reprise refusée",
    });
  });
});

describe("« Relancer tous les échecs » (G)", () => {
  it("le refus de l'action (file injoignable) est renvoyé à l'écran", async () => {
    h.retryAll.mockResolvedValue({ ok: false, message: "La file de génération est injoignable" });
    const arbre = await QueueV2({ adminPrefix: "console" });
    const form = formulaireDuBouton(arbre, /Relancer tous les échecs/);
    expect(await (form.props["action"] as Action)(null, new FormData())).toEqual({
      ok: false,
      message: "La file de génération est injoignable",
    });
  });
});

describe("dérogation « malgré les réserves » : la case non cochée est un refus renvoyé (B)", () => {
  it("confirmation absente : { ok:false, message }, aucun appel, rien de levé", async () => {
    const sortie = {
      barrieresRelecture: [
        {
          code: CODE_BARRIERE_FAITS,
          detail: { contredites: 0, non_verifiees: 1, constats: [] },
        },
      ],
    };
    const arbre = await ReviewDetailV2({
      review: {
        id: "r1",
        jobId: "j1",
        status: "pending",
        job: {
          contentType: "blog",
          anchorVilleSlug: null,
          qualityScore: 80,
          seoScore: 80,
          outputJsonRaw: sortie,
          qualityImprovementAttempts: 0,
          outputBlogPostId: null,
        },
      },
    } as never);
    const n = noeuds(arbre).find(
      (x) =>
        typeof x.props["action"] === "function" &&
        (x.props["action"] as { name: string }).name === "approveDespiteReserves",
    );
    expect(n).toBeDefined();
    const res = await (n!.props["action"] as Action)(null, new FormData());
    expect(res.ok).toBe(false);
    expect(res.message).toContain("case de confirmation");
    expect(h.derogation).not.toHaveBeenCalled();
  });

  it("« Demander des modifications » : le succès affiche la phrase attendue", async () => {
    h.askEdits.mockResolvedValue({ ok: true });
    const arbre = await ReviewDetailV2({
      review: {
        id: "r1",
        jobId: "j1",
        status: "pending",
        job: {
          contentType: "blog",
          anchorVilleSlug: null,
          qualityScore: 80,
          seoScore: 80,
          outputJsonRaw: null,
          qualityImprovementAttempts: 0,
          outputBlogPostId: null,
        },
      },
    } as never);
    const n = noeuds(arbre).find(
      (x) =>
        typeof x.props["action"] === "function" &&
        (x.props["action"] as { name: string }).name === "askEdits",
    )!;
    const fd = new FormData();
    fd.set("comment", "Ajoutez trois exemples chiffrés.");
    expect(await (n.props["action"] as Action)(null, fd)).toEqual({
      ok: true,
      message:
        "Demande envoyée. L'article corrigé, ou l'explication si la correction est impossible, reviendra dans la file de relecture.",
    });
    h.askEdits.mockResolvedValue({
      ok: false,
      message: "Le nombre de réécritures autorisées est atteint.",
    });
    expect((await (n.props["action"] as Action)(null, fd)).ok).toBe(false);
  });
});

describe("annulation de campagne : le refus arrive à l'écran", () => {
  it("« Annuler les générations en cours » et « Tout annuler » renvoient le refus", async () => {
    h.cancel.mockResolvedValue({ ok: false, message: "déjà terminée" });
    const arbre = CoverageDetailV2({ campaign: campagne("running"), adminPrefix: "console" });
    for (const libelle of [/Annuler les générations/, /Tout annuler/]) {
      const form = formulaireDuBouton(arbre, libelle);
      expect(await (form.props["action"] as Action)(new FormData())).toEqual({
        ok: false,
        message: "déjà terminée",
      });
    }
    h.cancel.mockResolvedValue({ cancelledJobs: 2, removedBullJobs: 0 }); // succès : `ok` absent
    const form = formulaireDuBouton(arbre, /Annuler les générations/);
    expect(await (form.props["action"] as Action)(new FormData())).toEqual({ ok: true });
    expect(h.cancel).toHaveBeenLastCalledWith("camp-1", "running_only");
    h.cancel.mockRejectedValue(new Error("campaign_changed"));
    const leve = await (formulaireDuBouton(arbre, /Tout annuler/).props["action"] as Action)(
      new FormData(),
    );
    expect(leve.ok).toBe(false);
    expect(leve.message).toBeTruthy();
  });

  it("« Tout annuler » garde sa confirmation", () => {
    const arbre = CoverageDetailV2({ campaign: campagne("running"), adminPrefix: "console" });
    const form = formulaireDuBouton(arbre, /Tout annuler/);
    expect(noeuds(form).some((n) => typeof n.props["confirmMessage"] === "string")).toBe(true);
  });

  it.each(["completed", "failed", "cancelled"])(
    "aucun bouton d'annulation sur une campagne %s",
    (statut) => {
      const arbre = CoverageDetailV2({ campaign: campagne(statut), adminPrefix: "console" });
      expect(() => formulaireDuBouton(arbre, /Annuler les générations/)).toThrow();
      expect(() => formulaireDuBouton(arbre, /Tout annuler/)).toThrow();
    },
  );

  it("aucun bouton d'annulation sur une campagne archivée", () => {
    const arbre = CoverageDetailV2({
      campaign: { ...campagne("running"), archivedAt: new Date("2026-12-10T00:00:00Z") },
      adminPrefix: "console",
    });
    expect(() => formulaireDuBouton(arbre, /Tout annuler/)).toThrow();
    expect(() => formulaireDuBouton(arbre, /Annuler les générations/)).toThrow();
  });
});
