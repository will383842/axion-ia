/**
 * Garantie de remboursement de la Journée IA imprimée sur le devis (conditions particulières) :
 * constante assemblée, paragraphe de prix unique, aller-retour du brouillon, conversion et
 * réouverture depuis la colonne `Devis.journeeIa`.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/auth", () => ({ auth: vi.fn() }));

import { CONDITION_GARANTIE } from "@/content/journee-ia-commun";
import {
  CONDITIONS_PARTICULIERES_LIGNES_MAX,
  CONDITIONS_PARTICULIERES_MAX,
  avecGarantieJourneeIa,
  nombreDeLignes,
} from "@/server/qualiopi/devis/conditions-particulieres";
import { conditionsAvecJourneeIa } from "@/server/qualiopi/devis/champs-classiques";
import { computeTotauxFacture } from "@/server/qualiopi/legal/tva";
import { etatInitial } from "@/components/admin/qualiopi/assistant-devis/etat";
import {
  etatVersPayload,
  payloadVersEtat,
} from "@/components/admin/qualiopi/assistant-devis/vers-payload";
import { controlerEcheancier, texteConditionsPrixUnique } from "../conditions-prix-unique";
import { devisVersPayload, payloadVersCreation } from "../conversion";
import { lirePayload, payloadVide, type PayloadAssistantV1 } from "../payload";
import {
  TEXTES_GARANTIE_JOURNEE_IA_ANCIENS,
  PHRASE_REMBOURSEMENT_CONTRAT,
  TEXTE_GARANTIE_JOURNEE_IA,
  VERSION_TEXTES_RUBRIQUES,
} from "../textes-rubriques";

describe("TEXTE_GARANTIE_JOURNEE_IA", () => {
  it("est assemblé depuis le socle commun, sans le réécrire", () => {
    expect(TEXTE_GARANTIE_JOURNEE_IA).toBe(
      `Remboursement de la Journée IA (article 47.10 des conditions générales). Le rapport vous est remis sous 10 jours ouvrés après la journée. ${PHRASE_REMBOURSEMENT_CONTRAT} ${CONDITION_GARANTIE} La demande se fait par écrit dans les 30 jours suivant la remise du rapport. Le remboursement s’applique une seule fois par entreprise et ne se cumule pas avec la déduction du prix de la journée prévue à l’article 47.7. Il s’applique dans les conditions et limites de l’article 47.10 des conditions générales de vente.`,
    );
    expect(TEXTE_GARANTIE_JOURNEE_IA).toContain(PHRASE_REMBOURSEMENT_CONTRAT);
    expect(TEXTE_GARANTIE_JOURNEE_IA).toContain(CONDITION_GARANTIE);
  });

  it("ne porte aucun montant, aucun mot interdit", () => {
    // Le seul montant est le seuil de la règle unique, dit mot pour mot.
    const sansRegle = TEXTE_GARANTIE_JOURNEE_IA.replace(PHRASE_REMBOURSEMENT_CONTRAT, "");
    expect(sansRegle).not.toMatch(/€|euro|\d\s?%/i);
    // Les seuls chiffres sont le renvoi à l'article 47.10 et les délais.
    expect(
      sansRegle
        .replaceAll("47.10", "")
        .replaceAll("47.7", "")
        .replaceAll(" 10 jours", "")
        .replaceAll(" 30 jours", ""),
    ).not.toMatch(/\d{2,}/);
    for (const mot of [
      "grenoble",
      "aucun gain garanti",
      "sans discussion",
      "nous vous remboursons",
      "déplacement",
    ])
      expect(TEXTE_GARANTIE_JOURNEE_IA.toLowerCase()).not.toContain(mot);
  });
});

function payload(journeeIa: boolean): PayloadAssistantV1 {
  const p = payloadVide(20);
  p.typeDevis = "classique";
  p.clientId = "00000000-0000-4000-8000-000000000001";
  p.activite = "audit";
  p.lignesClassiques = [{ designation: "Journée IA", quantite: "1", prixEur: "1000" }];
  p.formules.achat.phases = [
    { libelle: "Acompte", pourcentage: "50", declencheur: "signature" },
    { libelle: "Solde", pourcentage: "50", declencheur: "livraison" },
  ];
  p.journeeIa = journeeIa;
  return p;
}
const totaux = computeTotauxFacture(
  [{ quantite: 1, prixUnitaireHtCents: 100000 }],
  "assujetti",
  20,
);

describe("conditions de prix unique avec / sans journeeIa", () => {
  it("sans la case : aucun paragraphe de garantie Journée IA", () => {
    const r = texteConditionsPrixUnique(payload(false), totaux, "assujetti");
    if ("erreurs" in r) throw new Error(JSON.stringify(r.erreurs));
    expect(r.texte).not.toContain(TEXTE_GARANTIE_JOURNEE_IA);
  });

  it("avec la case : paragraphe imprimé une fois, l'échéancier reste contrôlable", () => {
    const r = texteConditionsPrixUnique(payload(true), totaux, "assujetti");
    if ("erreurs" in r) throw new Error(JSON.stringify(r.erreurs));
    expect(r.texte.split(TEXTE_GARANTIE_JOURNEE_IA)).toHaveLength(2);
    expect(r.texte.length).toBeLessThanOrEqual(CONDITIONS_PARTICULIERES_MAX);
    expect(nombreDeLignes(r.texte)).toBeLessThanOrEqual(CONDITIONS_PARTICULIERES_LIGNES_MAX);
    expect(controlerEcheancier(r.texte, totaux.totalTtcCents, "assujetti")).toBe(true);
  });
});

describe("aller-retour du brouillon", () => {
  it("faux par défaut, relu tel quel, et un champ de mauvais type retombe à faux", () => {
    expect(payloadVide(20).journeeIa).toBe(false);
    const lu = lirePayload(JSON.parse(JSON.stringify(payload(true))));
    expect(lu.ok && lu.payload.journeeIa).toBe(true);
    const mauvais = lirePayload({ ...payload(true), journeeIa: "oui" });
    expect(mauvais.ok && mauvais.payload.journeeIa).toBe(false);
  });

  it("état d'écran → payload → état : la case survit ; formules : jamais envoyée", () => {
    const ctx = { tvaStandardPct: 20, textes: [] };
    const e = {
      ...etatInitial({ validiteParDefaut: "", formulesActives: true }),
      garantieJournee: true,
    };
    const p = etatVersPayload(e, 1, ctx);
    expect(p.typeDevis).toBe("classique");
    expect(p.journeeIa).toBe(true);
    expect(payloadVersEtat(p).etat.garantieJournee).toBe(true);
    const f = etatVersPayload(
      { ...e, proposition: "A", modele: "implementation", clientType: "entreprise" },
      1,
      ctx,
    );
    expect(f.typeDevis).toBe("formules");
    expect(f.journeeIa).toBe(false);
  });

  it("la colonne fait foi à la réouverture (devis classique)", () => {
    const base = {
      id: "d1",
      clientId: "c1",
      refClient: null,
      activite: null,
      dateValidite: null,
      updatedAt: new Date("2026-11-25T10:00:00Z"),
      offre: null,
      lignes: [{ designation: "x", quantite: 1, prixUnitaireHtCents: 100000 }],
    };
    const avec = devisVersPayload({ ...base, journeeIa: true }, 20);
    const sans = devisVersPayload(base, 20);
    expect("payload" in avec && avec.payload.journeeIa).toBe(true);
    expect("payload" in sans && sans.payload.journeeIa).toBe(false);
  });
});

describe("conversion vers l'entrée du devis classique", () => {
  const ctx = { tauxStandard: 20 } as never;
  it("transmet journeeIa (vrai ET faux, pour pouvoir décocher)", () => {
    for (const v of [true, false]) {
      const r = payloadVersCreation(payload(v), ctx);
      if (!("type" in r) || r.type !== "classique") throw new Error(JSON.stringify(r));
      expect(r.input.journeeIa).toBe(v);
      expect(r.input.conditionsParticulieres?.includes(TEXTE_GARANTIE_JOURNEE_IA)).toBe(v);
    }
  });
});

describe("avecGarantieJourneeIa / conditionsAvecJourneeIa (formulaire classique)", () => {
  it("ajoute, est idempotent, retire", () => {
    const ajoute = avecGarantieJourneeIa("Mon texte", true);
    expect(ajoute).toBe(`Mon texte\n\n${TEXTE_GARANTIE_JOURNEE_IA}`);
    expect(avecGarantieJourneeIa(ajoute, true)).toBe(ajoute);
    expect(avecGarantieJourneeIa(ajoute, false)).toBe("Mon texte");
    expect(avecGarantieJourneeIa(TEXTE_GARANTIE_JOURNEE_IA, false)).toBeNull();
    expect(avecGarantieJourneeIa(null, true)).toBe(TEXTE_GARANTIE_JOURNEE_IA);
    expect(avecGarantieJourneeIa("Mon  texte ", false)).toBe("Mon  texte ");
  });

  it("refuse un texte qui dépasserait 4 000 caractères avec le paragraphe", () => {
    const long = "a".repeat(CONDITIONS_PARTICULIERES_MAX - 10);
    expect("error" in conditionsAvecJourneeIa(long, true)).toBe(true);
    expect("texte" in conditionsAvecJourneeIa("court", true)).toBe(true);
  });
});

describe("ancien paragraphe « 3 fois le prix » déjà enregistré dans un devis", () => {
  const ancien = TEXTES_GARANTIE_JOURNEE_IA_ANCIENS[0]!;
  it("l'ancien texte est bien l'ancienne règle, et diffère du texte courant", () => {
    expect(ancien).toContain("3 fois le prix HT");
    expect(ancien).not.toBe(TEXTE_GARANTIE_JOURNEE_IA);
    expect(TEXTE_GARANTIE_JOURNEE_IA).not.toContain("3 fois le prix");
  });
  it("coché : l'ancien paragraphe est remplacé, jamais doublé", () => {
    const enregistre = `Mon texte\n\n${ancien}`;
    const r = avecGarantieJourneeIa(enregistre, true)!;
    expect(r).toBe(`Mon texte\n\n${TEXTE_GARANTIE_JOURNEE_IA}`);
    expect(r).not.toContain("3 fois le prix");
    expect(avecGarantieJourneeIa(r, true)).toBe(r);
  });
  it("ancien paragraphe seul, coché : remplacé", () => {
    expect(avecGarantieJourneeIa(ancien, true)).toBe(TEXTE_GARANTIE_JOURNEE_IA);
  });
  it("décoché : l'ancien paragraphe est retiré", () => {
    expect(avecGarantieJourneeIa(`Mon texte\n\n${ancien}`, false)).toBe("Mon texte");
    expect(avecGarantieJourneeIa(ancien, false)).toBeNull();
  });
  it("la version des textes de rubriques a été incrémentée", () => {
    expect(VERSION_TEXTES_RUBRIQUES).toBe("code-2026-12-11");
  });
});
