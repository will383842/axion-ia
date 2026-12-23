import { describe, expect, it } from "vitest";
import {
  calculerParUrl,
  fenetres,
  indexerLignes,
  lireUrls,
  normaliserUrl,
  parseArgs,
  resumer,
  versCsv,
  versMarkdown,
} from "../../../scripts/perf/meta-mesure.mjs";

const fen = fenetres("2026-12-01", "2026-12-31", 3);

describe("meta-mesure — fenêtres", () => {
  it("avant 28 j, après 14 et 28 j", () => {
    expect(fen.avant).toMatchObject({
      startDate: "2026-11-03",
      endDate: "2026-11-30",
      incomplete: false,
    });
    expect(fen.apres14).toMatchObject({
      startDate: "2026-12-01",
      endDate: "2026-12-14",
      incomplete: false,
    });
    expect(fen.apres28).toMatchObject({
      startDate: "2026-12-01",
      endDate: "2026-12-28",
      incomplete: false,
    });
  });
  it("marque incomplète une fenêtre qui dépasse le décalage GSC", () => {
    const f = fenetres("2026-12-01", "2026-12-20", 3);
    expect(f.apres14.incomplete).toBe(false);
    expect(f.apres28.incomplete).toBe(true);
  });
  it("refuse une date invalide", () => {
    expect(() => parseArgs(["--urls", "u", "--date", "2026-02-30"])).toThrow();
    expect(() => parseArgs(["--urls", "u"])).toThrow();
  });
});

describe("meta-mesure — URL", () => {
  it("normalise slash final, fragment, paramètres, casse de l'hôte", () => {
    expect(normaliserUrl("https://Axion-IA.com/fr/a/?x=1#t")).toBe("https://axion-ia.com/fr/a");
    expect(normaliserUrl("pas une url")).toBeNull();
  });
  it("lit un fichier avec commentaires et doublons, refuse une ligne non URL", () => {
    expect(lireUrls("# x\nhttps://axion-ia.com/fr\n\nhttps://axion-ia.com/fr/\n")).toEqual([
      "https://axion-ia.com/fr",
    ]);
    expect(() => lireUrls("mot de recherche")).toThrow();
  });
});

describe("meta-mesure — calcul", () => {
  const A = "https://axion-ia.com/fr/a";
  const B = "https://axion-ia.com/fr/b";
  const ligne = (u: string, clicks: number, impressions: number, position: number) => ({
    keys: [u],
    clicks,
    impressions,
    position,
  });
  const par = {
    avant: indexerLignes([ligne(A, 10, 1000, 5), ligne(B, 4, 400, 8)]),
    apres14: indexerLignes([ligne(A, 7, 500, 5.5)]),
    apres28: indexerLignes([ligne(A, 20, 1000, 5.5), ligne(B, 1, 400, 12)]),
  };
  const parUrl = calculerParUrl([A, B], par);

  it("CTR, écarts et ramené à 28 j", () => {
    const a = parUrl[0];
    expect(a.avant.ctr).toBeCloseTo(0.01);
    expect(a.ecart28).toMatchObject({
      clicks: 10,
      impressions: 0,
      position: 0.5,
      positionEgale: true,
    });
    expect(a.ecart14.clicks).toBe(4); // 7 × 2 − 10
    expect(a.ecart14.impressions).toBe(0);
  });
  it("page sans donnée = zéros, position nulle, jamais NaN", () => {
    const b = parUrl[1];
    expect(b.apres14).toEqual({ clicks: 0, impressions: 0, ctr: 0, position: null });
    expect(b.ecart14.position).toBeNull();
    expect(b.ecart14.positionEgale).toBe(false);
    expect(b.ecart28.positionEgale).toBe(false); // 8 → 12
  });
  it("position moyenne pondérée par impressions", () => {
    const m = indexerLignes([ligne(A, 1, 100, 2), ligne(A + "/", 1, 300, 6)]);
    expect(m.get(A)).toMatchObject({ clicks: 2, impressions: 400 });
    expect(m.get(A)!.posPond / 400).toBe(5);
  });
  it("résumé agrégé et à position égale", () => {
    const r = resumer(parUrl, fen);
    expect(r.pages).toBe(2);
    expect(r.total.avant).toMatchObject({ clicks: 14, impressions: 1400 });
    expect(r.total.ecart28.clicks).toBe(7);
    expect(r.aPositionEgale).toMatchObject({ pages: 1, clicsAvant: 10, clicsApres28: 20 });
    expect(r.pagesEnBaisseDeClics28).toBe(1);
    expect(r.avertissements.some((a) => a.includes("30 pages"))).toBe(true);
  });
  it("sorties : URL et chiffres seulement", () => {
    const r = resumer(parUrl, fen);
    const csv = versCsv(parUrl);
    expect(csv.split("\n")[0]).toMatch(/^url,avant_clicks/);
    expect(csv.trim().split("\n")).toHaveLength(3);
    expect(versMarkdown(r, "2026-12-01")).toContain("Aucune requête de recherche");
  });
});
