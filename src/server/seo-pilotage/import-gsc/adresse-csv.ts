/**
 * Import GSC (V2-5) : normalisation minimale des adresses d'un export, PURE.
 * Même forme que l'inventaire (V2-4) : schéma + hôte en minuscules + chemin + requête triée, sans
 * fragment, `&amp;` décodé ; hôte hors `axion-ia.com` / `www.axion-ia.com` refusé.
 * (K2 fournit `inventaire/adresse.ts` ; à unifier quand les deux PR seront fusionnées.)
 */
import { decoderEntites } from "../coherence-plan/analyser";

export interface AdresseCsv {
  readonly adresse: string;
  readonly chemin: string;
}

export function normaliserAdresseCsv(brut: string): AdresseCsv | null {
  let u: URL;
  try {
    u = new URL(decoderEntites(brut.trim()), "https://axion-ia.com");
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const hote = u.hostname.toLowerCase();
  if (hote !== "axion-ia.com" && hote !== "www.axion-ia.com") return null;
  if (u.port) return null;
  const pairs = u.search
    .replace(/^\?/, "")
    .split("&")
    .filter((p) => p !== "")
    .sort();
  const chemin = `${u.pathname}${pairs.length ? `?${pairs.join("&")}` : ""}`;
  const adresse = `${u.protocol}//${hote}${chemin}`;
  if (adresse.length > 1000) return null;
  return { adresse, chemin };
}
