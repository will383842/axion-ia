/**
 * Nettoyeur final du TEXTE GÉNÉRÉ (relecture humaine du 2026-12-21, chantier C28).
 *
 * 1. Aucun prénom de persona dans le texte publié : l'auteur affiché par le gabarit est
 *    Williams Jullin ; l'encadré « Point de vue d'Axion-IA.com » est sa voix, sans préfixe
 *    « Manon, plume IA d'Axion-IA (…) : ». La signature de fin « L'équipe Axion-IA » disparaît
 *    (le gabarit affiche l'auteur).
 * 2. Marque : « Axion-IA.com », jamais « Axion-IA » seul. Remplacement sur des motifs sûrs, dans
 *    le TEXTE seulement : balises et attributs (href, src, alt…), URL et adresses e-mail
 *    (contact@axion-ia.com) ne sont jamais touchés.
 *
 * Fonctions pures, sans entrée-sortie.
 */

const MARQUE = "Axion-IA";

/** « Manon, plume IA d'Axion-IA (assistance IA … ) : » en tête d'un texte ou d'un paragraphe. */
const PREFIXE_PERSONA_RE =
  /(^|<p\b[^>]*>|<blockquote\b[^>]*>)\s*(?:<(?:strong|b|em|i)>)?\s*Manon\s*,?\s*(?:la\s+)?plume\s+IA\s+d[’']Axion-IA(?:\.com)?(?:\s*\([^)]*\))?\s*(?:<\/(?:strong|b|em|i)>)?\s*[:,–—-]?\s*/gi;

/** Reste d'une présentation de persona : « Manon, plume IA d'Axion-IA (assistance IA …) » ailleurs. */
const PERSONA_ISOLEE_RE =
  /\bManon\s*,?\s*(?:la\s+)?plume\s+IA\s+d[’']Axion-IA(?:\.com)?(?:\s*\([^)]*\))?/gi;

/**
 * « Manon » isolé comme signature ou autrice, jamais un prénom dans une phrase :
 *  - ligne ou paragraphe qui ne contient que « Manon » (éventuellement « par Manon », « — Manon ») ;
 *  - « par Manon » en tête d'une ligne ou d'un paragraphe ;
 *  - « Manon, plume … » (présentation de persona sans « d'Axion-IA ») jusqu'à la fin de la proposition ;
 *  - « , par Manon » / « — par Manon » en fin de ligne ou de paragraphe.
 */
const MANON_PARAGRAPHE_SEUL_RE =
  /<p\b[^>]*>\s*(?:<(?:strong|em|b|i)>\s*)*(?:[—–-]\s*)?(?:(?:par|by)\s+)?Manon\s*\.?\s*(?:<\/(?:strong|em|b|i)>\s*)*<\/p>/gi;
const MANON_LIGNE_SEULE_RE = /^[ \t]*(?:[—–-]\s*)?(?:(?:par|by)\s+)?Manon[ \t]*\.?[ \t]*$/gim;
const MANON_PAR_EN_TETE_RE = /(^|<p\b[^>]*>|\n)[ \t]*(?:par|by)\s+Manon\b\s*[,:–—-]?\s*/gi;
const MANON_PLUME_RE = /\bManon\s*,\s*(?:la\s+)?plume\b[^.<\n]*[.:]?\s*/gi;
const MANON_PAR_EN_FIN_RE = /\s*[,–—-]\s*(?:par|by)\s+Manon\s*\.?\s*(?=<\/p>|\n|$)/gi;

/** Retire « Manon » signature/autrice isolée ; un prénom dans une phrase ordinaire reste. */
function retirerManonIsole(texte: string): string {
  return texte
    .replace(MANON_PARAGRAPHE_SEUL_RE, "")
    .replace(MANON_PAR_EN_TETE_RE, (_m, debut: string) => debut)
    .replace(MANON_PLUME_RE, "")
    .replace(MANON_PAR_EN_FIN_RE, "")
    .replace(MANON_LIGNE_SEULE_RE, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Paragraphe de signature de fin : « L'équipe Axion-IA » (seul dans son paragraphe ou en dernière ligne). */
const SIGNATURE_EQUIPE_PARAGRAPHE_RE =
  /<p\b[^>]*>\s*(?:<(?:strong|em|b|i)>\s*)*(?:[—–-]\s*)?L[’']équipe\s+Axion-IA(?:\.com)?\s*\.?\s*(?:<\/(?:strong|em|b|i)>\s*)*<\/p>\s*$/i;
const SIGNATURE_EQUIPE_LIGNE_RE = /\s*(?:[—–-]\s*)?L[’']équipe\s+Axion-IA(?:\.com)?\s*\.?\s*$/i;

/** Retire le prénom de persona et la signature « L'équipe Axion-IA ». */
export function retirerPersonaEtSignature(texte: string): string {
  if (!texte) return texte;
  let out = texte.replace(PREFIXE_PERSONA_RE, (_m, debut: string) => debut);
  out = out.replace(PERSONA_ISOLEE_RE, "");
  if (/Manon/i.test(out)) out = retirerManonIsole(out);
  // Une signature de fin peut précéder la section « Sources » : on traite le corps seul.
  const iSources = out.search(/<section\b[^>]*\bid=["']sources-axion["']/i);
  const corps = iSources >= 0 ? out.slice(0, iSources) : out;
  const reste = iSources >= 0 ? out.slice(iSources) : "";
  let corpsNet = corps.trimEnd().replace(SIGNATURE_EQUIPE_PARAGRAPHE_RE, "");
  if (corpsNet === corps.trimEnd()) corpsNet = corpsNet.replace(SIGNATURE_EQUIPE_LIGNE_RE, "");
  out = reste ? `${corpsNet.trimEnd()}\n${reste}` : corpsNet.trimEnd();
  return out;
}

/** Fragments à ne jamais toucher : adresses http(s), www., e-mails, domaines axion-ia.xxx. */
const PROTEGE_RE =
  /(?:https?:\/\/|www\.)[^\s"'<>)]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\b[\w-]*axion-ia\.[a-z]{2,}\b[^\s"'<>)]*/gi;

/** « Axion-IA » seul : pas déjà suivi de « .com », pas collé à un mot, un tiret ou un point. */
const MARQUE_SEULE_RE = /(?<![\w@./-])Axion-IA(?![\w-]|\.(?:com|fr)\b)/g;

function marquerSegmentTexte(segment: string): string {
  // Découpe en alternant texte libre / fragment protégé (indices impairs = protégés).
  const parts: string[] = [];
  let dernier = 0;
  for (const m of segment.matchAll(PROTEGE_RE)) {
    parts.push(segment.slice(dernier, m.index));
    parts.push(m[0]);
    dernier = (m.index ?? 0) + m[0].length;
  }
  parts.push(segment.slice(dernier));
  return parts
    .map((p, i) => (i % 2 === 1 ? p : p.replace(MARQUE_SEULE_RE, `${MARQUE}.com`)))
    .join("");
}

/**
 * Écrit « Axion-IA.com » à la place de « Axion-IA » seul. Sur du HTML, seuls les nœuds de texte
 * sont traités (balises et attributs intacts).
 */
export function ecrireMarqueAxionIaCom(texte: string): string {
  if (!texte || !texte.includes(MARQUE)) return texte;
  if (!texte.includes("<")) return marquerSegmentTexte(texte);
  return texte
    .split(/(<[^>]*>)/)
    .map((seg) => (seg.startsWith("<") ? seg : marquerSegmentTexte(seg)))
    .join("");
}

/** Chaîne de nettoyage complète d'un texte généré (persona, signature, marque). */
export function nettoyerTexteGenere(texte: string): string {
  return ecrireMarqueAxionIaCom(retirerPersonaEtSignature(texte));
}

/** Applique `nettoyerTexteGenere` à toutes les chaînes d'une valeur JSON (FAQ, avis, etc.). */
export function nettoyerValeurGeneree<T>(valeur: T): T {
  if (typeof valeur === "string") return nettoyerTexteGenere(valeur) as unknown as T;
  if (Array.isArray(valeur)) return valeur.map((v) => nettoyerValeurGeneree(v)) as unknown as T;
  if (valeur && typeof valeur === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valeur as Record<string, unknown>)) {
      out[k] = nettoyerValeurGeneree(v);
    }
    return out as T;
  }
  return valeur;
}

/** Champs texte de la sortie d'un générateur nettoyés avant les métas et les portes. */
export const CHAMPS_GENERES_A_NETTOYER: ReadonlyArray<string> = [
  "title",
  "metaTitle",
  "metaDescription",
  "excerpt",
  "h1",
  "h1Title",
  "titleH1",
  "bodyHtml",
  "directAnswer",
  "keyTakeaway",
  "faqJson",
  "faq",
  "expertQuote",
];

/** Nettoie en place les champs de `CHAMPS_GENERES_A_NETTOYER` présents dans `sortie`. */
export function nettoyerChampsGeneres(sortie: Record<string, unknown>): void {
  for (const champ of CHAMPS_GENERES_A_NETTOYER) {
    if (sortie[champ] !== undefined && sortie[champ] !== null) {
      sortie[champ] = nettoyerValeurGeneree(sortie[champ]);
    }
  }
}
