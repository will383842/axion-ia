import { describe, expect, it } from "vitest";
import { REGIONS } from "@/content/regions";
import { areaServedV2 } from "@/lib/seo/collaborateur-jsonld";
import type { FichePublique } from "../types";
import {
  departementsDeRegion,
  grandesVillesDeRegion,
  NOMBRE_GRANDES_VILLES,
  phraseZone,
  zoneIntervention,
} from "../zone-intervention";
import { cheminsZoneCollaborateur } from "../zone";

const areaServedDe = (f: { ville?: string; departement: string }) =>
  areaServedV2(f as unknown as FichePublique);
const noms = (r: ReturnType<typeof zoneIntervention>) => (r?.villes ?? []).map((v) => v.nom);

describe("G9 zone d'intervention", () => {
  it("Nantes : Pays de la Loire et ses grandes villes", () => {
    const z = zoneIntervention({ departement: "44", ville: "Nantes", afficherVille: true });
    expect(z?.regionNom).toBe("Pays de la Loire");
    expect(noms(z)).toEqual(
      expect.arrayContaining([
        "Nantes",
        "Angers",
        "Le Mans",
        "Saint-Nazaire",
        "La Roche-sur-Yon",
        "Cholet",
      ]),
    );
    expect(z?.departements.map((d) => d.code).sort()).toEqual(["44", "49", "53", "72", "85"]);
    expect(noms(z)[0]).toBe("Nantes");
  });

  it("la ville propre passe en premier, sans doublon", () => {
    const z = zoneIntervention({ departement: "44", ville: "Cholet", afficherVille: true });
    expect(noms(z)[0]).toBe("Cholet");
    expect(noms(z).filter((n) => n === "Cholet")).toHaveLength(1);
    const petite = zoneIntervention({ departement: "44", ville: "Pornic", afficherVille: true });
    expect(noms(petite)[0]).toBe("Pornic");
    expect(noms(petite)).toHaveLength(NOMBRE_GRANDES_VILLES + 1);
  });

  it("ville masquée : région et grandes villes, jamais la ville personnelle", () => {
    const z = zoneIntervention({ departement: "44", ville: "Pornic", afficherVille: false });
    expect(noms(z)).not.toContain("Pornic");
    expect(noms(z)).toContain("Nantes");
    expect(z?.regionNom).toBe("Pays de la Loire");
  });

  it("Grenoble n'est jamais une grande ville proposée ; elle reste la ville propre de son apporteur", () => {
    expect(noms(zoneIntervention({ departement: "69" }))).not.toContain("Grenoble");
    expect(grandesVillesDeRegion("auvergne-rhone-alpes").map((v) => v.nom)).not.toContain(
      "Grenoble",
    );
    const g = zoneIntervention({ departement: "38", ville: "Grenoble", afficherVille: true });
    expect(noms(g)[0]).toBe("Grenoble");
  });

  it("région introuvable : null, jamais devinée", () => {
    expect(zoneIntervention({})).toBeNull();
    expect(zoneIntervention({ departement: "ZZ" })).toBeNull();
  });

  it("région donnée par son nom ou son slug", () => {
    expect(zoneIntervention({ region: "Pays de la Loire" })?.regionSlug).toBe("pays-de-la-loire");
    expect(zoneIntervention({ region: "bretagne" })?.regionNom).toBe("Bretagne");
  });

  it("Corse, Île-de-France et outre-mer", () => {
    expect(noms(zoneIntervention({ departement: "2A" }))).toEqual(
      expect.arrayContaining(["Ajaccio", "Bastia"]),
    );
    expect(zoneIntervention({ departement: "2B" })?.departements.map((d) => d.code)).toEqual([
      "2A",
      "2B",
    ]);
    const idf = zoneIntervention({ departement: "75", ville: "Paris", afficherVille: true });
    expect(idf?.regionNom).toBe("Île-de-France");
    expect(idf?.departements).toHaveLength(8);
    const re = zoneIntervention({ departement: "974" });
    expect(re?.regionSlug).toBe("la-reunion");
    expect(noms(re)).toEqual(expect.arrayContaining(["Saint-Denis", "Saint-Pierre"]));
    expect(re?.villes.every((v) => !v.page)).toBe(true);
  });

  it("chaque région : 6 à 10 villes, préfecture incluse, sans doublon, villes de la région", () => {
    for (const r of REGIONS) {
      const v = grandesVillesDeRegion(r.slug);
      expect(v.length, r.slug).toBeGreaterThanOrEqual(6);
      expect(v.length, r.slug).toBeLessThanOrEqual(10);
      expect(new Set(v.map((x) => x.nom)).size, r.slug).toBe(v.length);
      expect(
        v.map((x) => x.nom),
        r.slug,
      ).toContain(r.prefecture);
      expect(departementsDeRegion(r.slug).length, r.slug).toBe(r.departements.length);
    }
  });

  it("phrase de zone", () => {
    const z = zoneIntervention({ departement: "35" });
    expect(phraseZone(z!, { max: 3 })).toMatch(
      /^Intervient dans toute la région Bretagne : Rennes, /,
    );
  });

  it("JSON-LD : région + grandes villes, sans doublon, sans rue", () => {
    const a = areaServedDe({ ville: "Nantes", departement: "44" });
    const villes = a.filter((n) => n["@type"] === "City").map((n) => n["name"]);
    expect(villes).toEqual(expect.arrayContaining(["Nantes", "Angers", "Le Mans"]));
    expect(a).toContainEqual({ "@type": "AdministrativeArea", name: "Pays de la Loire" });
    const cles = a.map((n) => `${n["@type"]}|${n["name"]}`);
    expect(new Set(cles).size).toBe(cles.length);
    expect(JSON.stringify(a)).not.toMatch(/rue|streetAddress/i);
  });

  it("JSON-LD ville masquée : région et grandes villes, pas la ville personnelle", () => {
    const a = areaServedDe({ departement: "44" });
    expect(a).toContainEqual({ "@type": "AdministrativeArea", name: "Pays de la Loire" });
    expect(a).toContainEqual({ "@type": "City", name: "Nantes" });
    expect(JSON.stringify(a)).not.toContain("Pornic");
  });

  it("purge : les pages des grandes villes indexées de la région, sans doublon", () => {
    const c = cheminsZoneCollaborateur({
      departmentCode: "44",
      citySlug: "nantes",
      afficherVille: true,
    });
    expect(c).toContain("/fr/implantations/pays-de-la-loire");
    expect(c).toContain("/fr/implantations/pays-de-la-loire/nantes");
    expect(c).toContain("/fr/implantations/pays-de-la-loire/angers");
    expect(c).toContain("/fr/implantations/pays-de-la-loire/le-mans");
    expect(new Set(c).size).toBe(c.length);
    const masque = cheminsZoneCollaborateur({
      departmentCode: "44",
      citySlug: null,
      afficherVille: false,
    });
    expect(masque).toContain("/fr/implantations/pays-de-la-loire/angers");
  });
});
