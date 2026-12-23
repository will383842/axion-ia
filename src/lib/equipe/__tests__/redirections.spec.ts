import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  empreinteSlug,
  estSlugRedirige,
  noterRedirection,
  reinitialiserJournalRedirections,
} from "../redirections";

const ENV = { ...process.env };

function client(findUnique = vi.fn().mockResolvedValue(null), createMany = vi.fn()) {
  return { teamMemberRedirection: { findUnique, createMany } } as never;
}

beforeEach(() => {
  process.env["PII_EMPREINTE_SECRET"] = "secret-de-test-redirections";
  delete process.env["PII_ENCRYPTION_KEYS_LECTURE"];
  process.env["DATABASE_URL"] = "postgresql://u:p@db.example:5432/x";
  reinitialiserJournalRedirections();
});
afterEach(() => {
  process.env = { ...ENV };
  vi.restoreAllMocks();
});

describe("empreinteSlug", () => {
  it("même slug → même empreinte de 64 hexadécimaux", () => {
    const a = empreinteSlug("marie-lyon");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(empreinteSlug("marie-lyon")).toBe(a);
  });
  it("casse et espaces ignorés", () => {
    expect(empreinteSlug("  Marie-Lyon ")).toBe(empreinteSlug("marie-lyon"));
  });
  it("ne contient pas le slug", () => {
    expect(empreinteSlug("marie-lyon")).not.toContain("marie");
  });
  it("secret absent → null, sans lever", () => {
    delete process.env["PII_EMPREINTE_SECRET"];
    delete process.env["PII_ENCRYPTION_KEY"];
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(empreinteSlug("marie-lyon")).toBeNull();
    expect(empreinteSlug("marie-lyon")).toBeNull();
    expect(err).toHaveBeenCalledTimes(1);
  });
  it("secretEmpreinte qui lève → null", () => {
    delete process.env["PII_EMPREINTE_SECRET"];
    process.env["PII_ENCRYPTION_KEYS_LECTURE"] = "x";
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(empreinteSlug("marie-lyon")).toBeNull();
  });
});

describe("estSlugRedirige", () => {
  it("base stub → false sans appel Prisma", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const findUnique = vi.fn();
    expect(await estSlugRedirige(client(findUnique), "marie-lyon")).toBe(false);
    expect(findUnique).not.toHaveBeenCalled();
  });
  it("ligne présente → true, absente → false", async () => {
    expect(await estSlugRedirige(client(vi.fn().mockResolvedValue({ id: "1" })), "a")).toBe(true);
    expect(await estSlugRedirige(client(), "a")).toBe(false);
  });
  it("table absente (P2021) → false", async () => {
    const f = vi.fn().mockRejectedValue({ code: "P2021" });
    expect(await estSlugRedirige(client(f), "a")).toBe(false);
  });
  it("secret absent → false sans requête", async () => {
    delete process.env["PII_EMPREINTE_SECRET"];
    delete process.env["PII_ENCRYPTION_KEY"];
    vi.spyOn(console, "error").mockImplementation(() => {});
    const f = vi.fn();
    expect(await estSlugRedirige(client(f), "a")).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
  it("client simulé sans la table → false", async () => {
    expect(await estSlugRedirige({} as never, "a")).toBe(false);
  });
});

describe("noterRedirection", () => {
  it("écrit l'empreinte seule, jamais le slug", async () => {
    const createMany = vi.fn().mockResolvedValue({ count: 1 });
    await noterRedirection(client(undefined, createMany), "marie-lyon", "retrait");
    const arg = createMany.mock.calls[0]![0];
    expect(arg.skipDuplicates).toBe(true);
    expect(arg.data[0].empreinte).toMatch(/^[0-9a-f]{64}$/);
    expect(arg.data[0].motif).toBe("retrait");
    expect(JSON.stringify(arg)).not.toContain("marie");
  });
  it("secret absent → rien", async () => {
    delete process.env["PII_EMPREINTE_SECRET"];
    delete process.env["PII_ENCRYPTION_KEY"];
    vi.spyOn(console, "error").mockImplementation(() => {});
    const createMany = vi.fn();
    await noterRedirection(client(undefined, createMany), "a", "effacement");
    expect(createMany).not.toHaveBeenCalled();
  });
  it("P2021 avalé", async () => {
    const createMany = vi.fn().mockRejectedValue({ code: "P2021" });
    await expect(
      noterRedirection(client(undefined, createMany), "a", "retrait"),
    ).resolves.toBeUndefined();
  });
});
