import { beforeEach, describe, expect, it, vi } from "vitest";

// B1 de l'audit argent : après l'enregistrement de l'avenant 2.8, la grille de la ligne doit être
// la v3 (1 000 € de plafond pour une formation de 3 jours, coaching et conférence à 0 €, 15 % pour
// le développement web) — et non plus la v2 du contrat 2.6. Un avenant seulement `accepte` (ou
// refusé) ne change rien : seule la date d'effet d'un avenant ENREGISTRÉ compte (art. 13.5).

const E = new Date("2026-12-15T10:00:00Z");
const APPORTEUR = "00000000-0000-4000-8000-000000000001";
const PRESENTATION = "00000000-0000-4000-8000-0000000000p1";
const FACTURE = "00000000-0000-4000-8000-0000000000f1";

type Avenant = {
  apporteurId: string;
  statut: string;
  enregistreAt: Date | null;
  versionCible: string;
  texteAvenant?: string;
};

const etat = vi.hoisted(() => ({
  avenants: [] as Avenant[],
  recueAt: new Date("2026-12-20T10:00:00Z"),
  emiseAt: new Date("2027-01-05T10:00:00Z"),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    factureFormation: {
      findUnique: vi.fn(async () => ({ emiseAt: etat.emiseAt, devis: { acceptedAt: null } })),
    },
    presentationEntreprise: {
      findUnique: vi.fn(async () => ({
        recueAt: etat.recueAt,
        apporteurId: "00000000-0000-4000-8000-000000000001",
        apporteur: { signatureApporteur: { version: "2.6" } },
      })),
    },
    apporteurAvenant: {
      findMany: vi.fn(async ({ where }: { where: { statut?: string } }) =>
        where.statut === undefined
          ? etat.avenants
          : etat.avenants.filter((a) => a.statut === where.statut),
      ),
    },
  },
}));

import { grilleDeLaLigne } from "../commissions";
import { calculerCommissionSelonGrilleAvecRegle, type CalculCommission } from "../regles";

const enregistre = (enregistreAt: Date = E): Avenant => ({
  apporteurId: APPORTEUR,
  statut: "enregistre",
  enregistreAt,
  versionCible: "2.8",
  texteAvenant: "Texte de l'avenant.",
});

const grille = () => grilleDeLaLigne({ presentationId: PRESENTATION, factureId: FACTURE });

const montant = (c: CalculCommission) => (c.statut === "calculee" ? c.montantCents : c.statut);

const cas = [
  {
    nom: "formation 3 jours, 5 700 € HT",
    e: {
      activite: "formation" as const,
      palier: "formation-generale-3j-plus",
      factureHtCents: 570_000,
      quantite: 3,
    },
    v3: 100_000,
    v2: 150_000,
  },
  {
    nom: "formation 3 jours, remise de 10 % (5 130 € HT)",
    e: {
      activite: "formation" as const,
      palier: "formation-generale-3j-plus",
      factureHtCents: 513_000,
      quantite: 3,
    },
    v3: 90_000,
    v2: 135_000,
  },
  {
    nom: "avoir partiel, net 3 990 € HT",
    e: {
      activite: "formation" as const,
      palier: "formation-generale-3j-plus",
      factureHtCents: 399_000,
      quantite: 3,
    },
    v3: 70_000,
    v2: 105_000,
  },
  {
    nom: "coaching, 1 390 € HT",
    e: { activite: "un_a_un" as const, factureHtCents: 139_000 },
    v3: "aucune",
    v2: 41_700,
  },
  {
    nom: "conférence, 2 400 € HT",
    e: { activite: "conference" as const, factureHtCents: 240_000 },
    v3: "aucune",
    v2: 50_000,
  },
  {
    nom: "site web, 3 000 € HT",
    e: { activite: "site_web" as const, factureHtCents: 300_000 },
    v3: 45_000,
    v2: "aucune",
  },
];

beforeEach(() => {
  etat.avenants.length = 0;
  etat.recueAt = new Date("2026-12-20T10:00:00Z");
  etat.emiseAt = new Date("2027-01-05T10:00:00Z");
});

describe("grille d'une ligne : avenant 2.8 ENREGISTRÉ lu en base", () => {
  it("sans avenant enregistré : contrat 2.6 inchangé, grille v2 (formation 3 j 5 700 € → 1 500 €)", async () => {
    const g = await grille();
    expect(g.grille).toBe("v2");
    expect(
      montant(
        calculerCommissionSelonGrilleAvecRegle({
          activite: "formation",
          palier: "formation-generale-3j-plus",
          factureHtCents: 570_000,
          quantite: 3,
          grille: g.grille!,
        }).calcul,
      ),
    ).toBe(150_000);
  });

  it("un avenant seulement ACCEPTÉ (non enregistré) ne bascule pas : grille v2", async () => {
    etat.avenants.push({
      apporteurId: APPORTEUR,
      statut: "accepte",
      enregistreAt: null,
      versionCible: "2.8",
    });
    expect((await grille()).grille).toBe("v2");
  });

  it("un avenant REFUSÉ ne bascule pas : grille v2", async () => {
    etat.avenants.push({
      apporteurId: APPORTEUR,
      statut: "decline",
      enregistreAt: null,
      versionCible: "2.8",
    });
    expect((await grille()).grille).toBe("v2");
  });

  it.each(cas)("avenant enregistré : $nom → $v3", async ({ e, v3 }) => {
    etat.avenants.push(enregistre());
    const g = await grille();
    expect(g.grille).toBe("v3");
    expect(
      montant(calculerCommissionSelonGrilleAvecRegle({ ...e, grille: g.grille! }).calcul),
    ).toBe(v3);
  });

  it.each(cas)("sans avenant enregistré : $nom reste en v2 → $v2", async ({ e, v2 }) => {
    const g = await grille();
    expect(g.grille).toBe("v2");
    expect(
      montant(calculerCommissionSelonGrilleAvecRegle({ ...e, grille: g.grille! }).calcul),
    ).toBe(v2);
  });

  it("art. 13.5 : déclaration ANTÉRIEURE à la date d'effet → la grille signée (v2) reste", async () => {
    etat.avenants.push(enregistre());
    // 14/12/2026, 23:59:59.999 heure de Paris : avant le début du jour de l'effet.
    etat.recueAt = new Date("2026-12-14T22:59:59.999Z");
    expect((await grille()).grille).toBe("v2");
  });

  it("déclaration le jour de l'enregistrement, avant son heure → grille v3", async () => {
    etat.avenants.push(enregistre());
    // 15/12/2026, 10:00 heure de Paris, avant l'enregistrement de 11:00 : l'effet est à 00:00.
    etat.recueAt = new Date("2026-12-15T09:00:00Z");
    expect((await grille()).grille).toBe("v3");
  });

  it("déclaration à la date d'effet (borne incluse) → grille v3", async () => {
    etat.avenants.push(enregistre());
    etat.recueAt = new Date("2026-12-14T23:00:00Z"); // 15/12/2026, 00:00 heure de Paris
    expect((await grille()).grille).toBe("v3");
  });

  it("art. 13.5 : commande signée AVANT la date d'effet → la grille signée (v2) reste", async () => {
    etat.avenants.push(enregistre());
    etat.emiseAt = new Date("2026-12-14T22:59:59.999Z");
    expect((await grille()).grille).toBe("v2");
  });

  it("commande signée le jour de l'enregistrement, avant son heure → grille v3", async () => {
    etat.avenants.push(enregistre());
    etat.emiseAt = new Date("2026-12-15T09:00:00Z");
    expect((await grille()).grille).toBe("v3");
  });
});
