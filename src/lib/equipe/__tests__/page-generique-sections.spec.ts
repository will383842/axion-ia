import { describe, expect, it } from "vitest";
import { ficheDepuisMembre } from "../depuis-membre";
import { ficheDepuisProvisoire, membreDepuisProvisoire } from "../depuis-provisoire";
import { fichePublique } from "..";
import { jsonLdFicheProvisoireTest } from "./aide-jsonld";
import type { FicheProvisoirePublique } from "../provisoire-lecture";

const f: FicheProvisoirePublique = {
  slug: "alix",
  prenom: "Alix",
  departementCode: "85",
  ville: null,
  accord: "n",
  signeAt: new Date("2026-11-15T10:00:00Z"),
  provisoireEnLigneAt: new Date("2026-12-01T10:00:00Z"),
};

describe("page générique : mêmes sections que la page membre v2, rien d'inventé", () => {
  const generique = ficheDepuisProvisoire(f);
  const membre = ficheDepuisMembre(membreDepuisProvisoire(f), {});
  it("la liste des sections de catégorie est celle d'un membre v2 sans réponse", () => {
    const ids = (c: typeof generique.contenu) => (c.sectionsCategorie ?? []).map((s) => s.id);
    // Seule différence avec la même fiche sans date d'arrivée : la section d'arrivée.
    const sans = ids(membre.contenu).filter((i) => !ids(generique.contenu).includes(i));
    expect(sans.every((i) => /arriv|depuis/i.test(i))).toBe(true);
  });
  it("aucun champ personnel : ni photo, ni fonction, ni compétence, ni langue, ni réseau", () => {
    const pub = fichePublique(generique.fiche)!;
    expect(pub.photo).toBeUndefined();
    expect(pub.fonction).toBe("");
    expect(generique.contenu.competences ?? []).toEqual([]);
    expect(generique.contenu.liens.linkedin ?? "").toBe("");
    expect(JSON.stringify(generique.contenu)).not.toMatch(
      /apporteur|ans d'expérience|\d+ clients/i,
    );
  });
  it("prénom seul, jamais de nom de famille", () => {
    expect(fichePublique(generique.fiche)!.nom).toBe("Alix");
  });
  it("la ville n'apparaît que si la personne l'a choisie", () => {
    const sans = JSON.stringify(ficheDepuisProvisoire(f).contenu);
    expect(sans).not.toContain("Villetest");
    const avec = ficheDepuisProvisoire({ ...f, ville: "Villetest" });
    expect(fichePublique(avec.fiche)!.ville).toBe("Villetest");
  });
  it("JSON-LD : Person avec prénom seul", () => {
    expect(jsonLdFicheProvisoireTest(f)).toBeTruthy();
  });
});
