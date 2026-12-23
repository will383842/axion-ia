import { afterEach, describe, expect, it, vi } from "vitest";
import { cheminSansSuffixeMiroir } from "../suffixe-miroir";

describe("cheminSansSuffixeMiroir", () => {
  it("renvoie la page statique quand on retire le suffixe", () => {
    expect(cheminSansSuffixeMiroir(["contact-1"])).toBe("/contact");
    expect(cheminSansSuffixeMiroir(["a-propos-2"])).toBe("/a-propos");
  });
  it("ne touche ni les villes, ni les slugs inexistants", () => {
    expect(cheminSansSuffixeMiroir(["implantations", "x", "bassens-73"])).toBeNull();
    expect(cheminSansSuffixeMiroir(["inexistant-2"])).toBeNull();
    expect(cheminSansSuffixeMiroir(["contact"])).toBeNull();
  });
  it("jamais vers les prix, les apporteurs ou les pages légales", () => {
    expect(cheminSansSuffixeMiroir(["tarifs-1"])).toBeNull();
    expect(cheminSansSuffixeMiroir(["mentions-legales-1"])).toBeNull();
  });
});

describe("cheminSansSuffixeMiroir — pages déjà redirigées", () => {
  it("ne vise jamais une page elle-même redirigée (2e saut)", () => {
    expect(cheminSansSuffixeMiroir(["observatoire-ia", "participer-1"])).toBeNull();
    expect(cheminSansSuffixeMiroir(["interventions-1"])).toBeNull();
  });
});

describe("cheminSansSuffixeMiroir — hub des cas concrets, selon la clé de refonte", () => {
  afterEach(() => {
    vi.doUnmock("../../cas-concrets/cle");
    vi.resetModules();
  });
  it.each([
    ["allumée : renvoie vers le hub", true, "/cas-concrets"],
    ["éteinte : rien (la page est elle-même redirigée)", false, null],
  ])("clé %s", async (_n, allume, attendu) => {
    vi.resetModules();
    vi.doMock("../../cas-concrets/cle", () => ({ casConcretsAllumes: () => allume }));
    const { cheminSansSuffixeMiroir: chemin } = await import("../suffixe-miroir");
    expect(chemin(["cas-concrets-1"])).toBe(attendu);
  });
});
