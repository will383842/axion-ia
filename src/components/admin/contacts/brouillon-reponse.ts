// Brouillon d'une réponse : gardé dans le NAVIGATEUR (jamais sur le serveur), 7 jours.
// Effacé quand l'envoi est accepté (`ok: true`), à la fermeture confirmée et à la déconnexion.
// Module sans React : la barre latérale peut l'importer sans tirer le composeur.

export const PREFIXE_BROUILLON_REPONSE = "reponse-brouillon:";
export const DUREE_BROUILLON_MS = 7 * 24 * 60 * 60 * 1000;

export interface BrouillonReponse {
  readonly corps: unknown;
  readonly sujet: string;
  readonly note: string;
  readonly modele: string;
  /** Date d'enregistrement, en millisecondes. */
  readonly enregistreLe: number;
}

const cle = (submissionId: string): string => `${PREFIXE_BROUILLON_REPONSE}${submissionId}`;

function stockage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // navigation privée, stockage bloqué : le brouillon est simplement désactivé
  }
}

export function lireBrouillon(
  submissionId: string,
  maintenant: number = Date.now(),
): BrouillonReponse | null {
  const s = stockage();
  if (!s) return null;
  try {
    const brut = s.getItem(cle(submissionId));
    if (!brut) return null;
    const b = JSON.parse(brut) as Partial<BrouillonReponse>;
    if (typeof b.enregistreLe !== "number" || maintenant - b.enregistreLe > DUREE_BROUILLON_MS) {
      s.removeItem(cle(submissionId));
      return null;
    }
    return {
      corps: b.corps ?? null,
      sujet: typeof b.sujet === "string" ? b.sujet : "",
      note: typeof b.note === "string" ? b.note : "",
      modele: typeof b.modele === "string" ? b.modele : "default",
      enregistreLe: b.enregistreLe,
    };
  } catch {
    return null;
  }
}

export function ecrireBrouillon(submissionId: string, b: BrouillonReponse): void {
  try {
    stockage()?.setItem(cle(submissionId), JSON.stringify(b));
  } catch {
    // quota plein : on perd le brouillon, pas la saisie à l'écran
  }
}

export function effacerBrouillon(submissionId: string): void {
  try {
    stockage()?.removeItem(cle(submissionId));
  } catch {
    // rien à faire
  }
}

/** Déconnexion : plus aucun brouillon ne reste sur ce poste. */
export function effacerTousLesBrouillons(): void {
  const s = stockage();
  if (!s) return;
  try {
    const aEffacer: string[] = [];
    for (let i = 0; i < s.length; i += 1) {
      const k = s.key(i);
      if (k?.startsWith(PREFIXE_BROUILLON_REPONSE)) aEffacer.push(k);
    }
    for (const k of aEffacer) s.removeItem(k);
  } catch {
    // rien à faire
  }
}
