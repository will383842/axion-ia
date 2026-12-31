/**
 * Tests facture-libre — fonctions PURES (règle TVA par activité, lignes
 * d'avoir, statut d'encaissement). Le flux DB/PDF est couvert par le pattern
 * facturation-service (mêmes briques : numérotation retry, computeTotauxFacture,
 * generateDocument) — ici on verrouille la LOGIQUE MÉTIER propre au Hub.
 */

import { describe, it, expect } from "vitest";
import {
  normaliserLignesPourActivite,
  construireLignesAvoir,
  calculerStatutEncaissement,
  planifierFacturationDevis,
  ACTIVITES_EXONERABLES,
  htPourTtcAvoir,
  dateDeSolde,
  tauxDeFactureSansLignes,
} from "./facture-libre-pur";
import { computeTotauxFacture } from "@/server/qualiopi/legal/tva";
import type { LigneFacture } from "@/server/qualiopi/documents/templates/facture";

const LIGNES: LigneFacture[] = [
  { designation: "Audit flash", quantite: 1, prixUnitaireHtCents: 119_000 },
  { designation: "Atelier restitution", quantite: 2, prixUnitaireHtCents: 45_000 },
];

describe("normaliserLignesPourActivite", () => {
  it("régime assujetti → lignes inchangées (le taux standard s'applique au niveau facture)", () => {
    expect(normaliserLignesPourActivite(LIGNES, "audit", "assujetti", 20)).toEqual(LIGNES);
  });

  it("franchise 293 B → lignes inchangées (franchise = entité entière, 0 TVA)", () => {
    expect(normaliserLignesPourActivite(LIGNES, "site_web", "franchise_293b", 20)).toEqual(LIGNES);
  });

  it("exonération 261 + activité du périmètre → lignes inchangées (dans le champ)", () => {
    for (const activite of ACTIVITES_EXONERABLES) {
      expect(normaliserLignesPourActivite(LIGNES, activite, "exoneration_261", 20)).toEqual(LIGNES);
    }
  });

  it("🔴 la table des exonérables DÉRIVE du périmètre Qualiopi — formation seule", () => {
    // Verrouille la correction du 2026-08-10 : `un_a_un` figurait encore dans
    // une liste en dur (doctrine AFEST abandonnée le 2026-07-17) et une facture
    // de coaching pouvait sortir exonérée avec la mention « Prestations de
    // formation professionnelle continue ». L'exonération 261-4-4° ⇔ le
    // périmètre Qualiopi : une seule table de vérité (`perimetre.ts`).
    expect(ACTIVITES_EXONERABLES).toEqual(["formation"]);
  });

  it("🔴 exonération 261 + un_a_un (CONSEIL) → taux standard forcé", () => {
    const result = normaliserLignesPourActivite(LIGNES, "un_a_un", "exoneration_261", 20);
    expect(result.every((l) => l.tauxTvaPercent === 20)).toBe(true);
  });

  it("exonération 261 + activité HORS champ → taux standard forcé sur les lignes sans taux", () => {
    const result = normaliserLignesPourActivite(LIGNES, "audit", "exoneration_261", 20);
    expect(result.every((l) => l.tauxTvaPercent === 20)).toBe(true);
  });

  it("🔴 un taux explicite SOUS le standard est relevé — verrou TVA (ADR 0050)", () => {
    // Le taux par ligne est une SAISIE UTILISATEUR (`FactureLibreForm`, champ
    // « TVA % »). Il court-circuitait le régime et toute lecture d'écran : une
    // exonération de fait, ligne par ligne, que rien ne montrait. C'est la
    // moitié discrète du verrou, et la plus dangereuse.
    const mixte: LigneFacture[] = [
      { designation: "Conseil", quantite: 1, prixUnitaireHtCents: 100_000, tauxTvaPercent: 10 },
      { designation: "Dev", quantite: 1, prixUnitaireHtCents: 50_000 },
    ];
    const result = normaliserLignesPourActivite(mixte, "implementation", "exoneration_261", 20);
    expect(result[0]?.tauxTvaPercent).toBe(20);
    expect(result[1]?.tauxTvaPercent).toBe(20);
  });

  it("un taux explicite AU-DESSUS du standard est respecté — le verrou ne fige pas", () => {
    // Sans ce témoin, quelqu'un « simplifierait » le clamp en une égalité et
    // fermerait les taux supérieurs sans s'en apercevoir. Le verrou existe pour
    // ne jamais SOUS-facturer, pas pour interdire un autre taux.
    const cher: LigneFacture[] = [
      { designation: "Hors UE", quantite: 1, prixUnitaireHtCents: 100_000, tauxTvaPercent: 25 },
    ];
    const result = normaliserLignesPourActivite(cher, "implementation", "assujetti", 20);
    expect(result[0]?.tauxTvaPercent).toBe(25);
  });

  it("bout en bout : audit sous exonération 261 → la facture PORTE de la TVA", () => {
    const lignes = normaliserLignesPourActivite(LIGNES, "audit", "exoneration_261", 20);
    const totaux = computeTotauxFacture(lignes, "exoneration_261", 20);
    // 119000 + 2×45000 = 209000 HT → 41800 de TVA à 20 %.
    expect(totaux.totalHtCents).toBe(209_000);
    expect(totaux.totalTvaCents).toBe(41_800);
    expect(totaux.totalTtcCents).toBe(250_800);
  });
});

describe("construireLignesAvoir", () => {
  it("avoir total → négation intégrale, désignations préfixées, taux conservés", () => {
    const origine: LigneFacture[] = [
      {
        designation: "Site vitrine",
        quantite: 1,
        prixUnitaireHtCents: 500_000,
        tauxTvaPercent: 20,
      },
    ];
    const avoir = construireLignesAvoir(origine, undefined, "erreur");
    expect(avoir).toEqual([
      {
        designation: "Avoir — Site vitrine",
        quantite: 1,
        prixUnitaireHtCents: -500_000,
        tauxTvaPercent: 20,
      },
    ]);
  });

  it("avoir partiel → ligne unique négative au montant demandé, motif dans la désignation", () => {
    const avoir = construireLignesAvoir(LIGNES, 30_000, "remise commerciale", 20);
    expect(avoir).toHaveLength(1);
    expect(avoir[0]?.prixUnitaireHtCents).toBe(-30_000);
    expect(avoir[0]?.designation).toContain("remise commerciale");
    expect(avoir[0]?.tauxTvaPercent).toBe(20);
  });

  it("avoir partiel : un montant négatif fourni est normalisé (toujours négatif en sortie)", () => {
    const avoir = construireLignesAvoir(LIGNES, -30_000 as number, "trop-perçu");
    expect(avoir[0]?.prixUnitaireHtCents).toBe(-30_000);
  });

  it("bout en bout : totaux d'un avoir total = négatifs exacts de l'origine", () => {
    const lignes = LIGNES.map((l) => ({ ...l, tauxTvaPercent: 20 }));
    const totauxOrigine = computeTotauxFacture(lignes, "assujetti", 20);
    const totauxAvoir = computeTotauxFacture(
      construireLignesAvoir(lignes, undefined, "annulation"),
      "assujetti",
      20,
    );
    expect(totauxAvoir.totalHtCents).toBe(-totauxOrigine.totalHtCents);
    expect(totauxAvoir.totalTvaCents).toBe(-totauxOrigine.totalTvaCents);
    expect(totauxAvoir.totalTtcCents).toBe(-totauxOrigine.totalTtcCents);
  });
});

describe("calculerStatutEncaissement", () => {
  it("rien encaissé → emise", () => {
    expect(calculerStatutEncaissement(100_000, 0)).toBe("emise");
  });
  it("encaissement partiel → partiellement_payee", () => {
    expect(calculerStatutEncaissement(100_000, 40_000)).toBe("partiellement_payee");
  });
  it("encaissement exact → payee", () => {
    expect(calculerStatutEncaissement(100_000, 100_000)).toBe("payee");
  });
  it("trop-perçu → payee (le remboursement se gère par avoir/refund, pas par statut)", () => {
    expect(calculerStatutEncaissement(100_000, 120_000)).toBe("payee");
  });
});

describe("planifierFacturationDevis — acompte / solde / totalité", () => {
  // Devis site web : 10 000 € HT, taux implicites (normalisés en aval par activité).
  const DEVIS_LIGNES: LigneFacture[] = [
    { designation: "Site web augmenté", quantite: 1, prixUnitaireHtCents: 800_000 },
    { designation: "Intégration RAG", quantite: 1, prixUnitaireHtCents: 200_000 },
  ];

  it("acompte 30 % → ligne unique de 3 000 € HT, sans taux explicite (normalisation aval)", () => {
    const plan = planifierFacturationDevis({
      lignesDevis: DEVIS_LIGNES,
      facturesLiees: [],
      devisNumero: "AXI-DEV-2026-010",
      acomptePercent: 30,
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.estAcompte).toBe(true);
    expect(plan.lignes).toHaveLength(1);
    expect(plan.lignes[0]?.prixUnitaireHtCents).toBe(300_000);
    expect(plan.lignes[0]?.designation).toContain("AXI-DEV-2026-010");
    expect(plan.lignes[0]?.tauxTvaPercent).toBeUndefined();
  });

  it("acompte sur devis à taux explicite uniforme → le taux est repris", () => {
    const plan = planifierFacturationDevis({
      lignesDevis: DEVIS_LIGNES.map((l) => ({ ...l, tauxTvaPercent: 20 })),
      facturesLiees: [],
      devisNumero: "AXI-DEV-2026-011",
      acomptePercent: 40,
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.lignes[0]?.tauxTvaPercent).toBe(20);
    expect(plan.lignes[0]?.prixUnitaireHtCents).toBe(400_000);
  });

  it("acompte REFUSÉ sur devis multi-taux (taux ambigu)", () => {
    const plan = planifierFacturationDevis({
      lignesDevis: [
        { designation: "Formation", quantite: 1, prixUnitaireHtCents: 100_000 },
        { designation: "Conseil", quantite: 1, prixUnitaireHtCents: 50_000, tauxTvaPercent: 20 },
      ],
      facturesLiees: [],
      devisNumero: "AXI-DEV-2026-012",
      acomptePercent: 30,
    });
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.erreur).toContain("multi-taux");
  });

  it("acompte dépassant le restant à facturer → refusé", () => {
    const plan = planifierFacturationDevis({
      lignesDevis: DEVIS_LIGNES,
      facturesLiees: [
        { numero: "AXI-FACT-2026-050", montantHtCents: 800_000, tauxEffectifPercent: 20 },
      ],
      devisNumero: "AXI-DEV-2026-013",
      acomptePercent: 30,
    });
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.erreur).toMatch(/\d,\d{2}\s€ HT/);
    expect(plan.erreur).not.toMatch(/\d\.\d{2} €/);
  });

  it("totalité (aucun acompte préalable) → lignes du devis telles quelles", () => {
    const plan = planifierFacturationDevis({
      lignesDevis: DEVIS_LIGNES,
      facturesLiees: [],
      devisNumero: "AXI-DEV-2026-014",
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.estAcompte).toBe(false);
    expect(plan.lignes).toEqual(DEVIS_LIGNES);
  });

  it("solde après acompte → lignes du devis + déduction négative au taux FACTURÉ ; total = restant", () => {
    const plan = planifierFacturationDevis({
      lignesDevis: DEVIS_LIGNES.map((l) => ({ ...l, tauxTvaPercent: 20 })),
      facturesLiees: [
        { numero: "AXI-FACT-2026-051", montantHtCents: 300_000, tauxEffectifPercent: 20 },
      ],
      devisNumero: "AXI-DEV-2026-015",
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.lignes).toHaveLength(3);
    const deduction = plan.lignes[2];
    expect(deduction?.prixUnitaireHtCents).toBe(-300_000);
    expect(deduction?.tauxTvaPercent).toBe(20);
    expect(deduction?.designation).toContain("AXI-FACT-2026-051");
    // Bout en bout : la facture de solde porte 7 000 € HT / 8 400 € TTC.
    const totaux = computeTotauxFacture(plan.lignes, "assujetti", 20);
    expect(totaux.totalHtCents).toBe(700_000);
    expect(totaux.totalTtcCents).toBe(840_000);
  });

  it("devis entièrement facturé → solde refusé (passer par un avoir)", () => {
    const plan = planifierFacturationDevis({
      lignesDevis: DEVIS_LIGNES,
      facturesLiees: [
        { numero: "AXI-FACT-2026-052", montantHtCents: 1_000_000, tauxEffectifPercent: 20 },
      ],
      devisNumero: "AXI-DEV-2026-016",
    });
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.erreur).toContain("entièrement facturé");
  });

  it("deux acomptes successifs possibles tant que Σ < total", () => {
    const plan = planifierFacturationDevis({
      lignesDevis: DEVIS_LIGNES,
      facturesLiees: [
        { numero: "AXI-FACT-2026-053", montantHtCents: 300_000, tauxEffectifPercent: 0 },
      ],
      devisNumero: "AXI-DEV-2026-017",
      acomptePercent: 30,
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.lignes[0]?.prixUnitaireHtCents).toBe(300_000);
  });
});

describe("htPourTtcAvoir (garantie Journée IA : le remboursement saisi est un TTC)", () => {
  const ht = (ttc: number) => {
    const r = htPourTtcAvoir(ttc, "assujetti", 20, 20);
    return r.ok ? r.htCents : r.message;
  };
  it("1 788,00 € TTC → 1 490,00 € HT ; 600,00 € → 500,00 € ; 1 000,00 € → 833,33 €", () => {
    expect(ht(178_800)).toBe(149_000);
    expect(ht(60_000)).toBe(50_000);
    expect(ht(100_000)).toBe(83_333);
  });
  it("un TTC inatteignable à 20 % (0,03 €) est refusé avec les deux voisins", () => {
    expect(ht(3)).toMatch(/impossible au taux de 20 %.*0,02 € ou 0,04 €/);
  });
  it("sans TVA (taux 0), le TTC est le HT", () => {
    const r = htPourTtcAvoir(12_345, "franchise_293b", 0, 20);
    expect(r).toEqual({ ok: true, htCents: 12_345 });
  });
  it("refuse 0, négatif et non entier", () => {
    for (const v of [0, -5, 1.5]) expect(htPourTtcAvoir(v, "assujetti", 20, 20).ok).toBe(false);
  });
  it("quand ok, les totaux de l'avoir valent EXACTEMENT -TTC (10 000 montants)", () => {
    for (let ttc = 1; ttc <= 10_000; ttc++) {
      const r = htPourTtcAvoir(ttc, "assujetti", 20, 20);
      if (!r.ok) {
        expect(ttc % 6).toBe(3);
        continue;
      }
      const t = computeTotauxFacture(
        construireLignesAvoir([], r.htCents, "m", 20),
        "assujetti",
        20,
      );
      expect(t.totalTtcCents).toBe(-ttc);
    }
  });
});

describe("dateDeSolde", () => {
  const p = (amountCents: number, j: string | null) => ({
    amountCents,
    paidAt: j === null ? null : new Date(`2026-10-${j}T10:00:00Z`),
  });
  const le = (j: string) => new Date(`2026-10-${j}T10:00:00Z`);

  it("trie par date : l'ordre de saisie ne compte pas", () => {
    expect(dateDeSolde([p(400, "20"), p(600, "05")], 1000)).toEqual(le("20"));
  });
  it("première date où le cumul atteint le dû, pas la dernière", () => {
    expect(dateDeSolde([p(500, "25"), p(1000, "10")], 1000)).toEqual(le("10"));
  });
  it("1 centime manquant → null ; comblé → la date du complément", () => {
    expect(dateDeSolde([p(999, "05")], 1000)).toBeNull();
    expect(dateDeSolde([p(999, "05"), p(1, "12")], 1000)).toEqual(le("12"));
  });
  it("dû = 0 : la première date connue ; sans paiement, null", () => {
    expect(dateDeSolde([p(100, "12"), p(100, "05")], 0)).toEqual(le("05"));
    expect(dateDeSolde([], 0)).toBeNull();
  });
  it("un paiement sans date ne compte pas", () => {
    expect(dateDeSolde([p(900, null), p(100, "05")], 1000)).toBeNull();
  });
});

describe("tauxDeFactureSansLignes (facture importée, sans lignes)", () => {
  const taux = (ht: number, tva: number, regime = "assujetti" as const) =>
    tauxDeFactureSansLignes(ht, tva, regime, 20);

  it.each([
    [100_000, 20_000, 20],
    [100_000, 10_000, 10],
    [100_000, 5_500, 5.5],
    [100_000, 2_100, 2.1],
    [100_003, 20_000, 20],
  ])("HT %i, TVA %i : taux %f %%", (ht, tva, attendu) => {
    expect(taux(ht, tva)).toEqual({ ok: true, tauxPercent: attendu });
  });

  it("le taux standard configuré est essayé en premier", () => {
    expect(tauxDeFactureSansLignes(100_000, 8_500, "assujetti", 8.5)).toEqual({
      ok: true,
      tauxPercent: 8.5,
    });
  });

  it("mélange de taux (écart de plus d'un centime) : refus en clair", () => {
    for (const tva of [15_000, 20_002]) {
      const r = taux(100_000, tva);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toMatch(/taux.*non déterminable/i);
    }
  });

  it("TVA à zéro : refus si `assujetti`, taux 0 sinon", () => {
    const r = taux(100_000, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/TVA n'est pas renseignée/);
    for (const regime of ["exoneration_261", "franchise_293b"] as const) {
      expect(tauxDeFactureSansLignes(100_000, 0, regime, 20)).toEqual({ ok: true, tauxPercent: 0 });
    }
  });
});

describe("htPourTtcAvoir : même arrondi que la facture annulée", () => {
  it("retrouve le HT d'une facture dont la TVA tombe sur un demi-centime", () => {
    expect(htPourTtcAvoir(110_006, "assujetti", 10, 20)).toEqual({ ok: true, htCents: 100_005 });
  });
});
