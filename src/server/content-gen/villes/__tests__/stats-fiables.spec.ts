import { describe, expect, it } from "vitest";
import { contenuDepuisEntree } from "../contenu-ville";
import { seulementSiSourceReelle } from "../stats-fiables";
import { villeEconomicToAnchorFacts } from "../../local/local-anchor";
import type { VilleEconomicData } from "@/content/villes/economic-data/types";

const MODELE = "claude-knowledge:wikipedia-pretraining";
const stats = (source: string, extra: object = {}) => ({
  etablissementsActifs: 12345,
  creationsEntreprises: 777,
  anneeReference: 2024,
  source,
  verifiedOn: "2026-01-01",
  ...extra,
});
const eco = (source: string): VilleEconomicData =>
  ({ topSectorsNaf: [], statsInsee: stats(source) }) as unknown as VilleEconomicData;

describe("aucun chiffre inventé réaffiché", () => {
  it("écarte un chiffre stocké dont la source est le modèle", () => {
    expect(seulementSiSourceReelle(stats(MODELE))).toBeUndefined();
    expect(seulementSiSourceReelle(stats(""))).toBeUndefined();
    expect(seulementSiSourceReelle(stats("https://www.insee.fr/x"))).toBeDefined();
  });

  it("contenu-ville : aucun bloc stats-insee pour un chiffre du modèle", () => {
    const c = contenuDepuisEntree({ slug: "a", nameFr: "A", economicData: eco(MODELE) });
    expect(c.blocsFaits.find((b) => b.id === "stats-insee")).toBeUndefined();
    expect(c.texteVisible).not.toContain("12345");
  });

  it("contenu-ville : source réelle gardée, sans « n/d » pour un champ absent", () => {
    const e = {
      topSectorsNaf: [],
      statsInsee: stats("https://www.insee.fr/x", { creationsEntreprises: undefined }),
    } as unknown as VilleEconomicData;
    const c = contenuDepuisEntree({ slug: "a", nameFr: "A", economicData: e });
    const b = c.blocsFaits.find((x) => x.id === "stats-insee");
    expect(b?.texte).toContain("12345");
    expect(b?.texte).not.toContain("n/d");
  });

  it("ancrage local : le chiffre du modèle n'est pas repris", () => {
    const f = villeEconomicToAnchorFacts(eco(MODELE), { ville: "A" });
    expect(JSON.stringify(f)).not.toContain("12");
    expect(JSON.stringify(f)).not.toContain("établissements actifs");
  });
});
