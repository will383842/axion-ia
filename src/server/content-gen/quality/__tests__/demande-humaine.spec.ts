/**
 * Lot F2 — « Demander des modifications » : règles pures partagées par l'écran et le worker.
 */
import { describe, expect, it } from "vitest";
import {
  MESSAGES_REFUS_DEMANDE,
  consigneEstDemandeHumaine,
  demandeDejaPosee,
  depenseDuMois,
  essaisMaximum,
  marqueurDemande,
  refusDemande,
  statutSortieGeneration,
  approuvéeParHumainAvant,
  motifAnnulationHumain,
  relectureHumaineExigee,
  texteDemande,
  CONSIGNE_MAX_CARACTERES,
  type EntreeRefusDemande,
} from "../demande-humaine";

const base: EntreeRefusDemande = {
  reglages: { enabled: true, maxAttemptsAuto: 2, monthlyBudgetCapUsd: 100 },
  depenseMoisUsd: 0,
  contentType: "blog_article",
  essaisFaits: 0,
  createdBy: "admin-1",
  createurDepot: "depot-manuel",
  essaiClaude: false,
  sortie: { title: "T" },
};

describe("essaisMaximum", () => {
  it("3 au moins pour guide_pilier et landing_ville, le réglage sinon", () => {
    expect(essaisMaximum("guide_pilier", 2)).toBe(3);
    expect(essaisMaximum("landing_ville", 1)).toBe(3);
    expect(essaisMaximum("guide_pilier", 5)).toBe(5);
    expect(essaisMaximum("blog_article", 2)).toBe(2);
    expect(essaisMaximum(null, 2)).toBe(2);
  });
});

describe("refusDemande", () => {
  it("rien à refuser : null", () => expect(refusDemande(base)).toBeNull());
  it("boucle désactivée", () =>
    expect(refusDemande({ ...base, reglages: { ...base.reglages, enabled: false } })).toBe(
      MESSAGES_REFUS_DEMANDE.boucleDesactivee,
    ));
  it("budget mensuel atteint", () =>
    expect(refusDemande({ ...base, depenseMoisUsd: 100 })).toBe(
      MESSAGES_REFUS_DEMANDE.budgetAtteint,
    ));
  it("essais : une demande humaine a droit à max + 1 (accepté à max, refusé à max + 1)", () => {
    expect(refusDemande({ ...base, essaisFaits: 2 })).toBeNull(); // max = 2 : accepté
    expect(refusDemande({ ...base, essaisFaits: 3 })).toBe(MESSAGES_REFUS_DEMANDE.essaisEpuises);
    expect(refusDemande({ ...base, contentType: "guide_pilier", essaisFaits: 3 })).toBeNull();
    expect(refusDemande({ ...base, contentType: "guide_pilier", essaisFaits: 4 })).toBe(
      MESSAGES_REFUS_DEMANDE.essaisEpuises,
    );
  });
  it("dépôt manuel et brouillon d'essai : jamais réécrits", () => {
    expect(refusDemande({ ...base, createdBy: "depot-manuel" })).toBe(
      MESSAGES_REFUS_DEMANDE.jamaisReecrit,
    );
    expect(refusDemande({ ...base, essaiClaude: true })).toBe(MESSAGES_REFUS_DEMANDE.jamaisReecrit);
  });
  it("article de la chaîne éditoriale (objet `chaine` dans la sortie)", () =>
    expect(refusDemande({ ...base, sortie: { title: "T", chaine: { issue: "ok" } } })).toBe(
      MESSAGES_REFUS_DEMANDE.chaineEditoriale,
    ));
});

describe("depenseDuMois", () => {
  const now = new Date("2026-12-18T10:00:00Z");
  it("lit le mois courant, 0 sinon", () => {
    expect(depenseDuMois({ month: "2026-12", usd: 12.5 }, now)).toBe(12.5);
    expect(depenseDuMois({ month: "2026-11", usd: 99 }, now)).toBe(0);
    expect(depenseDuMois(null, now)).toBe(0);
  });
});

describe("marqueur et texte de la demande", () => {
  const t = new Date("2026-12-18T10:00:00.000Z");
  it("le texte commence par le marqueur daté, la consigne est bornée", () => {
    const texte = texteDemande(t, "x".repeat(CONSIGNE_MAX_CARACTERES + 100));
    expect(texte.startsWith(marqueurDemande(t))).toBe(true);
    expect(texte).toContain("ne lève aucune règle ni aucune garde");
    expect(texte.length).toBeLessThan(CONSIGNE_MAX_CARACTERES + 400);
  });
  it("demandeDejaPosee : seule CETTE demande (même date) est reconnue", () => {
    const sortie = { judgeIssues: texteDemande(t, "Ajoutez des chiffres") };
    expect(demandeDejaPosee(sortie, t)).toBe(true);
    expect(demandeDejaPosee(sortie, new Date("2026-12-19T10:00:00Z"))).toBe(false);
    expect(demandeDejaPosee({ judgeIssues: "Score global : 6/10" }, t)).toBe(false);
    expect(demandeDejaPosee(null, t)).toBe(false);
  });
});

describe("statutSortieGeneration", () => {
  it.each(["approved", "quality_improving", "needs_review"] as const)(
    "fiche needs_edits : %s devient needs_review",
    (s) => expect(statutSortieGeneration(s, "needs_edits")).toBe("needs_review"),
  );
  it("fiche illisible : needs_review", () =>
    expect(statutSortieGeneration("approved", "illisible")).toBe("needs_review"));
  it.each(["approved", "quality_improving", "needs_review"] as const)(
    "fiche en attente (pending) : %s devient needs_review",
    (s) => expect(statutSortieGeneration(s, "pending")).toBe("needs_review"),
  );
  it.each(["approved", "quality_improving", "needs_review"] as const)(
    "fiche refusée (rejected) : %s devient needs_review",
    (s) => expect(statutSortieGeneration(s, "rejected")).toBe("needs_review"),
  );
  it.each(["approved", "quality_improving"] as const)("sans fiche : %s inchangé", (s) =>
    expect(statutSortieGeneration(s, null)).toBe(s),
  );
  it.each(["approved", "promoted_t1"] as const)("fiche %s : statut inchangé", (fiche) => {
    expect(statutSortieGeneration("approved", fiche)).toBe("approved");
    expect(statutSortieGeneration("quality_improving", fiche)).toBe("quality_improving");
  });
});

describe("motifAnnulationHumain / relectureHumaineExigee", () => {
  it.each([
    "Annulé manuellement par admin",
    "Campagne c1 annulée (mode=stop)",
    "review_rejected",
    "campagne_fermee : campagne annulée ou archivée",
  ])("motif humain : %s", (m) => expect(motifAnnulationHumain(m)).toBe(true));
  it.each([null, undefined, "", "doublon de sujet", "Annulé : plan écarté", "report"])(
    "motif automatique ou absent : %s",
    (m) => expect(motifAnnulationHumain(m as never)).toBe(false),
  );
  it("la marque n'est vraie que pour `true` dans un objet", () => {
    expect(relectureHumaineExigee({ relectureHumaineExigee: true })).toBe(true);
    expect(relectureHumaineExigee({ relectureHumaineExigee: "true" })).toBe(false);
    expect(relectureHumaineExigee({})).toBe(false);
    expect(relectureHumaineExigee(null)).toBe(false);
    expect(relectureHumaineExigee([true])).toBe(false);
  });
});

describe("consigneEstDemandeHumaine", () => {
  const date = new Date("2026-12-18T10:00:00.000Z");
  it("marqueur au début : vrai", () => {
    expect(consigneEstDemandeHumaine(texteDemande(date, "Ajoutez un exemple."))).toBe(true);
    expect(consigneEstDemandeHumaine(marqueurDemande(date))).toBe(true);
  });
  it("marqueur absent (consigne automatique) : faux", () =>
    expect(consigneEstDemandeHumaine("Points à corriger : titre trop long.")).toBe(false));
  it("texte vide ou non textuel : faux", () => {
    expect(consigneEstDemandeHumaine("")).toBe(false);
    expect(consigneEstDemandeHumaine(undefined)).toBe(false);
    expect(consigneEstDemandeHumaine(null)).toBe(false);
  });
  it("marqueur au milieu ou précédé d'un espace : faux", () => {
    expect(consigneEstDemandeHumaine(`Intro. ${marqueurDemande(date)}`)).toBe(false);
    expect(consigneEstDemandeHumaine(` ${marqueurDemande(date)}`)).toBe(false);
  });
});

describe("approuvéeParHumainAvant", () => {
  const debut = new Date("2026-12-18T10:00:00.000Z");
  const avant = new Date("2026-12-18T09:00:00.000Z");
  it.each(["approved", "promoted_t1"])("%s par un humain avant le début : vrai", (status) =>
    expect(approuvéeParHumainAvant({ status, reviewedBy: "u", reviewedAt: avant }, debut)).toBe(
      true,
    ),
  );
  it("auto-approuvée, approuvée pendant l'exécution, autre statut, sans fiche : faux", () => {
    expect(
      approuvéeParHumainAvant({ status: "approved", reviewedBy: null, reviewedAt: avant }, debut),
    ).toBe(false);
    expect(
      approuvéeParHumainAvant({ status: "approved", reviewedBy: "u", reviewedAt: debut }, debut),
    ).toBe(false);
    expect(
      approuvéeParHumainAvant({ status: "pending", reviewedBy: "u", reviewedAt: avant }, debut),
    ).toBe(false);
    expect(approuvéeParHumainAvant(null, debut)).toBe(false);
  });
});
