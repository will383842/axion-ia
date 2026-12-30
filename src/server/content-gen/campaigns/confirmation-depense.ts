// Le coût n'est jamais bloquant : une dépense qui peut dépasser le budget restant est ANNONCÉE, puis
// confirmée par une case cochée. PUR : aucune base, aucun import Next (utilisé par le serveur, les
// récapitulatifs et l'assistant).

export interface AvertissementDepense {
  /** `null` = campagne sans limite. */
  readonly estimeUsd: number | null;
  readonly maxUsd: number | null;
  /** `null` = non connu. */
  readonly resteJourUsd: number | null;
  readonly resteMoisUsd: number | null;
  /**
   * Empreinte de ce qui est montré : renvoyée par l'écran, comparée à celle du moment. Format
   * `estimé|maximum|natures|chiffres de la réservation`. Les restes du jour et du mois n'y sont
   * pas : ils bougent à chaque appel payant. Seule la NATURE des avertissements compte.
   */
  readonly montants: string;
  /** Phrases à afficher telles quelles. */
  readonly phrases: ReadonlyArray<string>;
  /** Titre de l'encadré quand le budget restant n'est pas en cause. */
  readonly titre?: string;
}

/** Ce que l'écran renvoie : la case, et les montants qu'il montrait. */
export interface ReponseConfirmation {
  readonly confirmee: boolean;
  readonly montants: string;
}

/**
 * Ce qui arrive APRÈS la confirmation (les plafonds appliqués pendant la génération ne changent
 * pas) : voir `queue/workers/lib-report-borne.ts` (un budget atteint : attente sans limite de reports) et
 * `lib/cost-tracker.ts` (mois).
 */
export const SUITE_APRES_CONFIRMATION: ReadonlyArray<string> = [
  "Confirmer ne change aucun plafond.",
  "Quand le budget du jour ou du mois est atteint, l'article attend. Il repart seul quand le budget le permet.",
  "Le plafond de dépense par article reste appliqué : un article qui l'atteint est arrêté.",
  "Si le plafond du mois d'un fournisseur est atteint, l'écriture peut s'arrêter jusqu'au mois suivant ou jusqu'à ce que ce plafond soit relevé. Des articles pas encore écrits peuvent être annulés à la fin de la campagne.",
];

const usd = (v: number): string => `${Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")} $`;

const montant = (v: number | null): string => (v === null ? "?" : v.toFixed(2));

/** Lit une empreinte ; `null` si elle n'a pas la forme attendue. */
function lireEmpreinte(e: string) {
  const [estime, max, natures, reservation, ...reste] = e.split("|");
  if (reservation === undefined || reste.length > 0) return null;
  return { estime, max, natures: (natures ?? "").split(",").filter(Boolean), reservation };
}

/**
 * Vrai si l'écran montrait déjà tout ce qu'il faudrait confirmer maintenant. Un avertissement qui
 * disparaît ne fait rien redemander ; un nouveau, oui.
 */
function dejaMontre(montres: string, actuels: string): boolean {
  const vu = lireEmpreinte(montres);
  const la = lireEmpreinte(actuels);
  if (!vu || !la) return false;
  return (
    vu.estime === la.estime &&
    vu.max === la.max &&
    la.natures.every((n) => vu.natures.includes(n)) &&
    (la.reservation === "" || vu.reservation === la.reservation)
  );
}

const TOTAL_EN_HAUSSE = "total-en-hausse";

/**
 * Vrai si le montant maximal d'aujourd'hui dépasse celui que l'écran montrait, même quand
 * l'avertissement a disparu. Reste vrai tant que cette hausse attend sa case.
 */
export function totalEnHausse(
  reponse: ReponseConfirmation | undefined,
  maxUsd: number | null,
): boolean {
  const vu = lireEmpreinte(reponse?.montants ?? "");
  if (!vu) return false;
  if (vu.natures.includes(TOTAL_EN_HAUSSE)) return true;
  if (vu.max === "?") return false;
  return maxUsd === null || Number(montant(maxUsd)) > Number(vu.max);
}

export function evaluerDepense(d: {
  readonly estimeUsd: number | null;
  readonly maxUsd: number | null;
  readonly resteJourUsd: number | null;
  readonly resteMoisUsd: number | null;
  /** Alerte « les campagnes actives réservent plus que le budget du jour », sinon `null`. */
  readonly alerteReservation: string | null;
  /** Le montant maximal dépasse celui que l'écran avait montré : à reconfirmer, quoi qu'il en soit. */
  readonly totalEnHausse?: boolean;
}): AvertissementDepense | null {
  const { estimeUsd, maxUsd, resteJourUsd, resteMoisUsd, alerteReservation } = d;
  const natures = [
    alerteReservation === null ? null : "reservation",
    maxUsd === null ? "sans-limite" : null,
    resteJourUsd === null ? "jour-inconnu" : null,
    maxUsd !== null && resteJourUsd !== null && maxUsd > resteJourUsd ? "depasse-jour" : null,
    maxUsd !== null && resteMoisUsd !== null && maxUsd > resteMoisUsd ? "depasse-mois" : null,
  ].filter((n) => n !== null);
  const seuleHausse = d.totalEnHausse === true && natures.length === 0;
  if (d.totalEnHausse) natures.push(TOTAL_EN_HAUSSE);
  if (natures.length === 0) return null;
  // Affiché « non connu » sans être à lui seul un motif de confirmation.
  if (resteMoisUsd === null) natures.push("mois-inconnu");
  return {
    estimeUsd,
    maxUsd,
    resteJourUsd,
    resteMoisUsd,
    ...(seuleHausse ? { titre: "Le montant maximal a augmenté depuis votre lecture." } : {}),
    montants: [
      montant(estimeUsd),
      montant(maxUsd),
      natures.join(","),
      // Les chiffres de l'alerte de réservation (rythmes et réglages) ne changent que par paliers.
      (alerteReservation?.match(/\d+(?:,\d+)?/g) ?? []).join("_"),
    ]
      .join("|")
      .slice(0, 200),
    phrases: [
      estimeUsd === null
        ? "Montant estimé : inconnu, la campagne est sans limite."
        : `Montant estimé : ${usd(estimeUsd)}.`,
      maxUsd === null
        ? "Montant maximal : aucun, la campagne écrit jusqu'à ce que vous l'arrêtiez."
        : `Montant maximal : ${usd(maxUsd)}.`,
      resteJourUsd === null
        ? "Budget restant aujourd'hui : non connu."
        : `Budget restant aujourd'hui : ${usd(resteJourUsd)}.`,
      resteMoisUsd === null
        ? "Budget restant ce mois : non connu."
        : `Budget restant ce mois : ${usd(resteMoisUsd)}.`,
      ...(alerteReservation === null ? [] : [alerteReservation]),
      ...SUITE_APRES_CONFIRMATION,
    ],
  };
}

/**
 * Ce qu'il faut confirmer pour ajouter des articles. L'empreinte porte le nombre ajouté et le total
 * d'avant : après un premier ajout, le même écran ne peut pas en faire un second (double clic).
 */
export function confirmationAjout(d: {
  readonly nombre: number;
  readonly totalAvant: number;
  readonly estimeUsd: number;
  readonly maxUsd: number;
  /** Avertissement sur tout ce qui restera à écrire ; `null` si le budget suffit. */
  readonly budget: AvertissementDepense | null;
}): AvertissementDepense {
  const { nombre, totalAvant, estimeUsd, maxUsd, budget } = d;
  const vu = budget ? lireEmpreinte(budget.montants) : null;
  return {
    estimeUsd,
    maxUsd,
    resteJourUsd: budget?.resteJourUsd ?? null,
    resteMoisUsd: budget?.resteMoisUsd ?? null,
    montants: [
      `${nombre}+${totalAvant}:${montant(estimeUsd)}`,
      montant(maxUsd),
      (vu?.natures ?? []).join(","),
      vu?.reservation ?? "",
    ]
      .join("|")
      .slice(0, 200),
    phrases: [
      `Articles ajoutés : ${nombre} (la campagne passe de ${totalAvant} à ${totalAvant + nombre}).`,
      `Coût estimé de l'ajout : ${usd(estimeUsd)}.`,
      `Coût maximal de l'ajout : ${usd(maxUsd)}.`,
      ...(budget ? ["Avec cet ajout, pour tout ce qui reste à écrire :", ...budget.phrases] : []),
    ],
  };
}

export type VerdictConfirmation = "ok" | "manquante" | "changee";

export function jugerConfirmation(
  avertissement: AvertissementDepense | null,
  reponse: ReponseConfirmation | undefined,
): VerdictConfirmation {
  const montres = reponse?.montants ?? "";
  if (avertissement === null) return "ok";
  if (montres !== "" && !dejaMontre(montres, avertissement.montants)) return "changee";
  return reponse?.confirmee === true && montres !== "" ? "ok" : "manquante";
}

export const MESSAGE_CONFIRMATION_MANQUANTE =
  "Cette dépense peut dépasser le budget restant : lisez les montants, cochez « Je confirme cette dépense », puis recommencez. Rien n'a été fait.";
export const MESSAGE_MONTANTS_CHANGES = "Les chiffres ont changé, vérifiez le récapitulatif.";

export const messageConfirmation = (v: "manquante" | "changee"): string =>
  v === "manquante" ? MESSAGE_CONFIRMATION_MANQUANTE : MESSAGE_MONTANTS_CHANGES;

/** Montants à écrire au journal quand une dépense a été confirmée. */
export function journalConfirmation(a: AvertissementDepense | null): {
  confirmationDepense?: Record<string, number | null>;
} {
  if (a === null) return {};
  return {
    confirmationDepense: {
      estimeUsd: a.estimeUsd,
      maxUsd: a.maxUsd,
      resteJourUsd: a.resteJourUsd,
      resteMoisUsd: a.resteMoisUsd,
    },
  };
}

/** Lit la case et les montants d'un formulaire. */
export function lireReponseConfirmation(formData: FormData): ReponseConfirmation {
  const montants = formData.get("montantsAffiches");
  return {
    confirmee: formData.get("confirmeDepense") === "oui",
    montants: typeof montants === "string" ? montants : "",
  };
}
