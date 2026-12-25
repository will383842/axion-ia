/**
 * Lot F1 — écrans de relecture : boutons selon le statut (M7), liste (M8, M12), avis (M14).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactElement, ReactNode } from "react";

const { authMock, findFirstMock, listMock, readConfigMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  findFirstMock: vi.fn(),
  listMock: vi.fn(),
  readConfigMock: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({
  prisma: { articleFeedback: { create: vi.fn(), findFirst: findFirstMock } },
}));
vi.mock("@/server/actions/content-gen/review", () => ({
  approveReview: vi.fn(),
  approveReviewMalgreReserves: vi.fn(),
  approveReviewMalgreScore: vi.fn(),
  promoteToTier1: vi.fn(),
  rejectReview: vi.fn(),
  requestEdits: vi.fn(),
  listReviewPaginated: listMock,
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: readConfigMock,
}));
vi.mock("@/server/content-gen/shared/preview-token", () => ({ createPreviewToken: vi.fn() }));
vi.mock("@/components/admin/ui", () => {
  const Passthrough = ({ children }: { children?: ReactNode }) => children;
  return {
    AdminPageShell: Passthrough,
    AdminPageHeader: Passthrough,
    AdminCard: Passthrough,
    AdminTable: ({ rows, rowAction }: { rows: unknown[]; rowAction: (r: unknown) => ReactNode }) =>
      rows.map((r) => rowAction(r)),
    AdminBadge: Passthrough,
    AdminEmptyState: Passthrough,
    AdminPagination: Passthrough,
  };
});

import { ReviewDetailV2 } from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/review-queue/[id]/_v2/ReviewDetailV2";
import { ReviewQueueListV2 } from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/review-queue/_v2/ReviewQueueListV2";

interface Noeud {
  type: unknown;
  props: Record<string, unknown>;
}

function parcourir(
  node: unknown,
  visite: (n: Noeud) => void,
  texte: (t: string) => void = () => undefined,
): void {
  if (typeof node === "string") {
    texte(node);
  } else if (Array.isArray(node)) {
    node.forEach((n) => parcourir(n, visite, texte));
  } else if (node && typeof node === "object" && "props" in node) {
    const el = node as ReactElement<Record<string, unknown>> & Noeud;
    visite(el);
    if (typeof el.type === "function") {
      try {
        const rendu = (el.type as (p: unknown) => unknown)(el.props);
        if (!(rendu instanceof Promise)) parcourir(rendu, visite, texte);
      } catch {
        /* composant client non rendable hors contexte */
      }
    }
    parcourir(el.props["children"], visite, texte);
  }
}

function actions(arbre: unknown): string[] {
  const noms: string[] = [];
  parcourir(arbre, (n) => {
    const a = n.props["action"];
    if (typeof a === "function") noms.push((a as { name: string }).name);
  });
  return noms;
}

function textes(arbre: unknown): string {
  const morceaux: string[] = [];
  parcourir(
    arbre,
    (n) => {
      if (typeof n.props["confirmation"] === "string") morceaux.push(n.props["confirmation"]);
    },
    (t) => morceaux.push(t),
  );
  return morceaux.join(" ");
}

function fiche(status: string) {
  return {
    review: {
      id: "r1",
      jobId: "j1",
      status,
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
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue({ user: { email: "moi@example.test", role: "admin" } });
  findFirstMock.mockResolvedValue(null);
  readConfigMock.mockResolvedValue({});
});

describe("fiche : boutons selon le statut (M7)", () => {
  it("fiche rejetée : aucun bouton de décision, phrase explicative", async () => {
    const arbre = await ReviewDetailV2(fiche("rejected"));
    const noms = actions(arbre);
    for (const n of ["approve", "promote", "askEdits", "reject", "approveDespiteScore"]) {
      expect(noms).not.toContain(n);
    }
    expect(textes(arbre)).toContain(
      "Cette fiche a déjà été traitée (Refusé). Il n'y a plus rien à décider ici.",
    );
  });

  it("fiche approuvée : seule la promotion reste proposée", async () => {
    const noms = actions(await ReviewDetailV2(fiche("approved")));
    expect(noms).toContain("promote");
    for (const n of ["approve", "askEdits", "reject"]) expect(noms).not.toContain(n);
  });

  it("fiche en attente : approuver, modifier, rejeter et promouvoir", async () => {
    const noms = actions(await ReviewDetailV2(fiche("pending")));
    for (const n of ["approve", "promote", "askEdits", "reject"]) expect(noms).toContain(n);
  });
});

describe("avis (M14)", () => {
  const avecArticle = () => {
    const f = fiche("pending");
    return { review: { ...f.review, job: { ...f.review.job, outputBlogPostId: "p1" } } };
  };

  it("l'auteur est l'utilisateur connecté : « votre avis »", async () => {
    findFirstMock.mockResolvedValue({ userId: "moi@example.test" });
    expect(textes(await ReviewDetailV2(avecArticle()))).toContain(
      "Votre avis a bien été enregistré",
    );
  });

  it("un autre utilisateur a déjà donné son avis : « avis déjà donné »", async () => {
    findFirstMock.mockResolvedValue({ userId: "autre@example.test" });
    const t = textes(await ReviewDetailV2(avecArticle()));
    expect(t).not.toContain("Votre avis");
    expect(t).toContain("Un avis a déjà été donné");
  });
});

describe("liste de relecture (M8, M12)", () => {
  const ligne = {
    id: "r1",
    jobId: "j1",
    status: "pending",
    createdAt: new Date("2026-12-01T00:00:00Z"),
    jobTitle: "T",
    jobContentType: "blog",
    jobAnchorVille: null,
    jobQualityScore: 90,
    jobSeoScore: 80,
  };
  beforeEach(() => {
    listMock.mockResolvedValue({ rows: [ligne], total: 1, page: 1, totalPages: 1 });
  });

  it("« Approuver » demande une confirmation", async () => {
    const arbre = await ReviewQueueListV2({ adminPrefix: "admin", searchParams: {} });
    expect(textes(arbre)).toContain("Approuver cet article ? Il partira en publication.");
  });

  it("filtre de statut inconnu : retombe sur pending", async () => {
    await ReviewQueueListV2({ adminPrefix: "admin", searchParams: { status: "nimporte" } });
    expect(listMock).toHaveBeenCalledWith("pending", 1);
  });

  it.each([
    ["0", 1],
    ["-3", 1],
    ["2.5", 1],
    ["abc", 1],
    ["3", 3],
  ])("page %s → %s", async (brut, attendu) => {
    await ReviewQueueListV2({ adminPrefix: "admin", searchParams: { page: brut } });
    expect(listMock).toHaveBeenCalledWith("pending", attendu);
  });
});
