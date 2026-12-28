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
  /** Empreinte des montants montrés : renvoyée par l'écran, comparée à celle du moment. */
  readonly montants: string;
  /** Phrases à afficher telles quelles. */
  readonly phrases: ReadonlyArray<string>;
}

/** Ce que l'écran renvoie : la case, et les montants qu'il montrait. */
export interface ReponseConfirmation {
  readonly confirmee: boolean;
  readonly montants: string;
}

/**
 * Ce qui arrive APRÈS la confirmation (les plafonds appliqués pendant la génération ne changent
 * pas) : voir `queue/lib-report-borne.ts` (report puis arrêt) et `lib/cost-tracker.ts` (mois).
 */
export const SUITE_APRES_CONFIRMATION: ReadonlyArray<string> = [
  "Confirmer ne change aucun plafond : pendant l'écriture, une fois le plafond de dépense du jour atteint, les articles restants sont repoussés au lendemain.",
  "Un article repoussé trop de fois (5 par défaut) est arrêté : il faudra le relancer à la main.",
  "Si le plafond du mois d'un fournisseur est atteint, la génération peut s'arrêter jusqu'au mois suivant ou jusqu'au relèvement du plafond, et des articles peuvent échouer.",
];

const usd = (v: number): string => `${Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")} $`;

const montant = (v: number | null): string => (v === null ? "?" : v.toFixed(2));

export function evaluerDepense(d: {
  readonly estimeUsd: number | null;
  readonly maxUsd: number | null;
  readonly resteJourUsd: number | null;
  readonly resteMoisUsd: number | null;
  /** Alerte « les campagnes actives réservent plus que le budget du jour », sinon `null`. */
  readonly alerteReservation: string | null;
}): AvertissementDepense | null {
  const { estimeUsd, maxUsd, resteJourUsd, resteMoisUsd, alerteReservation } = d;
  const depasse =
    alerteReservation !== null ||
    maxUsd === null ||
    resteJourUsd === null ||
    maxUsd > resteJourUsd ||
    (resteMoisUsd !== null && maxUsd > resteMoisUsd);
  if (!depasse) return null;
  return {
    estimeUsd,
    maxUsd,
    resteJourUsd,
    resteMoisUsd,
    montants: [
      ...[estimeUsd, maxUsd, resteJourUsd, resteMoisUsd].map(montant),
      // Les chiffres de l'alerte de réservation sont eux aussi montrés à l'écran.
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

export type VerdictConfirmation = "ok" | "manquante" | "changee";

export function jugerConfirmation(
  avertissement: AvertissementDepense | null,
  reponse: ReponseConfirmation | undefined,
): VerdictConfirmation {
  const montres = reponse?.montants ?? "";
  if (montres !== "" && montres !== avertissement?.montants) return "changee";
  if (avertissement === null) return "ok";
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
