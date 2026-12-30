import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { genererFec } from "@/server/qualiopi/financements/fec";
import {
  BASCULE,
  ajouterJoursPiece,
  anneePiece,
  dateFrPiece,
  debutAnneePiece,
  jourPiece,
} from "@/lib/dates-pieces";

const d = (iso: string): Date => new Date(iso);
/** 0 h 30 à Paris. */
const NOUVEL_AN = d("2026-12-31T23:30:00Z");
const ETE = d("2027-06-30T22:30:00Z");
/** 10/10/2027 à 0 h 30 : le délai de 30 jours traverse le passage à l'heure d'hiver. */
const AVANT_HIVER = d("2027-10-09T22:30:00Z");

describe("dates des pièces", () => {
  it("lit les nouvelles pièces à l'heure de Paris", () => {
    expect(dateFrPiece(NOUVEL_AN)).toBe("01/01/2027");
    expect(anneePiece(NOUVEL_AN)).toBe(2027);
    expect(dateFrPiece(ajouterJoursPiece(NOUVEL_AN, 30), NOUVEL_AN)).toBe("31/01/2027");
    expect(jourPiece(ETE)).toBe("2027-07-01");
    expect(dateFrPiece(ajouterJoursPiece(ETE, 30), ETE)).toBe("31/07/2027");
  });

  it("ne perd pas un jour au changement d'heure", () => {
    expect(jourPiece(AVANT_HIVER)).toBe("2027-10-10");
    const echeance = ajouterJoursPiece(AVANT_HIVER, 30);
    expect(jourPiece(echeance, AVANT_HIVER)).toBe("2027-11-09");
    expect(echeance.toISOString()).toBe("2027-11-08T23:30:00.000Z");
  });

  it("garde en UTC une pièce émise avant la bascule, échéance comprise", () => {
    const ancienne = d("2026-06-30T22:30:00Z");
    expect(dateFrPiece(ancienne)).toBe("30/06/2026");
    const echeance = ajouterJoursPiece(ancienne, 30);
    expect(echeance.toISOString()).toBe("2026-07-30T22:30:00.000Z");
    expect(dateFrPiece(echeance, ancienne)).toBe("30/07/2026");
    // Échéance postérieure à la bascule : l'émission décide toujours.
    const veille = d("2026-12-30T23:30:00Z");
    expect(dateFrPiece(d("2027-01-29T23:30:00Z"), veille)).toBe("29/01/2027");
    expect(anneePiece(veille)).toBe(2026);
  });

  it("bascule à l'instant dit", () => {
    expect(BASCULE.toISOString()).toBe("2026-12-31T11:00:00.000Z");
  });

  it("borne les exercices sur le même calendrier que les pièces", () => {
    expect(debutAnneePiece(2026).toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(debutAnneePiece(2027).toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(debutAnneePiece(2028).toISOString()).toBe("2027-12-31T23:00:00.000Z");
  });
});

describe("émetteurs de pièces", () => {
  const FICHIERS = [
    "server/qualiopi/financements/facture-libre.ts",
    "server/qualiopi/financements/facturation-service.ts",
    "server/qualiopi/financements/facture-formation-emission.ts",
    "server/qualiopi/financements/plan-recurrent.ts",
    "server/qualiopi/financements/conditions-client.ts",
    "server/qualiopi/financements/fec.ts",
    "server/qualiopi/financements/facture-envoi-email.ts",
    "server/qualiopi/coaching-1to1/facturation-1to1.ts",
    "server/actions/qualiopi/factures-inter.ts",
    "server/qualiopi/remuneration/autofacturation.ts",
    "server/qualiopi/financements/e-invoicing/cii.ts",
  ];

  it.each(FICHIERS)("%s ne date rien sans passer par dates-pieces", (fichier) => {
    const source = readFileSync(`src/${fichier}`, "utf8");
    expect(source).not.toMatch(
      /get(UTC)?(FullYear|Month|Date)\(|toLocaleDateString\(|\.set(UTC)?Date\(/,
    );
    expect(source).toContain('from "@/lib/dates-pieces"');
  });

  // Ce module garde des dates à l'heure de Paris et un `Date.UTC` de libellé de période :
  // seules l'année de la série et la lecture UTC lui sont interdites.
  it("l'autofacture prend l'année de sa série sur le calendrier des pièces", () => {
    const source = readFileSync("src/server/qualiopi/remuneration/autofacture-emission.ts", "utf8");
    expect(source).not.toMatch(/get(UTC)?FullYear\(/);
    const series = [...source.matchAll(/nextNumero\("autofacture",\s*([^,]+),/g)].map((m) => m[1]);
    expect(series).toEqual(["annee", "anneePiece(maintenant)"]);
    expect(source).toContain("const annee = anneePiece(maintenant);");
  });

  it.each([
    ["server/actions/qualiopi/facturation-hub.ts", "exporterFecAction"],
    ["server/actions/qualiopi/financements.ts", "exportComptaCsvAction"],
  ])("%s borne l'exercice de %s sur le calendrier des pièces", (fichier, action) => {
    const source = readFileSync(`src/${fichier}`, "utf8");
    const debut = source.indexOf(`export async function ${action}(`);
    expect(debut).toBeGreaterThan(-1);
    const suivante = source.indexOf("\nexport ", debut + 1);
    const corps = source.slice(debut, suivante === -1 ? undefined : suivante);
    expect(corps).toContain("debutAnneePiece(annee)");
    expect(corps).toContain("debutAnneePiece(annee + 1)");
    expect(corps).not.toMatch(/Date\.UTC|new Date\(|get(UTC)?FullYear\(/);
  });

  it("le FEC porte le jour imprimé sur la pièce", () => {
    const piece = (numero: string, dateEmission: Date) => ({
      numero,
      dateEmission,
      clientNom: "Essai",
      montantHtCents: 100,
      montantTvaCents: 20,
      montantTtcCents: 120,
    });
    const fec = genererFec([piece("A", NOUVEL_AN), piece("B", d("2026-06-30T22:30:00Z"))], []);
    expect(fec).toContain("20270101");
    expect(fec).toContain("20260630");
    expect(fec).not.toContain("20261231");
  });
});
