import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { lireMock } = vi.hoisted(() => ({ lireMock: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/seo-pilotage/lecture-unique/requetes-google", () => ({
  lireRequetesParPage: lireMock,
}));

import {
  chargerCarteRequetes,
  chargerEntreesCarte,
  equipeEditorialeActive,
} from "../carte-requetes-source";

const ligne = (requete: string, chemin: string, position: number, impressions = 10) => ({
  requete,
  chemin,
  position,
  impressions,
  clics: 1,
});

describe("carte-requetes-source (lue à la source Google)", () => {
  beforeEach(() => {
    lireMock.mockReset();
    delete process.env.NEXT_PUBLIC_SITE_URL;
  });

  it("construit la carte depuis des lignes page × requête : source « gsc », URL complète", async () => {
    lireMock.mockResolvedValue([
      ligne("formation ia", "/fr/formation", 4.5),
      ligne("formation ia", "/fr/blog/x", 9),
    ]);
    const e = await chargerEntreesCarte();
    expect(e.map((x) => x.source)).toEqual(["gsc", "gsc"]);
    expect(e[0]).toMatchObject({ url: "https://axion-ia.com/fr/formation", position: 4.5 });
    const c = await chargerCarteRequetes();
    expect(c.proprietaire("formation ia")).toBe("https://axion-ia.com/fr/formation");
    expect(c.cannibalisations).toHaveLength(1);
  });

  it("historique incomplet (null) : indisponible, JAMAIS une carte vide", async () => {
    lireMock.mockResolvedValue(null);
    await expect(chargerCarteRequetes()).rejects.toThrow(/indisponible/);
  });

  it("aucune requête sur la fenêtre : indisponible aussi (pas « aucune concurrence »)", async () => {
    lireMock.mockResolvedValue([]);
    await expect(chargerCarteRequetes()).rejects.toThrow(/indisponible/);
  });

  it("les routes EN ne possèdent aucune requête (le site les redirige vers le FR)", async () => {
    lireMock.mockResolvedValue([ligne("a", "/en/about", 1), ligne("a", "/fr/a-propos", 2)]);
    const e = await chargerEntreesCarte();
    expect(e.map((x) => x.url)).toEqual(["https://axion-ia.com/fr/a-propos"]);
  });

  it("l'hôte vient de NEXT_PUBLIC_SITE_URL (sans barre finale)", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://exemple.test/";
    lireMock.mockResolvedValue([ligne("a", "/fr/x", 1)]);
    expect((await chargerEntreesCarte())[0]!.url).toBe("https://exemple.test/fr/x");
  });

  it("le module n'importe plus keywordTracking (copie gelée)", () => {
    const src = readFileSync(path.resolve(__dirname, "../carte-requetes-source.ts"), "utf8");
    expect(src).not.toMatch(/keywordTracking/);
    expect(src).not.toMatch(/\bprisma\.\w+\.findMany/);
  });

  it('interrupteur : actif seulement si exactement "true"', () => {
    delete process.env.CONTENT_EQUIPE_EDITORIALE;
    expect(equipeEditorialeActive()).toBe(false);
    process.env.CONTENT_EQUIPE_EDITORIALE = "TRUE";
    expect(equipeEditorialeActive()).toBe(false);
    process.env.CONTENT_EQUIPE_EDITORIALE = "true";
    expect(equipeEditorialeActive()).toBe(true);
    delete process.env.CONTENT_EQUIPE_EDITORIALE;
  });
});
