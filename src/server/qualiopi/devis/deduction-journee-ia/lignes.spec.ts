/** Ligne négative typée : schémas serveur et écran, payload partenaire, total HT. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/qualiopi/config/site-settings", () => ({ getQualiopiConfig: vi.fn() }));

import {
  lignesVersFormulaire,
  separerDeduction,
} from "@/components/admin/qualiopi/devis-edition-lignes";
import { TYPE_LIGNE_DEDUCTION_JOURNEE_IA } from "@/server/partners/payloads";
import { entreeDevisClassiqueSchema, totalHtClassiqueCents } from "../champs-classiques";
import { problemesLignesDeduction } from "./lignes";
import { TYPE_LIGNE_DEDUCTION } from "./regle";

const JOURNEE = "11111111-1111-4111-8111-111111111111";
const CLIENT = "22222222-2222-4222-8222-222222222222";
const mep = (prix = 600_000, extra = {}) => ({
  designation: "Mise en place de l'automatisation",
  quantite: 1,
  prixUnitaireHtCents: prix,
  ...extra,
});
const deduction = (prix = -149_000, extra = {}) => ({
  designation: "Déduction Journée IA du 14/11/2026 (AXI-DEV-2026-041) — CGV art. 47.7",
  quantite: 1,
  prixUnitaireHtCents: prix,
  type: TYPE_LIGNE_DEDUCTION,
  journeeDevisId: JOURNEE,
  ...extra,
});
const parse = (lignes: unknown[]) =>
  entreeDevisClassiqueSchema.safeParse({ clientId: CLIENT, lignes });

describe("schéma serveur : la déduction ne mord jamais sur l'abonnement (CGV art. 47.7)", () => {
  const abo = (designation: string, prix = 30_000, quantite = 12) => ({
    designation,
    quantite,
    prixUnitaireHtCents: prix,
  });
  it("1 000 € de mise en place + « Accès plateforme 300 €/mois » × 12 : déduction de 1 490 € refusée", () => {
    const r = parse([mep(100_000), abo("Accès plateforme 300 €/mois"), deduction()]);
    expect(r.success).toBe(false);
  });
  it.each([
    "Utilisation mensuelle de l'outil",
    "Forfait IA moyen (jetons) — 12 mois",
    "Redevance mensuelle",
  ])("« %s » : l'abonnement ne compte pas dans le plafond", (libelle) => {
    expect(parse([mep(100_000), abo(libelle), deduction()]).success).toBe(false);
    expect(parse([mep(100_000), abo(libelle), deduction(-100_000)]).success).toBe(true);
  });
  it("problemesLignesDeduction : même refus, message du plafond", () => {
    const p = problemesLignesDeduction([
      { ...mep(100_000) },
      { ...abo("Mensualité outil") },
      { ...deduction() },
    ]);
    expect(p.join(" ")).toMatch(/dépasser le prix de mise en place/);
  });
});

describe("commission partenaire (règle 8 du plan) : question ouverte", () => {
  // `payloadDevisSigne` envoie les lignes AVANT déduction : la commission d'une offre à pourcentage
  // de lignes n'est pas réduite. À trancher avec Axion Partners (contrat v4) AVANT D8 ; ce test
  // sera alors écrit. Interrupteur éteint : aucun effet tant que la déduction n'est pas allumée.
  it.todo("commission apporteur calculée sur le montant après déduction");
});

describe("schéma serveur des lignes", () => {
  it("ligne ordinaire négative : refusée (inchangé)", () => {
    expect(parse([mep(), mep(-100)]).success).toBe(false);
  });
  it("ligne ordinaire à prix nul ou positif : acceptée (inchangé)", () => {
    expect(parse([mep(0), mep()]).success).toBe(true);
  });
  it("une ligne de déduction valide est acceptée et réduit le total HT", () => {
    const r = parse([mep(), deduction()]);
    expect(r.success).toBe(true);
    if (r.success) expect(totalHtClassiqueCents(r.data.lignes)).toBe(451_000);
  });
  it("le type n'est pas perdu au parsing", () => {
    const r = parse([mep(), deduction()]);
    expect(r.success && r.data.lignes[1]?.type).toBe(TYPE_LIGNE_DEDUCTION);
  });
  it("deux lignes de déduction : refusées", () => {
    expect(parse([mep(), deduction(), deduction()]).success).toBe(false);
  });
  it("déduction supérieure à la base de mise en place : refusée", () => {
    expect(parse([mep(100_000), deduction(-149_000)]).success).toBe(false);
  });
  it("déduction positive, de quantité 2 ou sans journée : refusée", () => {
    expect(parse([mep(), deduction(149_000)]).success).toBe(false);
    expect(parse([mep(), deduction(-149_000, { quantite: 2 })]).success).toBe(false);
    expect(parse([mep(), deduction(-149_000, { journeeDevisId: undefined })]).success).toBe(false);
  });
  it("type inconnu : refusé", () => {
    expect(parse([mep(), deduction(-1, { type: "remise" })]).success).toBe(false);
  });
  it("TVA : la déduction porte le taux des lignes de mise en place", () => {
    expect(
      parse([mep(600_000, { tauxTvaPercent: 20 }), deduction(-149_000, { tauxTvaPercent: 20 })])
        .success,
    ).toBe(true);
    expect(parse([mep(600_000, { tauxTvaPercent: 20 }), deduction(-149_000)]).success).toBe(false);
    expect(
      parse([mep(600_000, { tauxTvaPercent: 20 }), deduction(-149_000, { tauxTvaPercent: 0 })])
        .success,
    ).toBe(false);
  });
  it("taux de TVA différents sur la mise en place : déduction refusée", () => {
    const p = problemesLignesDeduction([
      { ...mep(300_000), tauxTvaPercent: 20 },
      { ...mep(300_000), tauxTvaPercent: 10 },
      { ...deduction(), tauxTvaPercent: 20 },
    ]);
    expect(p.length).toBeGreaterThan(0);
  });
  it("sans ligne de déduction, l'ensemble ne dit rien", () => {
    expect(problemesLignesDeduction([mep()])).toEqual([]);
  });
});

describe("schéma écran (édition d'un brouillon)", () => {
  it("lecture d'un devis ordinaire : inchangée", () => {
    expect(lignesVersFormulaire([mep()])).toHaveLength(1);
  });
  it("une ligne négative non typée rend les lignes illisibles", () => {
    expect(lignesVersFormulaire([mep(), mep(-5)])).toBeNull();
  });
  it("devis avec déduction : le formulaire ne s'ouvre pas (il l'écraserait), le bloc la lit", () => {
    expect(lignesVersFormulaire([mep(), deduction()])).toBeNull();
    const s = separerDeduction([mep(), deduction()]);
    expect(s?.lignes).toHaveLength(1);
    expect(s?.deduction).toMatchObject({ prixUnitaireHtCents: -149_000, journeeDevisId: JOURNEE });
  });
  it("un taux de TVA propre à une ligne ordinaire reste refusé", () => {
    expect(lignesVersFormulaire([mep(600_000, { tauxTvaPercent: 20 })])).toBeNull();
  });
  it("deux déductions : illisible", () => {
    expect(separerDeduction([mep(), deduction(), deduction()])).toBeNull();
  });
});

describe("contrat partenaire", () => {
  it("la constante recopiée côté partenaires égale celle de la règle", () => {
    expect(TYPE_LIGNE_DEDUCTION_JOURNEE_IA).toBe(TYPE_LIGNE_DEDUCTION);
  });
});
