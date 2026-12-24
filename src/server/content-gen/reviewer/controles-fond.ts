/**
 * FOND-J : quatre contrôles de FOND du juge (`llm-judge.ts`), seuls motifs bloquants ajoutés.
 *
 * Code pur : la consigne à joindre au prompt système, la liste des sources à joindre au prompt
 * utilisateur, et la lecture d'un problème rendu par le modèle. Un problème qui porte un des
 * quatre codes est un P0 (bloquant) ; tout autre garde la sévérité lue. Décision de Will : seul
 * le fond grave bloque une publication, la forme est corrigée ou notée.
 *
 * Le juge n'a pas accès au web : en cas de simple doute, il rend un P2 sans code.
 */
import type { IssueSeverity } from "./llm-judge";

export const CODES_CONTROLES_FOND = [
  "titre_non_tenu",
  "chiffre_etude_non_fiable",
  "outil_indisponible_france",
  "fait_grave_sources_insuffisantes",
] as const;

export type CodeControleFond = (typeof CODES_CONTROLES_FOND)[number];

/** Bloc à insérer dans le prompt système du juge (sans accents, comme le reste du prompt). */
export const CONSIGNES_CONTROLES_FOND = `<controles_fond>
Quatre controles de FOND. Chaque defaut avere est un P0 et porte son "code" dans l'issue :
- "code": "titre_non_tenu" : le titre doit etre reellement tenu par le corps. Defaut si le corps ne donne pas ce que le titre annonce (nombre d'elements, comparaison, methode, reponse, public ou secteur) ou dit le contraire. Longueur, style ou mot-cle du titre : jamais ce code.
- "code": "chiffre_etude_non_fiable" : un chiffre d'etude, d'enquete ou de statistique doit etre exact et attribue a une source nommee (organisme ou etude identifiable, dans le texte ou dans <sources_liees>). Defaut si la source manque ou reste vague ("selon une etude", "les experts"), si le chiffre se contredit d'un endroit a l'autre, ou s'il est faux a ta connaissance. Un prix, une date, une duree, une etape numerotee ou un calcul presente comme exemple n'est pas un chiffre d'etude.
- "code": "outil_indisponible_france" : un outil cite comme utilisable par le lecteur doit etre disponible en France. Defaut si tu sais qu'il n'y est pas propose ou qu'il est arrete, et que l'article ne le dit pas.
- "code": "fait_grave_sources_insuffisantes" : un fait grave sur une entreprise nommee (condamnation, sanction, fraude, fuite de donnees, faillite, accident, licenciements) exige au moins 2 sources nommees et distinctes. Deux liens du meme editeur, ou une reprise du meme communique, comptent pour une seule source.
En cas de simple doute (tu ne peux pas verifier, ou un outil trop recent pour toi) : P2 "a verifier", sans "code". Cite dans "issue" le passage exact en cause.
Ce bloc n'ajoute aucun autre motif de P0 : un defaut de forme (longueur, style, structure, SEO, maillage) reste P1 ou P2.
</controles_fond>`;

/** Le code de contrôle de fond porté par un problème du modèle, s'il est connu. */
export function codeControleFond(code: unknown): CodeControleFond | undefined {
  if (typeof code !== "string") return undefined;
  const lu = code.trim();
  return CODES_CONTROLES_FOND.find((c) => c === lu);
}

/** Sévérité retenue : P0 pour un contrôle de fond, sinon celle déjà lue, inchangée. */
export function severiteControleFond(code: unknown, severite: IssueSeverity): IssueSeverity {
  return codeControleFond(code) ? "P0" : severite;
}

function texteLisible(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:lt|gt|#0*60|#0*62|#x0*3[ce]);/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/[<>\s]+/g, " ")
    .replace(/ ,/g, ",")
    .trim();
}

/** Valeur du vrai attribut `href` (jamais `data-href`), avec ou sans guillemets. */
function hrefDe(attributs: string): string {
  for (const a of attributs.matchAll(
    /([^\s"'/=]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g,
  )) {
    if (a[1]?.toLowerCase() === "href") return a[2] ?? a[3] ?? a[4] ?? "";
  }
  return "";
}

/**
 * Sources externes liées dans le corps, à joindre au prompt utilisateur : le juge reçoit le texte
 * sans balises quand il existe, donc sans les liens, et prendrait un chiffre sourcé par un lien
 * pour un chiffre sans source. Chaîne vide si aucun lien externe.
 */
export function blocSourcesPourJuge(bodyHtml: string): string {
  const sources = new Map<string, string>();
  // Valeurs entre guillemets lues d'un bloc : un « > » dans un attribut ne ferme pas la balise.
  for (const m of bodyHtml.matchAll(
    /<a(?=[\s/])((?:"[^"]*"|'[^']*'|[^<>"'])*)>([\s\S]*?)<\/a>/gi,
  )) {
    const brut = hrefDe(m[1] ?? "")
      .trim()
      .replace(/&amp;/gi, "&");
    if (!/^https?:\/\//i.test(brut) || !URL.canParse(brut)) continue;
    const url = new URL(brut);
    if (/^(?:.+\.)?axion-ia\.com$/.test(url.hostname) || sources.has(url.href)) continue;
    sources.set(url.href, texteLisible(m[2] ?? "") || url.hostname);
  }
  if (sources.size === 0) return "";
  const lignes = [...sources].map(([url, intitule]) => `- ${intitule} : ${url}`);
  return `<sources_liees>\n${lignes.join("\n")}\n</sources_liees>`;
}
