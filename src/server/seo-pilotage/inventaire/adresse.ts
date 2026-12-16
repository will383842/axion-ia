/**
 * Inventaire des adresses connues de Google (V2-4) : normalisation d'une adresse. PUR (aucun import serveur).
 *
 * Une adresse normalisée = schéma + hôte (minuscules) + chemin + requête TRIÉE, sans fragment, entités
 * HTML décodées (`&amp;`). Les hôtes étrangers sont refusés. `http://` et `www.` sont GARDÉS : ce sont des
 * familles « redirection » à surveiller, pas du bruit. Une adresse mal codée (`%E9`, `%C3%28`) est GARDÉE
 * telle quelle et marquée `malCodee` : elle doit répondre 400 ou 404, jamais 500.
 */
import { decoderEntites } from "../coherence-plan/analyser";

export const HOTES_SITE = ["axion-ia.com", "www.axion-ia.com"] as const;
export const LONGUEUR_MAX = 1000;
const HOTE_PRINCIPAL = "axion-ia.com";

export interface AdresseNormalisee {
  /** URL absolue normalisée (clé unique de l'inventaire). */
  readonly adresse: string;
  /** Chemin + requête triée, sans hôte (jointure avec GscInspection / GscPageJour). */
  readonly chemin: string;
  readonly schema: "http" | "https";
  readonly hote: string;
  readonly pathname: string;
  /** Requête triée, avec « ? » ou vide. */
  readonly requete: string;
  readonly malCodee: boolean;
}

function decodageValide(chemin: string): boolean {
  try {
    decodeURIComponent(chemin);
    return true;
  } catch {
    return false;
  }
}

/**
 * `brut` : URL absolue du site, ou chemin commençant par « / » (les chemins de Search Analytics).
 * `null` si l'adresse est illisible, d'un autre hôte, d'un autre schéma, avec port ou trop longue.
 */
export function normaliserAdresse(brut: string): AdresseNormalisee | null {
  const texte = decoderEntites(brut.trim());
  if (!texte) return null;
  let u: URL;
  try {
    u = new URL(texte, `https://${HOTE_PRINCIPAL}`);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const hote = u.hostname.toLowerCase();
  if (!(HOTES_SITE as ReadonlyArray<string>).includes(hote)) return null;
  if (u.port) return null;
  const pairs = u.search
    .replace(/^\?/, "")
    .split("&")
    .filter((p) => p !== "")
    .sort();
  const requete = pairs.length ? `?${pairs.join("&")}` : "";
  const schema = u.protocol === "http:" ? "http" : "https";
  const chemin = `${u.pathname}${requete}`;
  const adresse = `${schema}://${hote}${chemin}`;
  if (adresse.length > LONGUEUR_MAX || chemin.length > LONGUEUR_MAX) return null;
  return {
    adresse,
    chemin,
    schema,
    hote,
    pathname: u.pathname,
    requete,
    malCodee: !decodageValide(u.pathname),
  };
}
