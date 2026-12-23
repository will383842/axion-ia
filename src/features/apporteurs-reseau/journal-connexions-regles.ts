/**
 * Historique des connexions d'un apporteur : règles PURES (plan 2026-12-04, lot 7).
 * Aucun Prisma, aucune dépendance : tourne aussi dans le worker et dans les tests.
 */

export const EVENEMENTS_CONNEXION = [
  "ouverture",
  "echec_ancien_lien",
  "echec_lien_invalide",
  "echec_espace_ferme",
  "deconnexion",
  "lien_demande",
  "echec_lien_expire",
  "lien_renouvele",
] as const;

export type EvenementConnexion = (typeof EVENEMENTS_CONNEXION)[number];

export const LIBELLE_EVENEMENT: Record<EvenementConnexion, string> = {
  ouverture: "S'est connecté",
  echec_ancien_lien: "A essayé un ancien lien (remplacé depuis)",
  echec_lien_invalide: "Lien incorrect (mal copié ?)",
  echec_espace_ferme: "A essayé d'ouvrir son espace, qui est fermé",
  deconnexion: "S'est déconnecté",
  lien_demande: "A demandé un nouveau lien par e-mail",
  echec_lien_expire: "A ouvert un lien expiré",
  lien_renouvele: "A redemandé un lien (expiré)",
};

/** Une visite : des pages à moins de 30 minutes d'écart, depuis le même appareil. */
export const DUREE_VISITE_MS = 30 * 60_000;
/** Plafond de CRÉATIONS de lignes par apporteur et par heure. */
export const PLAFOND_LIGNES_HEURE = 60;
/** Combien de versions de lien en arrière on teste pour reconnaître un « ancien lien ». */
export const VERSIONS_ANCIENNES_TESTEES = 20;

export type Appareil = "telephone" | "tablette" | "ordinateur" | "inconnu";

export interface ResumeNavigateur {
  readonly appareil: Appareil;
  readonly systeme: string | null;
  readonly navigateur: string | null;
  readonly automatique: boolean;
}

/** Liste fermée (plan § 2.4). Un navigateur absent est aussi classé automatique. */
const AUTOMATIQUE =
  /bot|crawler|spider|preview|Microsoft Office|MSOffice|Outlook|GoogleImageProxy|HeadlessChrome|python|curl|Go-http-client|facebookexternalhit|Slackbot|WhatsApp/i;

function systemeDe(ua: string): string | null {
  if (/iPhone|iPad|iPod/.test(ua)) return "iOS";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "Windows";
  if (/Macintosh|Mac OS X/.test(ua)) return "macOS";
  if (/Linux|X11/.test(ua)) return "Linux";
  return null;
}

function navigateurDe(ua: string): string | null {
  // Ordre : les moteurs dérivés de Chrome/Safari se déclarent AUSSI « Chrome » ou « Safari ».
  if (/Edg(?:e|A|iOS)?\//.test(ua)) return "Edge";
  if (/SamsungBrowser/.test(ua)) return "Samsung Internet";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/FxiOS|Firefox\//.test(ua)) return "Firefox";
  if (/CriOS/.test(ua)) return "Chrome";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return null;
}

function appareilDe(ua: string): Appareil {
  if (/iPad/.test(ua)) return "tablette";
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? "telephone" : "tablette";
  if (/iPhone|iPod|Mobile/.test(ua)) return "telephone";
  if (/Windows|Macintosh|Mac OS X|Linux|X11/.test(ua)) return "ordinateur";
  return "inconnu";
}

/** Résumé lisible du navigateur, SANS version et sans jamais garder la chaîne brute. */
export function resumerNavigateur(ua: string | null): ResumeNavigateur {
  const texte = (ua ?? "").trim();
  if (texte === "") {
    return { appareil: "inconnu", systeme: null, navigateur: null, automatique: true };
  }
  return {
    appareil: appareilDe(texte),
    systeme: systemeDe(texte),
    navigateur: navigateurDe(texte),
    automatique: AUTOMATIQUE.test(texte),
  };
}

export interface LigneVisite {
  readonly evenement: string;
  readonly debutAt: Date;
  readonly finAt: Date | null;
  readonly ipHash: string | null;
  readonly appareil: string | null;
  readonly systeme: string | null;
  readonly navigateur: string | null;
}

export interface EntreeVisite {
  readonly evenement: EvenementConnexion;
  readonly ipHash: string | null;
  readonly appareil: string | null;
  readonly systeme: string | null;
  readonly navigateur: string | null;
}

/** Seules les ouvertures et les échecs se regroupent ; déconnexion et lien demandé sont ponctuels. */
function seRegroupe(e: string): boolean {
  return e === "ouverture" || e.startsWith("echec_");
}

/**
 * Cette entrée appartient-elle à la visite (ou à la série d'échecs) de cette ligne ?
 * Même événement, même empreinte d'IP, même appareil, et moins de 30 minutes depuis la dernière activité.
 */
export function memeVisite(ligne: LigneVisite, entree: EntreeVisite, maintenant: Date): boolean {
  if (!seRegroupe(entree.evenement) || ligne.evenement !== entree.evenement) return false;
  if (ligne.ipHash !== entree.ipHash) return false;
  if (
    ligne.appareil !== entree.appareil ||
    ligne.systeme !== entree.systeme ||
    ligne.navigateur !== entree.navigateur
  ) {
    return false;
  }
  const derniere = (ligne.finAt ?? ligne.debutAt).getTime();
  const ecart = maintenant.getTime() - derniere;
  return ecart >= 0 && ecart <= DUREE_VISITE_MS;
}
