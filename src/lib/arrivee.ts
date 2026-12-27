/**
 * C7a — page et canal d'ARRIVÉE du visiteur (plan prospects, lot C7a).
 *
 * Ce qu'on garde, et seulement après « Accepter » : le chemin public de la page où le visiteur a
 * accepté (`pa`), un canal en un mot (`ca` : google, bing, ia, direct, autre) et le jour (`le`).
 * Jamais l'adresse complète du référent : le navigateur n'envoie que l'HÔTE, le serveur le
 * réduit encore à un canal et ne garde pas l'hôte.
 *
 * ÉTEINT par défaut : sans `PROSPECTS_ARRIVEE_ENABLED="true"` exact, ni cookie, ni écriture.
 */
export interface Arrivee {
  /** Chemin public de la page d'arrivée. */
  readonly pa: string;
  /** Canal : google | bing | ia | direct | autre. */
  readonly ca: string;
  /** Jour du premier ACCORD donné (rien n'est gardé avant le clic), AAAA-MM-JJ. */
  readonly le: string;
}

export const DUREE_ARRIVEE_JOURS = 30;

/** Conservation de la trace d'arrivée (page, canal, jour), en mois : purgée par le worker, annoncée par la notice. */
export const ARRIVEE_CONSERVATION_MOIS = 13;
export const PA_MAX = 300;

export function arriveeActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["PROSPECTS_ARRIVEE_ENABLED"] === "true";
}

/** Lettres, chiffres, `-`, `_`, `.` et `/` : rien qui puisse porter une adresse ou un nom propre encodé. */
const FORME_CHEMIN = /^\/(?:[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\/?)?$/;

/**
 * Pages dont l'adresse peut porter un JETON SECRET ou qui relèvent de l'espace privé d'une personne
 * (signature, émargement, présence, enquête, mission, espace client, questionnaire, retrait, avis,
 * accès, RGPD, désinscription…). Jamais enregistrées : le chemin partirait dans le cookie, puis EN CLAIR en base.
 * Liste NOIRE sur le premier segment (après `fr`/`en` éventuel) ; sous-chemins pour `avis` et `equipe`,
 * dont la racine est publique. Source unique, aussi sérialisée dans le script de la bannière.
 */
export const CHEMIN_PRIVE_SOURCE =
  "^/(?:(?:fr|en)/)?(?:portail|espace-client|espace-formateur|espace-ressources|mes-donnees|mes-ressources|rgpd|desabonnement|desinscription|verifier-attestation|completer-ma-candidature|vivier-opposition|confirmation|corrections|reclamations|avis/(?:donner|collaborateur)|equipe/(?:questionnaire|retrait))(?:/|$)";

/**
 * Un segment qui ressemble à un jeton : 20 caractères ou plus, majuscule ET chiffre sans tiret
 * (jeton base64url), ou 24 caractères hexadécimaux ou plus (identifiant, UUID sans tirets).
 * Défense en profondeur : attrape un jeton sur une route que la liste noire ne connaît pas.
 */
export const SEGMENT_JETON_SOURCE =
  "(?:^|/)(?=[^/]*[A-Z])(?=[^/]*[0-9])[A-Za-z0-9_-]{20,}(?:/|$)|(?:^|/)(?=[^/]*[0-9])[0-9a-fA-F]{24,}(?:/|$)|(?:^|/)[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:/|$)";

const CHEMIN_PRIVE = new RegExp(CHEMIN_PRIVE_SOURCE, "i");
const SEGMENT_JETON = new RegExp(SEGMENT_JETON_SOURCE);

/** Vrai si le chemin est une page publique de prospection (ni privée, ni porteuse d'un jeton, ni la console). */
export function cheminArriveeEstPublic(
  chemin: string,
  segmentAdmin: string | null = process.env["ADMIN_URL_PREFIX"] ?? null,
): boolean {
  if (CHEMIN_PRIVE.test(chemin)) return false;
  if (SEGMENT_JETON.test(chemin)) return false;
  if (segmentAdmin) {
    const premier = chemin.replace(/^\/(?:fr|en)(?=\/)/i, "").split("/")[1] ?? "";
    if (premier.toLowerCase() === segmentAdmin.toLowerCase()) return false;
  }
  return true;
}

/** Un chemin public de forme stricte, ou `null`. Aucune réécriture : une valeur douteuse tombe. */
export function normaliserCheminArrivee(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  if (valeur.length === 0 || valeur.length >= PA_MAX + 1) return null;
  if (!FORME_CHEMIN.test(valeur)) return null;
  if (!cheminArriveeEstPublic(valeur)) return null;
  if (valeur.split("/").includes("..")) return null;
  if (valeur === "/api" || valeur.startsWith("/api/")) return null;
  if (/^\/(?:fr|en)\/api(?:\/|$)/.test(valeur)) return null;
  return valeur;
}

const FORME_HOTE = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/;

/** L'hôte seul d'un référent (adresse complète ou hôte nu), en minuscules ; `null` si illisible. */
export function hoteSeul(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  const s = valeur.trim();
  if (s.length === 0 || s.length > 300) return null;
  let hote = s;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      if (u.protocol !== "https:" && u.protocol !== "http:") return null;
      hote = u.hostname;
    } catch {
      return null;
    }
  }
  hote = hote.toLowerCase();
  return FORME_HOTE.test(hote) ? hote : null;
}
