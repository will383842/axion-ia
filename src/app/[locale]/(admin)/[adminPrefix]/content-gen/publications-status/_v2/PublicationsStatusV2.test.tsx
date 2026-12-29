// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";

const bulkApproveReviews = vi.fn();
const bulkRejectReviews = vi.fn();

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: () =>
        new Proxy(
          {},
          {
            get: (_c, methode) => (methode === "count" ? async () => 0 : async () => []),
          },
        ),
    },
  ),
}));
vi.mock("@/server/actions/content-gen/review", () => ({
  bulkApproveReviews: (...a: unknown[]) => bulkApproveReviews(...a),
  bulkRejectReviews: (...a: unknown[]) => bulkRejectReviews(...a),
}));
vi.mock("@/server/actions/content-gen/jobs", () => ({ retryAllFailed: vi.fn() }));
vi.mock("@/server/actions/content-gen/rattrapage-publication", () => ({
  rattraperPublicationsApprouvees: vi.fn(),
}));
vi.mock("@/server/content-gen/publication/rattrapage-publication", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  compterFichesARattraper: async () => 0,
  listerFichesARattraper: async () => [],
  listerFichesMisesDeCote: async () => [],
}));

import { PublicationsStatusV2 } from "./PublicationsStatusV2";
import { ActionsGroupees } from "./ActionsGroupees";

type Props = {
  approuver: (e: null, f: FormData) => Promise<{ ok: boolean; message: string }>;
  rejeter: (e: null, f: FormData) => Promise<{ ok: boolean; message: string }>;
};

function trouver(noeud: ReactNode): Props | null {
  if (!noeud || typeof noeud !== "object") return null;
  if (Array.isArray(noeud)) {
    for (const n of noeud) {
      const r = trouver(n);
      if (r) return r;
    }
    return null;
  }
  const el = noeud as ReactElement<{ children?: ReactNode } & Partial<Props>>;
  if (el.type === ActionsGroupees) return el.props as unknown as Props;
  return trouver(el.props?.children);
}

describe("PublicationsStatusV2 : branchement des actions groupées", () => {
  it("un FormData vide est refusé sans rien modifier", async () => {
    const props = trouver(await PublicationsStatusV2({ adminPrefix: "admin" }));
    expect(props).not.toBeNull();
    const a = await props!.approuver(null, new FormData());
    const r = await props!.rejeter(null, new FormData());
    expect(a.ok).toBe(false);
    expect(r.ok).toBe(false);
    expect(bulkApproveReviews).not.toHaveBeenCalled();
    expect(bulkRejectReviews).not.toHaveBeenCalled();
  });

  it("un score saisi atteint la bonne action", async () => {
    bulkApproveReviews.mockResolvedValue({ approved: 2 });
    bulkRejectReviews.mockResolvedValue({ rejected: 1 });
    const props = trouver(await PublicationsStatusV2({ adminPrefix: "admin" }));
    const fa = new FormData();
    fa.set("minScore", "90");
    const fr = new FormData();
    fr.set("maxScore", "40");
    await props!.approuver(null, fa);
    await props!.rejeter(null, fr);
    expect(bulkApproveReviews.mock.calls[0]?.[0]).toBe(90);
    expect(bulkRejectReviews.mock.calls[0]?.[0]).toBe(40);
  });
});

describe("PublicationsStatusV2 : un lecteur", () => {
  it("ne se voit proposer aucune action groupée", async () => {
    expect(
      trouver(await PublicationsStatusV2({ adminPrefix: "admin", peutAgir: false })),
    ).toBeNull();
  });
});
