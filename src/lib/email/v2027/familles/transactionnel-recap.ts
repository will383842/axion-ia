/**
 * Récapitulatif de la famille « transactionnel » (lot E1) : le bloc « Votre message » de la maquette 01.
 *
 * Module PUR. Il LIT la charge déjà envoyée par l'émetteur et n'en reprend que le SUJET, caractère pour
 * caractère : la « Référence » de la maquette n'est pas reprise (le plan S, choix d, la retire des accusés ; les
 * gabarits qui la portent la disent déjà dans leur corps). Rien n'est calculé, reformaté ni deviné.
 *
 * ⚠️ Aujourd'hui AUCUN émetteur ne pose de champ `sujet` dans la charge des accusés : `subType` est un code
 * (« audit-flash »), pas un libellé lisible, et il n'est jamais montré tel quel. Le bloc reste donc dormant
 * jusqu'à ce qu'un producteur pose un `sujet` déjà formaté (hors périmètre de ce lot : aucun producteur modifié).
 * Une ligne n'est rendue que si la charge porte une CHAÎNE lisible : « undefined », « NaN » ou une chaîne vide
 * ne peuvent pas atteindre le destinataire.
 */

export interface LigneRecapTransactionnel {
  readonly cle: string;
  readonly valeur: string;
}

export interface RecapTransactionnel {
  readonly titre: string;
  readonly lignes: readonly LigneRecapTransactionnel[];
}

type Payload = Readonly<Record<string, unknown>>;
type Locale = "fr" | "en";

/**
 * Les accusés de réception d'un message de la personne. Exclus volontairement : `chatbot-demande-transmise`
 * (son corps reprend déjà « Votre message : … »), les réponses, les liens d'accès et les messages de sécurité.
 */
const ACCUSES_DE_MESSAGE: ReadonlySet<string> = new Set([
  "contact-confirmed",
  "audit-confirmed",
  "implementation-confirmed",
  "quote-request-received",
  "podcast-demande-recue",
  "entreprise-demande-page-relance",
]);

/** Longueur au-delà de laquelle un sujet n'est plus un sujet (un message entier n'est jamais cité ici). */
const SUJET_MAX = 120;

const L = {
  fr: { titre: "Votre message", sujet: "Sujet" },
  en: { titre: "Your message", sujet: "Subject" },
} as const;

/** Chaîne exploitable : non vide, une seule ligne, jamais un reste de calcul raté. */
export function sujetLisible(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (s === "" || s.length > SUJET_MAX || /[\r\n]/.test(s)) return null;
  if (/(^|[^\p{L}])(undefined|null|NaN|Infinity)([^\p{L}]|$)/u.test(s) || s.includes("[object"))
    return null;
  return s;
}

/** Le récapitulatif d'un nom d'envoi, ou `null` (nom hors liste, ou charge sans sujet lisible). */
export function recapTransactionnel(
  nom: string,
  payload: Payload,
  locale: Locale,
): RecapTransactionnel | null {
  if (!ACCUSES_DE_MESSAGE.has(nom)) return null;
  const sujet = sujetLisible(payload["sujet"]);
  if (sujet === null) return null;
  const t = L[locale];
  return { titre: t.titre, lignes: [{ cle: t.sujet, valeur: sujet }] };
}
