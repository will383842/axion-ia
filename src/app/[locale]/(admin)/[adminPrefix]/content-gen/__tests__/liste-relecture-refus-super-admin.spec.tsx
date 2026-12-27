/**
 * File de relecture : pour le super_admin, un refus renvoie vers la page de détail au lieu de dire
 * que le texte ne part jamais.
 */
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "super_admin", approuver: vi.fn(), liste: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: h.role } }) }));
vi.mock("@/server/actions/content-gen/review", () => ({
  approveReview: h.approuver,
  approveReviewEnForcant: h.approuver,
  rejectReview: vi.fn(),
  listReviewPaginated: h.liste,
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: vi.fn(async () => ({})),
}));
vi.mock("@/components/admin/ui", () => {
  const Passthrough = ({ children }: { children?: ReactNode }) => children;
  return {
    AdminPageShell: Passthrough,
    AdminPageHeader: () => null,
    AdminCard: Passthrough,
    AdminTable: ({ rows, rowAction }: { rows: unknown[]; rowAction: (r: unknown) => ReactNode }) =>
      rows.map((r) => rowAction(r)),
    AdminBadge: Passthrough,
    AdminEmptyState: Passthrough,
    AdminPagination: Passthrough,
  };
});

import { ReviewQueueListV2 } from "../review-queue/_v2/ReviewQueueListV2";

type Action = (e: null, f: FormData) => Promise<{ ok: boolean; message?: string }>;

function actions(noeud: unknown, out: Action[] = []): Action[] {
  if (Array.isArray(noeud)) noeud.forEach((n) => actions(n, out));
  else if (noeud && typeof noeud === "object" && "props" in noeud) {
    const p = (noeud as ReactElement<Record<string, unknown>>).props;
    const type = (noeud as ReactElement).type;
    if (typeof p["action"] === "function") out.push(p["action"] as Action);
    if (typeof type === "function" && /Admin|Passthrough/.test(type.name)) {
      actions((type as (x: unknown) => unknown)(p), out);
    }
    actions(p["children"], out);
  }
  return out;
}

const REFUS =
  "Interdit de publication dans le texte : même en forçant, ce texte ne part pas. « x ».";

async function refus(): Promise<string> {
  const arbre = await ReviewQueueListV2({ adminPrefix: "a", searchParams: {} });
  const r = await actions(arbre)[0]!(null, new FormData());
  return r.message ?? "";
}

beforeEach(() => {
  h.role = "super_admin";
  h.approuver.mockResolvedValue({ ok: false, message: REFUS });
  h.liste.mockResolvedValue({
    rows: [
      {
        id: "r1",
        status: "pending",
        jobQualityScore: 90,
        jobContentType: "blog_from_title",
        createdAt: new Date(),
      },
    ],
    total: 1,
    page: 1,
    totalPages: 1,
  });
});

describe("message de refus de la liste", () => {
  it("super_admin : renvoi vers « Détail »", async () => {
    const m = await refus();
    expect(m).toContain("ouvrez « Détail »");
    expect(m).not.toContain("ne part pas");
  });

  it("autre rôle : message inchangé", async () => {
    h.role = "admin";
    expect(await refus()).toBe(REFUS);
  });
});
