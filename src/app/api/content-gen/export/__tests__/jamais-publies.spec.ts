import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "admin", lister: vi.fn(), jobs: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { findMany: h.jobs } } }));
vi.mock("@/server/actions/content-gen/_auth", () => ({
  requireAdmin: async () => ({ userId: "u1", email: "a@example.test", role: h.role }),
}));
vi.mock("@/server/content-gen/publication/retrait-jamais-publies", () => ({
  listerCandidatsRetrait: h.lister,
}));

import { GET } from "../route";

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "admin";
  h.lister.mockResolvedValue({ lignes: [{ jobId: "j1" }] });
});

describe("copie à télécharger", () => {
  const demander = () =>
    GET(new Request("https://x.test/api/content-gen/export?type=jamais-publies") as never);

  it("JSON complet avec les textes, en pièce jointe", async () => {
    h.jobs.mockResolvedValue([{ id: "j1", outputJsonRaw: { bodyHtml: "<p>tout le texte</p>" } }]);
    const r = await demander();
    expect(r.headers.get("content-disposition")).toContain("attachment");
    expect(JSON.stringify(await r.json())).toContain("tout le texte");
  });

  it("éditeur refusé", async () => {
    h.role = "editor";
    expect((await demander()).status).toBe(403);
    expect(h.lister).not.toHaveBeenCalled();
  });
});
