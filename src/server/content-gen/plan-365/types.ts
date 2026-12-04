export type IntentionPlan = "information" | "décision" | "comparaison";

export interface SujetPlan365 {
  readonly n: number; // 1..365
  readonly jourCible: string; // "2026-12-01" (jour civil, heure de Paris)
  readonly id: string; // "E01" | "C035" …
  readonly question: string; // titre imposé
  readonly motCle: string; // mot-clé principal
  readonly intention: IntentionPlan;
  readonly modele: string; // conservé, non utilisé au lot 1
  readonly cta: "diagnostic" | "journee-ia";
  readonly cible: "PME" | "TPE";
  readonly secteurSlug: string | null;
  readonly activiteSlug: string | null;
  /** La question porte une date : périmée si trop en retard. */
  readonly titreDate: boolean;
}
