/**
 * La Server Action EN LIGNE `submitFeedback` (ReviewDetailV2) doit appliquer le
 * même contrôle de rôle que la route POST /api/admin/content-gen/articles/[id]/feedback :
 * super_admin, admin, editor. Avant le correctif, une session quelconque suffisait.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactElement, ReactNode } from "react";

const { authMock, createMock, findFirstMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  createMock: vi.fn(),
  findFirstMock: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({
  prisma: { articleFeedback: { create: createMock, findFirst: findFirstMock } },
}));
vi.mock("@/server/actions/content-gen/review", () => ({
  approveReview: vi.fn(),
  promoteToTier1: vi.fn(),
  rejectReview: vi.fn(),
  requestEdits: vi.fn(),
}));
vi.mock("@/server/content-gen/shared/preview-token", () => ({ createPreviewToken: vi.fn() }));
vi.mock("@/components/admin/ui", () => {
  const Passthrough = ({ children }: { children?: ReactNode }) => children;
  return { AdminPageShell: Passthrough, AdminPageHeader: Passthrough, AdminCard: Passthrough };
});

import { ReviewDetailV2 } from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/review-queue/[id]/_v2/ReviewDetailV2";

type Action = (fd: FormData) => Promise<void>;

/** Parcourt l'arbre React (fonctions composants appelées) et collecte les `action` des <form>. */
function collecteActions(node: unknown, out: Action[] = []): Action[] {
  if (Array.isArray(node)) {
    node.forEach((n) => collecteActions(n, out));
  } else if (node && typeof node === "object" && "props" in node) {
    const el = node as ReactElement<{ action?: unknown; children?: ReactNode }>;
    if (el.type === "form" && typeof el.props.action === "function") {
      out.push(el.props.action as Action);
    }
    if (typeof el.type === "function") {
      try {
        const rendu = (el.type as (p: unknown) => unknown)(el.props);
        if (!(rendu instanceof Promise)) collecteActions(rendu, out);
      } catch {
        /* composant d'affichage non rendable hors contexte : sans effet sur les actions */
      }
    }
    collecteActions(el.props.children, out);
  }
  return out;
}

async function actionFeedback(): Promise<Action> {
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
        outputBlogPostId: "post-1",
      },
    },
  });
  const actions = collecteActions(arbre);
  const f = actions.find((a) => a.name === "submitFeedback");
  if (!f) throw new Error("submitFeedback introuvable dans l'arbre rendu");
  return f;
}

function formUp(): FormData {
  const fd = new FormData();
  fd.set("type", "up");
  return fd;
}

describe("submitFeedback (Server Action en ligne) — contrôle de rôle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findFirstMock.mockResolvedValue(null);
  });

  it.each(["reader", undefined, "client", "formateur"])(
    "refuse le rôle %s : aucune écriture",
    async (role) => {
      authMock.mockResolvedValue({ user: { email: "x@example.com", role } });
      await (
        await actionFeedback()
      )(formUp());
      expect(createMock).not.toHaveBeenCalled();
    },
  );

  it("sans session : aucune écriture", async () => {
    authMock.mockResolvedValue(null);
    await (
      await actionFeedback()
    )(formUp());
    expect(createMock).not.toHaveBeenCalled();
  });

  it.each(["super_admin", "admin", "editor"])("accepte le rôle %s", async (role) => {
    authMock.mockResolvedValue({ user: { email: "x@example.com", role } });
    await (
      await actionFeedback()
    )(formUp());
    expect(createMock).toHaveBeenCalledTimes(1);
  });
});
