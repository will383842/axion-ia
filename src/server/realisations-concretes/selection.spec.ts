import { describe, expect, it } from "vitest";
import {
  choisirSituations,
  indexer,
  MARQUEUR_SITUATIONS,
  PLAFOND_CARACTERES_BLOC,
  serialiserSituations,
} from "./selection";
import type { RealisationConcrete } from "./types";

const fiche = (
  id: string,
  lot: string,
  pourQui: string,
  extra: Partial<RealisationConcrete> = {},
) =>
  ({
    id,
    titre: `Titre ${id}`,
    lot,
    section: "Section",
    vecu: `Vécu ${id}`,
    miseEnPlace: `Mise en place ${id}`,
    changement: `Changement ${id}`,
    resultats: ["Marge"],
    validation: `Validation ${id}`,
    pourQui,
    ligneDevis: `LIGNE-DEVIS-SECRETE-${id}`,
    ...extra,
  }) as RealisationConcrete;

const CATALOGUE = [
  fiche("B1", "lot-1", "Entreprises du bâtiment"),
  fiche("B2", "lot-1", "Second œuvre, chantier"),
  fiche("B3", "lot-1", "Travaux publics"),
  fiche("B4", "lot-2", "Chantiers du bâtiment"),
  fiche("R1", "lot-3", "Restaurant ou hôtel"),
  fiche("C1", "lot-3", "Cabinet comptable"),
  fiche("S1", "lot-7", "Toute organisation"),
  fiche("S2", "lot-7", "Toute organisation"),
  fiche("S3", "lot-7", "Toute organisation"),
  fiche("S4", "lot-7", "Toute organisation"),
  fiche("A1", "lot-10", "Association"),
];

describe("indexer", () => {
  it("secteurs, tailles et public collectif", () => {
    expect(indexer(CATALOGUE[0]!).secteurs).toEqual(["btp_immobilier"]);
    expect(indexer(fiche("X", "lot-9", "Cabinet comptable")).tailles).toEqual([
      "PME",
      "ETI",
      "GRANDE_ENTREPRISE",
    ]);
    expect(indexer(fiche("X", "lot-5", "Artisan")).tailles).toEqual(["TPE"]);
    expect(indexer(fiche("X", "lot-5", "Un groupe")).tailles).toEqual(["ETI", "GRANDE_ENTREPRISE"]);
    expect(indexer(fiche("X", "lot-5", "Sans indice")).tailles).toEqual([]);
    expect(indexer(CATALOGUE.at(-1)!).organisationsCollectives).toBe(true);
  });
});

describe("indexer : secteurs", () => {
  it("un mot court se cherche en mot entier : « intéressante » n'est pas la santé", () => {
    expect(indexer(fiche("X", "lot-5", "Une offre intéressante")).secteurs).toEqual([]);
    expect(indexer(fiche("X", "lot-5", "Établissements de santé")).secteurs).toEqual([
      "sante_medecine",
    ]);
    expect(indexer(fiche("X", "lot-5", "Cafés et hôtels")).secteurs).toEqual([
      "restauration_hotellerie",
    ]);
  });
  it("« immobilier » est du secteur btp_immobilier", () => {
    expect(indexer(fiche("X", "lot-5", "Agence immobilier")).secteurs).toContain("btp_immobilier");
  });
});

describe("choisirSituations", () => {
  it("un secteur demandé et présent : aucune fiche d'un autre secteur ne passe devant", () => {
    const c = [
      // Autre secteur, mais plus de points de sujet et de taille que les fiches du bon secteur.
      fiche("J1", "lot-1", "Avocat, notaire PME", { titre: "devis chantier relance" }),
      fiche("J2", "lot-2", "Avocat PME", { titre: "devis chantier relance" }),
      fiche("B1", "lot-3", "Entreprises du bâtiment"),
      fiche("G1", "lot-7", "Toute organisation"),
    ];
    const r = choisirSituations(c, {
      secteur: "btp_immobilier",
      taille: "PME",
      sujet: "devis chantier relance",
      graine: "g",
    });
    expect(r[0]?.id).toBe("B1");
    expect(r.map((f) => f.id)).not.toContain("J1");
    expect(r.map((f) => f.id)).not.toContain("J2");
  });
  it("secteur valide sans fiche correspondante : la taille départage", () => {
    const c = [
      fiche("T1", "lot-1", "Artisan"),
      fiche("P1", "lot-2", "PME industrielle"),
      fiche("B1", "lot-3", "Entreprises du bâtiment"),
    ];
    const r = choisirSituations(c, { secteur: "juridique", taille: "TPE", graine: "g" });
    expect(r[0]?.id).toBe("T1");
  });
  it("une fiche sans indice de taille ne reçoit pas le point de taille", () => {
    const c = [fiche("N1", "lot-1", "Sans indice"), fiche("T1", "lot-2", "Artisan")];
    expect(choisirSituations(c, { taille: "PME", graine: "g" }).map((f) => f.id)).not.toContain(
      "N1",
    );
    expect(choisirSituations(c, { taille: "TPE", graine: "g" }).map((f) => f.id)).toEqual(["T1"]);
  });
  it("le plafond de 2 par lot est complété pour atteindre 3 fiches", () => {
    const c = [
      fiche("B1", "lot-1", "Bâtiment"),
      fiche("B2", "lot-1", "Bâtiment"),
      fiche("B3", "lot-1", "Bâtiment"),
    ];
    expect(choisirSituations(c, { secteur: "btp_immobilier", graine: "g" })).toHaveLength(3);
  });
  it("BTP : choisit des fiches du bâtiment, au plus 2 du même lot", () => {
    const r = choisirSituations(CATALOGUE, { secteur: "btp_immobilier", graine: "g" });
    expect(r.length).toBeLessThanOrEqual(3);
    expect(r.every((f) => f.id.startsWith("B"))).toBe(true);
    for (const lot of ["lot-1", "lot-2"])
      expect(r.filter((f) => f.lot === lot).length).toBeLessThanOrEqual(2);
  });
  it("même entrée, même sortie ; une autre graine change l'ordre à égalité", () => {
    const crit = { secteur: "btp_immobilier" as const, graine: "a" };
    expect(choisirSituations(CATALOGUE, crit)).toEqual(choisirSituations(CATALOGUE, crit));
    const ordres = new Set(
      ["a", "b", "c", "d", "e", "f"].map((g) =>
        choisirSituations(CATALOGUE, { secteur: "btp_immobilier", graine: g }, 4)
          .map((f) => f.id)
          .join(),
      ),
    );
    expect(ordres.size).toBeGreaterThan(1);
  });
  it("repli : lot-7 seulement", () => {
    const r = choisirSituations(CATALOGUE, { graine: "g" });
    expect(r).toHaveLength(3 /* 2 du même lot, puis complément jusqu'à 3 */);
    expect(r.every((f) => f.lot === "lot-7")).toBe(true);
  });
  it("association : fiches du lot-10 ; sujet : mots du titre", () => {
    expect(choisirSituations(CATALOGUE, { organisation: "association", graine: "g" })[0]?.id).toBe(
      "A1",
    );
    const c = [fiche("T1", "lot-4", "x", { titre: "Planification des tournées" }), ...CATALOGUE];
    expect(choisirSituations(c, { sujet: "tournées de livraison", graine: "g" })[0]?.id).toBe("T1");
  });
});

describe("serialiserSituations", () => {
  it("plafonne le bloc à ~3 000 caractères, sans fiche coupée", () => {
    const grosses = Array.from({ length: 3 }, (_, i) =>
      fiche(`G${i}`, "lot-1", "x", {
        vecu: "v".repeat(400),
        miseEnPlace: "m".repeat(400),
        changement: "c".repeat(400),
        validation: "w".repeat(400),
      }),
    );
    const bloc = serialiserSituations(grosses);
    expect(PLAFOND_CARACTERES_BLOC).toBe(3000);
    expect(bloc.length).toBeLessThanOrEqual(PLAFOND_CARACTERES_BLOC);
    expect(bloc.split("Avant : ").length - 1).toBeLessThan(3);
    expect(bloc).toContain("Avant : ");
  });
  it("porte le marqueur, les règles, sans ligne de devis ni « Pour qui »", () => {
    const bloc = serialiserSituations([
      CATALOGUE[0]!,
      fiche("L", "lot-1", "Pour X", { vecu: "a".repeat(900) }),
    ]);
    expect(bloc.startsWith(MARQUEUR_SITUATIONS)).toBe(true);
    expect(bloc).toContain("exemples types");
    expect(bloc).toContain("Avant : ");
    expect(bloc).not.toContain("LIGNE-DEVIS-SECRETE");
    expect(bloc).not.toContain("Entreprises du bâtiment");
    expect(bloc).not.toContain("a".repeat(401));
  });
});
