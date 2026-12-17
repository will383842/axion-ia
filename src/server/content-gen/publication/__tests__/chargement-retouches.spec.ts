import { describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));
const requireAdmin = vi.fn();
vi.mock("@/server/actions/content-gen/_auth", () => ({ requireAdmin: () => requireAdmin() }));

import {
  NOTE_ECARTEMENT,
  PLAFOND_ENTREES,
  appliquerRetouches,
  apercevoirRetouches,
  type PortChargement,
} from "../chargement-retouches";

interface Fiche {
  id: string;
  jobId: string;
  status: string;
  promotedToTier1At: Date | null;
  reviewNotes: string | null;
  reviewedAt: Date;
  raw: Record<string, unknown>;
}

function monde(fiches: Fiche[], publies: string[] = []) {
  const ecritures = { jobs: 0, files: 0 };
  const lire = () => ({
    reviewQueue: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        fiches
          .filter((f) => where.id.in.includes(f.id))
          .map((f) => ({ ...f, job: { outputJsonRaw: f.raw } })),
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { status: string; reviewNotes: string };
      }) => {
        const f = fiches.find((x) => x.id === where.id && x.status === "approved");
        if (!f) return { count: 0 };
        f.status = data.status;
        f.reviewNotes = data.reviewNotes;
        ecritures.files++;
        return { count: 1 };
      },
    },
    article: {
      findMany: async ({ where }: { where: { generatedByJobId: { in: string[] } } }) =>
        publies
          .filter((j) => where.generatedByJobId.in.includes(j))
          .map((j) => ({ generatedByJobId: j })),
    },
    contentGenJob: {
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { outputJsonRaw: Record<string, unknown> };
      }) => {
        const f = fiches.find((x) => x.jobId === where.id)!;
        f.raw = data.outputJsonRaw;
        ecritures.jobs++;
      },
    },
  });
  const db = { ...lire(), $transaction: async (fn: (tx: unknown) => unknown) => fn(lire()) };
  return { db: db as unknown as PortChargement, ecritures };
}

const fiche = (id: string, extra: Partial<Fiche> = {}): Fiche => ({
  id,
  jobId: `job-${id}`,
  status: "approved",
  promotedToTier1At: null,
  reviewNotes: null,
  reviewedAt: new Date("2026-12-01T10:00:00Z"),
  raw: {
    title: "Titre de test",
    bodyHtml: "<p>Ancien</p>",
    directAnswer: "Ancienne réponse",
    faqJson: [{ question: "q", answer: "a" }],
    bodyText: "Ancien",
    heroImageAlt: "alt",
    primaryKeyword: "mot",
  },
  ...extra,
});

const retouche = (id: string, extra = {}) => ({
  id,
  verdict: "RETOUCHE",
  texte_corrige: "<p>Texte de test</p>",
  ...extra,
});

describe("chargement des retouches", () => {
  it("la fusion garde les autres clés, vide les dérivées, ne touche ni status ni reviewedAt", async () => {
    const f = fiche("a");
    const avant = { status: f.status, reviewedAt: f.reviewedAt };
    const { db } = monde([f]);
    await appliquerRetouches(db, [retouche("a", { titre: "Nouveau titre" })]);
    expect(f.raw["bodyHtml"]).toBe("<p>Texte de test</p>");
    expect(f.raw["title"]).toBe("Nouveau titre");
    expect(f.raw["heroImageAlt"]).toBe("alt");
    expect(f.raw["primaryKeyword"]).toBe("mot");
    expect(f.raw["directAnswer"]).toBeUndefined();
    expect(f.raw["faqJson"]).toBeUndefined();
    expect(f.raw["bodyText"]).toBeUndefined();
    expect({ status: f.status, reviewedAt: f.reviewedAt }).toEqual(avant);
  });

  it("écarter = rejected avec note, sans suppression ; doublon idem", async () => {
    const a = fiche("a");
    const b = fiche("b");
    const { db, ecritures } = monde([a, b]);
    const r = await appliquerRetouches(db, [
      { id: "a", verdict: "ECARTER" },
      { id: "b", verdict: "ECARTER_DOUBLON", raison: "doublon" },
    ]);
    expect(r.ecrites).toBe(2);
    expect(a.status).toBe("rejected");
    expect(a.reviewNotes).toBe(NOTE_ECARTEMENT);
    expect(b.reviewNotes).toContain(NOTE_ECARTEMENT);
    expect(a.raw["bodyHtml"]).toBe("<p>Ancien</p>");
    expect(ecritures.jobs).toBe(0);
  });

  it("GARDER n'écrit rien", async () => {
    const { db, ecritures } = monde([fiche("a")]);
    const r = await appliquerRetouches(db, [{ id: "a", verdict: "GARDER" }]);
    expect(r.ecrites).toBe(0);
    expect(ecritures).toEqual({ jobs: 0, files: 0 });
  });

  it("refuse une fiche déjà publiée", async () => {
    const f = fiche("a");
    const { db, ecritures } = monde([f], ["job-a"]);
    const r = await appliquerRetouches(db, [retouche("a")]);
    expect(r.lignes[0]!.probleme).toMatch(/publiée/);
    expect(ecritures.jobs).toBe(0);
    expect(f.raw["bodyHtml"]).toBe("<p>Ancien</p>");
  });

  it("refuse une fiche non approuvée ou déjà promue", async () => {
    const { db, ecritures } = monde([
      fiche("a", { status: "pending" }),
      fiche("b", { promotedToTier1At: new Date() }),
    ]);
    const r = await appliquerRetouches(db, [retouche("a"), retouche("b")]);
    expect(r.lignes.every((l) => l.action === "refusée")).toBe(true);
    expect(r.sansProbleme).toBe(false);
    expect(ecritures.jobs).toBe(0);
  });

  it("idempotent : rejouer donne le même résultat", async () => {
    const a = fiche("a");
    const b = fiche("b");
    const { db } = monde([a, b]);
    const entrees = [retouche("a"), { id: "b", verdict: "ECARTER" }];
    await appliquerRetouches(db, entrees);
    const photo = JSON.stringify([a, b]);
    const r = await appliquerRetouches(db, entrees);
    expect(JSON.stringify([a, b])).toBe(photo);
    expect(r.lignes[1]!.action).toBe("déjà écarté");
    expect(r.sansProbleme).toBe(true);
  });

  it("plafond : plus de 60 entrées est refusé", async () => {
    const { db } = monde([]);
    const trop = Array.from({ length: PLAFOND_ENTREES + 1 }, (_, i) => ({
      id: `x${i}`,
      verdict: "GARDER",
    }));
    await expect(apercevoirRetouches(db, trop)).rejects.toThrow();
  });

  it("l'aperçu n'écrit rien", async () => {
    const a = fiche("a");
    const { db, ecritures } = monde([a, fiche("b")]);
    const r = await apercevoirRetouches(
      db,
      JSON.stringify([retouche("a"), { id: "b", verdict: "ECARTER" }]),
    );
    expect(r.ecrites).toBe(0);
    expect(r.lignes.map((l) => l.action)).toEqual(["remplacer le texte", "écarter"]);
    expect(ecritures).toEqual({ jobs: 0, files: 0 });
    expect(a.raw["bodyHtml"]).toBe("<p>Ancien</p>");
  });

  it("le journal ne reçoit que l'identifiant et l'action", async () => {
    const { db } = monde([fiche("a")]);
    const journal = vi.fn(async () => {});
    await appliquerRetouches(db, [retouche("a")], { journal });
    expect(journal).toHaveBeenCalledWith("a", "remplacer le texte");
  });
});

describe("actions : garde de rôle", () => {
  it("refuse un rôle non admin", async () => {
    requireAdmin.mockResolvedValue({ role: "editor" });
    const m = await import("@/server/actions/content-gen/chargement-retouches");
    await expect(m.apercevoirRetouches("[]")).rejects.toThrow(/forbidden/);
    await expect(m.appliquerRetouches("[]")).rejects.toThrow(/forbidden/);
  });
});
