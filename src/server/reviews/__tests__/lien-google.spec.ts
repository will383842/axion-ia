// C5 : le lien d'avis de la fiche Google est un réglage de la console. Vide ou invalide = pas de bouton.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { siteSetting: { findUnique: m.findUnique } } }));

import { lireLienGoogle } from "../lien-google";

describe("lireLienGoogle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.DATABASE_URL;
  });
  it("lit la clé avis.lien_google (valeur texte ou { url })", async () => {
    m.findUnique.mockResolvedValue({ value: "https://g.page/r/abc/review" });
    expect(await lireLienGoogle()).toBe("https://g.page/r/abc/review");
    expect(m.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: "avis.lien_google" } }),
    );
    m.findUnique.mockResolvedValue({
      value: { url: "https://search.google.com/local/writereview?placeid=X" },
    });
    expect(await lireLienGoogle()).toBe("https://search.google.com/local/writereview?placeid=X");
  });
  it("absent, vide, non https ou illisible : null", async () => {
    m.findUnique.mockResolvedValue(null);
    expect(await lireLienGoogle()).toBeNull();
    m.findUnique.mockResolvedValue({ value: "" });
    expect(await lireLienGoogle()).toBeNull();
    m.findUnique.mockResolvedValue({ value: "javascript:alert(1)" });
    expect(await lireLienGoogle()).toBeNull();
    m.findUnique.mockResolvedValue({ value: "http://g.page/x" });
    expect(await lireLienGoogle()).toBeNull();
    m.findUnique.mockRejectedValue(new Error("base absente"));
    expect(await lireLienGoogle()).toBeNull();
  });
  it("build stub.invalid : null sans appel base", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await lireLienGoogle()).toBeNull();
    expect(m.findUnique).not.toHaveBeenCalled();
  });
});
