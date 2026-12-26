/**
 * DS-24 — « Pourquoi ce montant ? » : lecture PURE du figé (aucun recalcul).
 * Un cas par code de règle, commission nulle avec motif, prime absente, version simple de
 * l'espace sans champ interne, aucune fonction de calcul appelée (test qui lit la source).
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  pourquoiMontantConsole,
  pourquoiMontantEspace,
  type CommissionFigee,
} from "../pourquoi-montant";
import { CODES_REGLE_APPLIQUEE } from "../regles";

const base: CommissionFigee = {
  activite: "audit",
  palier: null,
  parrainage: false,
  statut: "due",
  factureHtCents: 200_000,
  prixPublicHtCents: null,
  montantCents: 60_000,
  regleAppliquee: "taux_ht",
  versionContrat: "2.8",
  numeroCommande: "F-2026-0042",
  paiementIntegralLe: new Date("2026-11-30T10:00:00Z"),
  motifNul: null,
  litigeDepuis: null,
  litigeMotif: null,
  origineDenomination: "Boulangerie Dupont",
  autofactureNumero: "AXI-APP-2026-0007",
  autofactureEmiseLe: new Date("2026-12-01T08:00:00Z"),
  autofactureAttenteMotif: null,
  avoirNumero: null,
  verseeLe: null,
  virementIbanFin4: null,
};
const avec = (p: Partial<CommissionFigee>): CommissionFigee => ({ ...base, ...p });

describe("pourquoiMontantConsole : un cas par code de règle", () => {
  it("Audit : « 30 % du prix HT » (TAUX_BPS.audit)", () => {
    const r = pourquoiMontantConsole(base)!;
    expect(r.taux).toBe("30 %");
    expect(r.regle.libelle).toBe("30 % du prix HT");
    expect(r.regle.code).toBe("taux_ht");
    expect(r.montantCents).toBe(60_000);
    expect(r.prixHtCents).toBe(200_000);
    expect(r.produit).toBe("Audit");
    expect(r.commande).toBe("F-2026-0042");
    expect(r.paiementIntegral).toEqual({ regle: true, le: base.paiementIntegralLe });
    expect(r.regle.versionContrat).toBe("2.8");
    expect(r.origine).toBe("Boulangerie Dupont");
  });

  it("Mise en service : 15 % du prix HT ; site web : 15 %", () => {
    expect(pourquoiMontantConsole(avec({ activite: "implementation" }))!.regle.libelle).toBe(
      "15 % du prix HT",
    );
    expect(pourquoiMontantConsole(avec({ activite: "site_web" }))!.taux).toBe("15 %");
  });

  it("forfait_palier : le forfait du palier, sans taux", () => {
    const r = pourquoiMontantConsole(
      avec({
        activite: "formation",
        palier: "formation-generale-1j",
        regleAppliquee: "forfait_palier",
        montantCents: 50_000,
      }),
    )!;
    expect(r.taux).toBeNull();
    expect(r.regle.libelle).toMatch(/^Forfait du palier /);
    expect(r.produit).not.toBe("");
  });

  it.each([
    ["prorata_remise", /prorata du prix facturé/],
    ["forfait_sessions", /nombre de sessions/],
    ["plafond_base", /plafonnée/],
    ["parrainage_10", /10 % de la commission du filleul/],
    ["tarif_avant_date_effet", /en vigueur à la commande/],
    ["journee_ia", /Journée IA/],
  ] as const)("code %s : libellé en français", (code, motif) => {
    const r = pourquoiMontantConsole(avec({ regleAppliquee: code, activite: "formation" }))!;
    expect(r.regle.libelle).toMatch(motif);
    expect(r.regle.code).toBe(code);
  });

  it("tous les codes fermés sont traités (aucun ne rend un libellé vide ou le code brut)", () => {
    for (const code of CODES_REGLE_APPLIQUEE) {
      if (code === "prime_challenge") continue;
      const r = pourquoiMontantConsole(avec({ regleAppliquee: code }))!;
      expect(r.regle.libelle.length).toBeGreaterThan(5);
      expect(r.regle.libelle).not.toContain("_");
    }
  });

  it("commission antérieure (règle NULL) : le dit, sans inventer de règle", () => {
    const r = pourquoiMontantConsole(avec({ regleAppliquee: null, versionContrat: null }))!;
    expect(r.regle.code).toBeNull();
    expect(r.regle.libelle).toMatch(/non enregistrée/);
    expect(r.taux).toBeNull();
  });
});

describe("pourquoiMontantConsole : montant nul, écarté, prime", () => {
  it("commission nulle (animée par l'apporteur) : le motif est donné", () => {
    const r = pourquoiMontantConsole(
      avec({ montantCents: 0, motifNul: "animee_par_l_apporteur" }),
    )!;
    expect(r.montantCents).toBe(0);
    expect(r.motif).toMatch(/anime lui-même/);
  });

  it("contestation écrite : motif ; annulée, retenue, reprise, à qualifier, vigilance", () => {
    expect(
      pourquoiMontantConsole(
        avec({ litigeDepuis: new Date("2026-12-02T00:00:00Z"), litigeMotif: "Facture contestée" }),
      )!.motif,
    ).toMatch(/Contestation écrite/);
    for (const statut of ["annulee", "retenue", "reprise", "a_qualifier", "en_attente_vigilance"]) {
      expect(pourquoiMontantConsole(avec({ statut }))!.motif, statut).toBeTruthy();
    }
    expect(
      pourquoiMontantConsole(avec({ statut: "a_qualifier", montantCents: null }))!.montantCents,
    ).toBeNull();
  });

  it("montant 0 sans motif connu : un motif générique, jamais vide", () => {
    expect(pourquoiMontantConsole(avec({ montantCents: 0 }))!.motif).toBeTruthy();
  });

  it("commission versée ou due avec montant : pas de motif", () => {
    expect(pourquoiMontantConsole(base)!.motif).toBeNull();
  });

  it("la prime de challenge est ABSENTE (vague challenges)", () => {
    expect(pourquoiMontantConsole(avec({ activite: "prime_challenge" }))).toBeNull();
    expect(pourquoiMontantConsole(avec({ regleAppliquee: "prime_challenge" }))).toBeNull();
    expect(pourquoiMontantEspace(avec({ activite: "prime_challenge" }))).toBeNull();
  });

  it("autofacture et virement : numéro, date, état ; ibanFin4 seulement si versée", () => {
    const r = pourquoiMontantConsole(
      avec({
        statut: "versee",
        verseeLe: new Date("2026-12-05T09:00:00Z"),
        virementIbanFin4: "1234",
      }),
    )!;
    expect(r.autofacture).toEqual({
      numero: "AXI-APP-2026-0007",
      emiseLe: base.autofactureEmiseLe,
      etat: "emise",
      attenteMotif: null,
    });
    expect(r.virement).toEqual({ verseLe: new Date("2026-12-05T09:00:00Z"), ibanFin4: "1234" });
    expect(pourquoiMontantConsole(base)!.virement).toBeNull();
    expect(
      pourquoiMontantConsole(avec({ autofactureNumero: null, autofactureEmiseLe: null }))!
        .autofacture.etat,
    ).toBe("pas_encore");
    expect(
      pourquoiMontantConsole(
        avec({
          autofactureNumero: null,
          autofactureEmiseLe: null,
          autofactureAttenteMotif: "son SIRET",
        }),
      )!.autofacture.etat,
    ).toBe("en_attente");
  });

  it("paiement intégral non reçu : regle false, date absente", () => {
    expect(pourquoiMontantConsole(avec({ paiementIntegralLe: null }))!.paiementIntegral).toEqual({
      regle: false,
      le: null,
    });
  });
});

describe("pourquoiMontantEspace : version simple, sans champ interne", () => {
  const e = pourquoiMontantEspace(
    avec({
      statut: "versee",
      verseeLe: new Date("2026-12-05T09:00:00Z"),
      virementIbanFin4: "1234",
    }),
  )!;

  it("ne porte ni taux, ni code, ni numéro, ni identifiant, ni IBAN, ni version du contrat", () => {
    const json = JSON.stringify(e);
    for (const interdit of [
      "taux",
      "code",
      "taux_ht",
      "AXI-APP",
      "F-2026",
      "1234",
      "versionContrat",
      "2.8",
      "numero",
      "Boulangerie",
    ])
      expect(json, interdit).not.toContain(interdit);
    expect(json).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    expect(Object.keys(e).sort()).toEqual(
      ["montantCents", "motif", "paiementIntegralLe", "produit", "regle", "verseLe"].sort(),
    );
  });

  // Décision du fondateur (26/12/2026) : le prix payé par le client n'est ni affiché ni envoyé.
  it("ne porte jamais le prix du client (la console le garde)", () => {
    expect(JSON.stringify(e)).not.toContain("200000");
    expect(Object.keys(e).join()).not.toMatch(/prix/i);
    expect(pourquoiMontantConsole(base)!.prixHtCents).toBe(200_000);
  });

  it("explique en mots, le montant est celui du figé", () => {
    expect(e.montantCents).toBe(60_000);
    expect(e.regle).toBe("30 % du prix HT");
    expect(e.produit).toBe("Audit");
  });
});

describe("lecture pure : aucun recalcul", () => {
  const src = readFileSync("src/features/apporteurs-reseau/pourquoi-montant.ts", "utf8");
  const importsRegles = [...src.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"\.\/regles"/g)]
    .map((m) => m[1])
    .join(",");

  it("la source n'appelle ni n'importe aucune fonction calculer*", () => {
    expect(src).not.toMatch(/calculer/i);
    expect(importsRegles).not.toMatch(/calcul/i);
  });

  it("n'accède ni à la base ni au réseau, n'importe ni commissions.ts ni facturation.ts", () => {
    expect(src).not.toMatch(/@\/lib\/prisma|prisma\./);
    expect(src).not.toMatch(/from "\.\/(commissions|facturation|prime-challenge)"/);
  });
});

describe("pourquoiMontantEspace : les mots de l'apporteur", () => {
  const complement = "Complément : le client a de nouveau payé sa commande.";

  it("complément : ni le taux ni le forfait de la ligne d'origine", () => {
    for (const p of [
      { activite: "audit", regleAppliquee: "taux_ht" },
      { activite: "formation", regleAppliquee: "journee_ia" },
    ]) {
      const r = pourquoiMontantEspace(
        avec({ ...p, palier: "complement-de:abc", factureHtCents: 0, montantCents: 2_000 }),
      )!;
      expect(r.regle).toBe(complement);
      expect(r.produit).toBe("Complément de commission");
      expect(r.montantCents).toBe(2_000);
    }
  });

  it("Journée IA remisée, pleine ou double : une phrase vraie dans les trois cas", () => {
    for (const montantCents of [40_000, 50_000, 100_000]) {
      const r = pourquoiMontantEspace(
        avec({ activite: "formation", regleAppliquee: "journee_ia", montantCents }),
      )!;
      expect(r.regle).toBe(
        "Forfait par Journée IA, ajusté si le prix facturé est inférieur au prix prévu (art. 4.1 bis)",
      );
      expect(r.montantCents).toBe(montantCents);
    }
  });

  it("forfait de palier ou par sessions, plein ou réduit : une phrase vraie", () => {
    for (const [regleAppliquee, montantCents] of [
      ["forfait_palier", 30_000],
      ["forfait_palier", 50_000],
      ["forfait_sessions", 50_000],
      ["forfait_sessions", 100_000],
    ] as const) {
      const r = pourquoiMontantEspace(
        avec({ activite: "formation", regleAppliquee, montantCents }),
      )!;
      expect(r.regle).toContain("ajusté si le prix facturé est inférieur");
      expect(r.montantCents).toBe(montantCents);
    }
  });

  it("base plafonnée et tarif antérieur : sans mots techniques", () => {
    expect(pourquoiMontantEspace(avec({ regleAppliquee: "plafond_base" }))!.regle).toBe(
      "30 % du prix HT, hors abonnements et maintenance",
    );
    expect(pourquoiMontantEspace(avec({ regleAppliquee: "tarif_avant_date_effet" }))!.regle).toBe(
      "Montant prévu par votre contrat à la date de la commande",
    );
  });

  it("suspendue : aucune contestation n'est affirmée", () => {
    const r = pourquoiMontantEspace(avec({ litigeDepuis: new Date("2026-12-01T00:00:00Z") }))!;
    expect(r.motif).toBe("Cette commission est suspendue : rien n'est versé pour le moment.");
  });
});
