import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lastmodPageFondateur: vi.fn<() => Promise<Date>>() }));
vi.mock("@/lib/equipe/fondateur/page-v2", () => h);

import { dateRevisionFondateur, lastmodFicheFondateur } from "../date-fondateur";

beforeEach(() => {
  h.lastmodPageFondateur.mockReset();
});

describe("lastmodFicheFondateur", () => {
  it("modification en console plus récente que les textes : la date de la console", async () => {
    const console_ = new Date(dateRevisionFondateur().getTime() + 86_400_000);
    h.lastmodPageFondateur.mockResolvedValue(console_);
    await expect(lastmodFicheFondateur()).resolves.toEqual(console_);
  });
  it("lecture en échec : la date des textes, sans exception", async () => {
    h.lastmodPageFondateur.mockRejectedValue(new Error("base indisponible"));
    await expect(lastmodFicheFondateur()).resolves.toEqual(dateRevisionFondateur());
  });
});
