import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const findUnique = vi.fn();
const create = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurCarteCode: {
      findUnique: (...a: unknown[]) => findUnique(...a),
      create: (...a: unknown[]) => create(...a),
    },
  },
}));

import {
  ALPHABET_CARTE,
  LONGUEUR_CODE_CARTE,
  assurerCodeCarte,
  lireCodeCarte,
  nouveauCode,
  normaliserCode,
  urlCarte,
} from "../carte-code";

const ID = "3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b";
const erreur = (code: string, meta?: unknown) => Object.assign(new Error(code), { code, meta });

beforeEach(() => {
  findUnique.mockReset();
  create.mockReset();
});

describe("nouveauCode", () => {
  it("10 000 codes : tous conformes et distincts, sans i, l, o, u", () => {
    const vus = new Set<string>();
    for (let i = 0; i < 10_000; i++) {
      const c = nouveauCode();
      expect(c).toMatch(/^[0-9a-hjkmnp-tv-z]{10}$/);
      expect(c).not.toMatch(/[ilou]/);
      vus.add(c);
    }
    expect(vus.size).toBe(10_000);
  });
  it("alphabet de 32 signes, longueur 10", () => {
    expect(ALPHABET_CARTE).toBe("0123456789abcdefghjkmnpqrstvwxyz");
    expect(ALPHABET_CARTE).toHaveLength(32);
    expect(LONGUEUR_CODE_CARTE).toBe(10);
  });
});

describe("normaliserCode", () => {
  it.each([
    "",
    "abcdefghj",
    "abcdefghjkm",
    "../",
    "abcd efghj",
    "abcdéfghjk",
    ID,
    "abcdefghil",
    "abcdefghou",
  ])("refuse %j", (t) => expect(normaliserCode(t)).toBeNull());
  it("accepte les majuscules et rend des minuscules", () => {
    expect(normaliserCode("ABCDEFGHJK")).toBe("abcdefghjk");
    expect(normaliserCode("0123456789")).toBe("0123456789");
  });
});

describe("urlCarte", () => {
  it("= SITE_URL + /c/ + code", () => {
    expect(urlCarte("abcdefghjk")).toMatch(/^https?:\/\/[^/?#]+\/c\/abcdefghjk$/);
  });
});

describe("lireCodeCarte", () => {
  it("rend le code, ne crée rien", async () => {
    findUnique.mockResolvedValue({ code: "abcdefghjk" });
    expect(await lireCodeCarte(ID)).toBe("abcdefghjk");
    expect(create).not.toHaveBeenCalled();
  });
  it("rend null sans code, et null si la table est absente", async () => {
    findUnique.mockResolvedValueOnce(null);
    expect(await lireCodeCarte(ID)).toBeNull();
    findUnique.mockRejectedValueOnce(erreur("P2021"));
    expect(await lireCodeCarte(ID)).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });
});

describe("assurerCodeCarte", () => {
  it("code existant : rendu sans écriture", async () => {
    findUnique.mockResolvedValue({ code: "abcdefghjk" });
    expect(await assurerCodeCarte(ID)).toBe("abcdefghjk");
    expect(create).not.toHaveBeenCalled();
  });
  it("sans code : en crée un, lié à l'apporteur", async () => {
    findUnique.mockResolvedValue(null);
    create.mockImplementation(async ({ data }: { data: { code: string } }) => data);
    const c = await assurerCodeCarte(ID);
    expect(c).toMatch(/^[0-9a-hjkmnp-tv-z]{10}$/);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0].data.apporteurId).toBe(ID);
  });
  it("P2002 sur apporteur_id (deux onglets) : relit et rend", async () => {
    findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ code: "zzzzzzzzzz" });
    create.mockRejectedValueOnce(erreur("P2002", { target: ["apporteur_id"] }));
    expect(await assurerCodeCarte(ID)).toBe("zzzzzzzzzz");
  });
  it("P2002 sur code (collision) : réessaie avec un autre code", async () => {
    findUnique.mockResolvedValue(null);
    create
      .mockRejectedValueOnce(erreur("P2002", { target: ["code"] }))
      .mockImplementationOnce(async ({ data }: { data: { code: string } }) => data);
    const c = await assurerCodeCarte(ID);
    expect(c).toMatch(/^[0-9a-hjkmnp-tv-z]{10}$/);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[0]?.[0].data.code).not.toBe(create.mock.calls[1]?.[0].data.code);
  });
  it("cinq collisions de suite : null (jamais de boucle sans fin)", async () => {
    findUnique.mockResolvedValue(null);
    create.mockRejectedValue(erreur("P2002", { target: ["code"] }));
    expect(await assurerCodeCarte(ID)).toBeNull();
    expect(create).toHaveBeenCalledTimes(5);
  });
  it("P2021 (table absente) : null", async () => {
    findUnique.mockRejectedValue(erreur("P2021"));
    expect(await assurerCodeCarte(ID)).toBeNull();
    findUnique.mockResolvedValue(null);
    create.mockRejectedValue(erreur("P2021"));
    expect(await assurerCodeCarte(ID)).toBeNull();
  });
  it("une autre erreur remonte", async () => {
    findUnique.mockRejectedValue(new Error("base en panne"));
    await expect(assurerCodeCarte(ID)).rejects.toThrow("base en panne");
  });
  it("le code ne contient ni l'id, ni un prénom, ni un nom", async () => {
    findUnique.mockResolvedValue(null);
    create.mockImplementation(async ({ data }: { data: { code: string } }) => data);
    const c = (await assurerCodeCarte(ID)) ?? "";
    expect(ID.replace(/-/g, "")).not.toContain(c);
    expect(c).not.toMatch(/lea|karim|marchand|delorme/);
  });
});
