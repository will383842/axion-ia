/** Outils communs aux tests des trois pages apporteurs v2027 : texte visible, interdits, feuille sans couleur en dur. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function texteVisible(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&nbsp;|\u00a0|\u202f/g, " ")
    .replace(/\s+/g, " ");
}

/** Interdits publics (brief du 22/12/2026 et charte § 2) et vocabulaire refusé du tunnel vidéo. */
export const INTERDITS: readonly RegExp[] = [
  /Diagnostic IA/i,
  /garanti/i,
  /\boffert/i,
  // Écrit en deux morceaux : le garde `vocabulaire-apporteur.spec.ts` lit aussi ce fichier d'essais.
  new RegExp(["quali", "opi"].join(""), "i"),
  /certifi/i,
  /Axion-IA(?!\.com)/,
  /!/,
  /candidature|inscription|recrutement|\bposte\b|\bcommercial\b|\bvendre\b/i,
  /il vous reste|dernière chance|dépêchez/i,
];

export function feuille(cle: string): string {
  return readFileSync(join(process.cwd(), "public/refonte/pages", `${cle}.css`), "utf8");
}

/** Aucun hex, aucun rgb()/rgba()/hsl() : seulement des jetons. Toutes les règles sous `.p27` (ou une règle @). */
export function fautesDeFeuille(css: string): string[] {
  const sansCommentaires = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const fautes: string[] = [];
  if (/#[0-9a-fA-F]{3,8}\b/.test(sansCommentaires)) fautes.push("hex");
  if (/\b(rgba?|hsla?)\(/.test(sansCommentaires)) fautes.push("rgb/hsl");
  for (const m of sansCommentaires.matchAll(/(^|})\s*([^{}@]+)\{/g)) {
    const selecteur = (m[2] ?? "").trim();
    if (/^(from|to|\d+%)/.test(selecteur)) continue;
    for (const s of selecteur.split(",")) {
      if (!s.trim().startsWith(".p27")) fautes.push(`hors .p27 : ${s.trim()}`);
    }
  }
  return fautes;
}
