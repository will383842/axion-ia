/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamPagePost: m } }));

import { compterPostsARetirer, lirePostsDeLaFiche } from "./lecture";

const base = process.env["DATABASE_URL"];
beforeEach(() => {
  vi.clearAllMocks();
  process.env["DATABASE_URL"] = "postgresql://u:p@db.example.test:5432/x";
});
afterEach(() => {
  if (base === undefined) delete process.env["DATABASE_URL"];
  else process.env["DATABASE_URL"] = base;
});

describe("lecture des posts", () => {
  it("compte : parus, non cochés, page hors ligne", async () => {
    m.count.mockResolvedValue(3);
    expect(await compterPostsARetirer()).toBe(3);
    expect(m.count).toHaveBeenCalledWith({
      where: { etat: "publie", retireAMainLe: null, member: { status: { not: "publie" } } },
    });
  });
  it("table absente ou base de build : 0 et vide, sans exception", async () => {
    m.count.mockRejectedValue(new Error("P2021"));
    m.findMany.mockRejectedValue(new Error("P2021"));
    expect(await compterPostsARetirer()).toBe(0);
    expect(await lirePostsDeLaFiche("x")).toEqual([]);
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await compterPostsARetirer()).toBe(0);
  });
  it("posts triés LinkedIn, Instagram, Facebook", async () => {
    m.findMany.mockResolvedValue([
      { reseau: "facebook" },
      { reseau: "linkedin" },
      { reseau: "instagram" },
    ]);
    expect((await lirePostsDeLaFiche("x")).map((l) => l.reseau)).toEqual([
      "linkedin",
      "instagram",
      "facebook",
    ]);
  });
});
