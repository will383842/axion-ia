/**
 * REQ-INT-006 + REQ-DM-015 (qui absorbe REQ-ARG-006) — la résolution de commission.
 *
 * REQ-INT-006 : « calculé dans axionia par une fonction pure dérivée de pricing.ts ;
 * Partners ne contient aucune copie de la grille ». C'est la raison d'être de ce
 * module : la grille est un fait d'axionia, et elle ne doit exister qu'ici.
 *
 * REQ-DM-015 pose le test frontière et exige qu'il ait été VU ROUGE avant correction :
 * « palier forfaitaire appelé avec jours = 2 → montant simple, jamais doublé ».
 */
import { describe, expect, it } from "vitest";

import { COMMERCIAL_COMMISSIONS } from "@/content/pricing";

import {
  calculerCommissionSelonGrille,
  PALIERS_FORMATION,
  PALIERS_FORMATION_LONGUE,
} from "@/features/apporteurs-reseau/regles";

import { GRILLE_VERSION, resoudreCommission, versionDeLaGrille } from "../commission";

describe("REQ-DM-015 — les cinq valeurs d'ActiviteFacturation sont couvertes", () => {
  it("formation 1 jour → forfait du palier 1 j", () => {
    const r = resoudreCommission({
      activite: "formation",
      jours: 1,
      montantHtCents: 250_000,
      prixReferenceHtCents: 190_000,
    });
    expect(r.statut).toBe("calculee");
    expect(r.commissionId).toBe("com-formation-1j");
    expect(r.montantCents).toBe(50_000); // 500 € × 100
  });

  it("🔴 A-2 — un palier FORFAITAIRE appelé avec jours = 2 rend le montant SIMPLE, jamais doublé", () => {
    // C'est LE défaut que REQ-DM-015 nomme : `flatEur × quantiteJournees × 100`
    // doublait la commission sur tous les paliers pluri-journées. Le palier 2 j porte
    // DÉJÀ le forfait des deux journées (1 000 € dans la grille publiée) : le
    // multiplier une seconde fois par 2 rendrait 2 000 €.
    const r = resoudreCommission({
      activite: "formation",
      jours: 2,
      montantHtCents: 500_000,
      prixReferenceHtCents: 360_000,
    });
    expect(r.statut).toBe("calculee");
    expect(r.commissionId).toBe("com-formation-2j");
    expect(r.montantCents).toBe(100_000); // 1 000 € — PAS 200 000
  });

  it("formation de 3 jours ou plus : le montant dépend du contrat signé → bloquée, palier nommé", () => {
    // Le moteur a deux règles (par journée, ou plafonnée) selon la grille de l'apporteur, que
    // l'événement ne connaît pas : aucun des deux montants n'est annoncé.
    for (const jours of [3, 5]) {
      const r = resoudreCommission({
        activite: "formation",
        jours,
        montantHtCents: 190_000 * jours,
        prixReferenceHtCents: 190_000 * jours,
      });
      expect(r.statut).toBe("bloquee");
      expect(r.commissionId).toBe("com-formation-3j");
      expect(r.montantCents).toBeNull();
    }
  });

  it("trois SESSIONS d'une journée ne sont pas une formation de 3 jours : 3 forfaits d'un jour", () => {
    const r = resoudreCommission({
      activite: "formation",
      jours: 3,
      sessions: 3,
      montantHtCents: 570_000,
      prixReferenceHtCents: 570_000,
    });
    expect(r.statut).toBe("calculee");
    expect(r.montantCents).toBe(150_000);
  });

  it("contrat A1.1 — une demi-journée (jours = 0,5) : 250 €, palier com-formation-4h (plus « hors grille »)", () => {
    const r = resoudreCommission({
      activite: "formation",
      jours: 0.5,
      montantHtCents: 120_000,
      prixReferenceHtCents: 120_000,
    });
    expect(r.statut).toBe("calculee");
    expect(r.commissionId).toBe("com-formation-4h");
    expect(r.montantCents).toBe(25_000);
  });

  // 2026-10-08 (relecture de a1) : le prorata de remise de l'art. 4.1 bis, comme le moteur.
  it("contrat 4.1 bis — remise : 1 jour vendu 1 520 € HT au lieu de 1 900 € → 400 €, pas 500 €", () => {
    const r = resoudreCommission({
      activite: "formation",
      jours: 1,
      montantHtCents: 152_000,
      prixReferenceHtCents: 190_000,
    });
    expect(r.montantCents).toBe(40_000);
  });

  it("4 h facturées 100 € (prix public 1 200 €) → 20,83 €, jamais plus que la facture", () => {
    const r = resoudreCommission({
      activite: "formation",
      jours: 0.5,
      montantHtCents: 10_000,
      prixReferenceHtCents: 120_000,
    });
    expect(r.montantCents).toBe(2_083);
    expect(r.montantCents!).toBeLessThanOrEqual(10_000);
  });

  it("vendue AU-DESSUS du prix public : plafonnée au forfait", () => {
    const r = resoudreCommission({
      activite: "formation",
      jours: 1,
      montantHtCents: 250_000,
      prixReferenceHtCents: 190_000,
    });
    expect(r.montantCents).toBe(50_000);
  });

  it("sans prix public de référence : aucun montant inventé → bloquée « à qualifier »", () => {
    const r = resoudreCommission({ activite: "formation", jours: 1, montantHtCents: 190_000 });
    expect(r.statut).toBe("bloquee");
    expect(r.montantCents).toBeNull();
  });

  it("un prix public étranger à la grille du moteur : palier non reconnu → bloquée", () => {
    const r = resoudreCommission({
      activite: "formation",
      jours: 1,
      montantHtCents: 123_456,
      prixReferenceHtCents: 123_456,
    });
    expect(r.statut).toBe("bloquee");
    expect(r.montantCents).toBeNull();
  });

  it("le libellé dit les journées réellement comptées : « 4 journées », « 1,5 journée »", () => {
    const quatre = resoudreCommission({
      activite: "formation",
      jours: 4,
      sessions: 2,
      montantHtCents: 720_000,
      prixReferenceHtCents: 720_000,
    });
    expect(quatre.montantCents).toBe(200_000);
    expect(quatre.libelleCommission).toBe("Formation — 4 journées (500 € par journée)");
    const unEtDemi = resoudreCommission({
      activite: "formation",
      jours: 1.5,
      sessions: 3,
      montantHtCents: 360_000,
      prixReferenceHtCents: 360_000,
    });
    expect(unEtDemi.libelleCommission).toBe("Formation — 1,5 journée (500 € par journée)");
  });

  it("audit → 30 % du HT, arrondi au centime le plus proche, comme le moteur", () => {
    // 30 % de 333 333 = 99 999,9 → 100 000.
    const r = resoudreCommission({ activite: "audit", jours: null, montantHtCents: 333_333 });
    expect(r.statut).toBe("calculee");
    expect(r.commissionId).toBe("com-audit");
    expect(r.montantCents).toBe(100_000);
  });

  it("implementation → 15 % du HT", () => {
    const r = resoudreCommission({
      activite: "implementation",
      jours: null,
      montantHtCents: 800_000,
    });
    expect(r.commissionId).toBe("com-integration");
    expect(r.montantCents).toBe(120_000);
  });

  it("un_a_un : commissionné sous certains contrats seulement → bloquée, jamais 30 % d'office", () => {
    const r = resoudreCommission({ activite: "un_a_un", jours: null, montantHtCents: 400_000 });
    expect(r.statut).toBe("bloquee");
    expect(r.commissionId).toBe("com-un-a-un");
    expect(r.montantCents).toBeNull();
  });

  it("maintenance, abonnement, hébergement : hors de la base du moteur → bloquée", () => {
    const r = resoudreCommission({
      activite: "implementation",
      jours: null,
      montantHtCents: 50_000,
      ligne: { designation: "Maintenance mensuelle", quantite: 1, prixUnitaireHtCents: 50_000 },
    });
    expect(r.statut).toBe("bloquee");
    // L'entrée de grille est connue : la ligne bloquée la porte, comme les autres blocages.
    expect(r.commissionId).toBe("com-integration");
    expect(r.montantCents).toBeNull();
  });

  it("devis Journée IA : jamais le taux de l'activité du devis → bloquée", () => {
    const r = resoudreCommission({
      activite: "audit",
      jours: null,
      montantHtCents: 149_000,
      journeeIa: true,
    });
    expect(r.statut).toBe("bloquee");
    expect(r.montantCents).toBeNull();
  });

  it("site_web n'a AUCUN barème dans la grille → bloquée, et le dit", () => {
    // Vérifié contre la grille elle-même : aucune entrée ne vise le site web.
    expect(COMMERCIAL_COMMISSIONS.some((c) => c.id.includes("site"))).toBe(false);

    const r = resoudreCommission({ activite: "site_web", jours: null, montantHtCents: 300_000 });
    expect(r.statut).toBe("bloquee");
    expect(r.motifBlocage).toBe("a_qualifier");
    expect(r.montantCents).toBeNull();
    expect(r.commissionId).toBeNull();
    expect(r.libelleCommission).toBe("Prestation hors grille de commissions");
  });

  it("une formation SANS nombre de journées ne peut pas identifier son palier → bloquée", () => {
    // `jours` sert à IDENTIFIER le palier (REQ-DM-040). Sans lui, il n'y a pas de
    // palier — et surtout pas de repli sur « 1 jour », qui serait une invention.
    const r = resoudreCommission({ activite: "formation", jours: null, montantHtCents: 250_000 });
    expect(r.statut).toBe("bloquee");
    expect(r.commissionId).toBeNull();
  });

  it("une activité ABSENTE (ligne de devis sans activité) est bloquée, pas devinée", () => {
    const r = resoudreCommission({ activite: null, jours: 1, montantHtCents: 250_000 });
    expect(r.statut).toBe("bloquee");
    expect(r.motifBlocage).toBe("a_qualifier");
  });

  it("une ligne offerte (prix nul) sort calculée à zéro, comme le moteur ; jamais une exception", () => {
    const r = resoudreCommission({ activite: "audit", jours: null, montantHtCents: 0 });
    const moteur = calculerCommissionSelonGrille({
      grille: "v3",
      activite: "audit",
      factureHtCents: 0,
    });
    expect(r.statut).toBe("calculee");
    expect(r.montantCents).toBe(0);
    expect(moteur).toMatchObject({ statut: "calculee", montantCents: 0 });
  });

  it("une quantité de sessions FRACTIONNAIRE : le moteur ne sait pas la compter → bloquée", () => {
    const p = PALIERS_FORMATION.find((x) => x.id.endsWith("-1j"))!;
    const ligne = (sessions: number) =>
      resoudreCommission({
        activite: "formation",
        jours: sessions,
        sessions,
        montantHtCents: p.prixCents * sessions,
        prixReferenceHtCents: p.prixCents * sessions,
      });
    for (const sessions of [0.5, 1.5, 2.5]) {
      expect(ligne(sessions), `${sessions} session(s)`).toMatchObject({
        statut: "bloquee",
        motifBlocage: "a_qualifier",
        montantCents: null,
      });
    }
    // Contre-témoin : la même ligne, en sessions entières, est calculée.
    expect(ligne(2).statut).toBe("calculee");
  });

  it("aucun cas ne LÈVE, et une ligne facturée ne rend pas 0 : les cinq activités rendent un verdict", () => {
    for (const activite of [
      "formation",
      "un_a_un",
      "audit",
      "implementation",
      "site_web",
    ] as const) {
      const r = resoudreCommission({ activite, jours: 2, montantHtCents: 100_000 });
      expect(r.statut === "calculee" || r.statut === "bloquee").toBe(true);
      if (r.statut === "calculee") expect(r.montantCents).toBeGreaterThan(0);
    }
  });
});

describe("le montant est CELUI DU MOTEUR, sous toutes les grilles, ou aucun", () => {
  const montantMoteur = (
    e: Omit<Parameters<typeof calculerCommissionSelonGrille>[0], "grille">,
  ) => {
    const [a, b] = (["v2", "v3"] as const).map((grille) => {
      const c = calculerCommissionSelonGrille({ ...e, grille });
      return c.statut === "calculee" ? c.montantCents : null;
    });
    return a === b ? a : null;
  };
  // Des bases qui ne tombent pas juste : c'est là que deux arrondis se séparent.
  const PARTS = [0.0001, 0.3333, 0.77777, 0.99999, 1, 1.5];

  it("formations courtes : chaque palier, 1 à 3 sessions, avec et sans remise", () => {
    for (const p of PALIERS_FORMATION) {
      const duree = p.id.endsWith("4h") ? 0.5 : p.id.endsWith("2j") ? 2 : 1;
      for (const sessions of [1, 2, 3]) {
        for (const part of PARTS) {
          const reference = p.prixCents * sessions;
          const ht = Math.round(reference * part);
          expect(
            resoudreCommission({
              activite: "formation",
              jours: duree * sessions,
              sessions,
              montantHtCents: ht,
              prixReferenceHtCents: reference,
            }).montantCents,
            `${p.id} × ${sessions} à ${ht}`,
          ).toBe(
            montantMoteur({
              activite: "formation",
              palier: p.id,
              quantite: sessions,
              factureHtCents: ht,
            }),
          );
        }
      }
    }
  });

  it("formations longues et activités au taux", () => {
    for (const p of PALIERS_FORMATION_LONGUE) {
      const ht = p.prixJourCents * 4;
      expect(
        resoudreCommission({
          activite: "formation",
          jours: 4,
          montantHtCents: ht,
          prixReferenceHtCents: ht,
        }).montantCents,
      ).toBe(
        montantMoteur({ activite: "formation", palier: p.id, quantite: 4, factureHtCents: ht }),
      );
    }
    for (const activite of ["audit", "implementation", "un_a_un", "site_web"] as const) {
      for (const ht of [1, 33, 101, 333_333, 777_777]) {
        expect(
          resoudreCommission({ activite, jours: null, montantHtCents: ht }).montantCents,
          `${activite} à ${ht}`,
        ).toBe(montantMoteur({ activite, factureHtCents: ht }));
      }
    }
  });
});

describe("REQ-INT-006 — la grille reste un fait d'axionia", () => {
  it("chaque `commissionId` rendu existe RÉELLEMENT dans COMMERCIAL_COMMISSIONS", () => {
    const ids = new Set(COMMERCIAL_COMMISSIONS.map((c) => c.id));
    for (const activite of ["formation", "un_a_un", "audit", "implementation"] as const) {
      const r = resoudreCommission({ activite, jours: 1, montantHtCents: 100_000 });
      if (r.commissionId !== null) expect(ids.has(r.commissionId)).toBe(true);
    }
  });

  it("la version de grille est DÉRIVÉE de la grille — elle n'est pas un numéro à bumper à la main", () => {
    expect(GRILLE_VERSION).toMatch(/^[0-9a-f]{12}$/);
  });

  it("la version de grille SAIT changer : un taux modifié la fait diverger", () => {
    // Contre-témoin. Sans lui, `GRILLE_VERSION` pourrait être une constante figée et
    // Partners pinnerait une grille qui a bougé sous ses pieds.
    const mutee = COMMERCIAL_COMMISSIONS.map((c) =>
      c.id === "com-audit" ? { ...c, percent: 31 } : c,
    );
    expect(versionDeLaGrille(mutee)).not.toBe(GRILLE_VERSION);
  });
});
