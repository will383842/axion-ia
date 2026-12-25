/**
 * MIN-1 — Le nom de la marque s'écrit « Axion-IA.com » (jamais « Axion-IA » seul) dans les textes
 * générés. Normalisation DÉTERMINISTE appliquée après génération, avant la publication.
 *
 * Ne touche jamais : une URL, une adresse e-mail, un identifiant de code (le motif exige que
 * « Axion-IA » ne soit ni précédé ni suivi d'un caractère d'identifiant, de « / », « @ », « - »
 * ou d'un point suivi d'une lettre), ni « Axion IA SAS » (sans tiret). La forme ne bloque jamais.
 */

const MARQUE_SANS_COM = /(?<![\w@/.\-:])Axion-IA(?!\.[A-Za-z]|[\w@/\-])/g;

/** Remplace « Axion-IA » (non suivi de « .com ») par « Axion-IA.com ». */
export function normaliserNomMarqueCom(texte: string): string {
  return texte.replace(MARQUE_SANS_COM, "Axion-IA.com");
}

/** Champs texte de la sortie d'un générateur où la marque peut apparaître. */
const CHAMPS_TEXTE = [
  "title",
  "metaTitle",
  "metaDescription",
  "directAnswer",
  "bodyHtml",
  "bodyText",
  "keyTakeaway",
  "heroImageAlt",
] as const;

function normaliserFaq(faq: unknown): unknown {
  if (!Array.isArray(faq)) return faq;
  return faq.map((f) => {
    if (!f || typeof f !== "object") return f;
    const o = f as Record<string, unknown>;
    return {
      ...o,
      ...(typeof o["question"] === "string"
        ? { question: normaliserNomMarqueCom(o["question"]) }
        : {}),
      ...(typeof o["answer"] === "string" ? { answer: normaliserNomMarqueCom(o["answer"]) } : {}),
    };
  });
}

/**
 * Normalise EN PLACE la sortie générée : textes, FAQ et avis d'expert (nom, titre, texte).
 * Ne modifie ni le slug, ni les URL, ni les tags techniques. Jamais bloquant.
 */
export function normaliserNomMarqueDansSortie(sortie: Record<string, unknown>): void {
  for (const champ of CHAMPS_TEXTE) {
    const v = sortie[champ];
    if (typeof v === "string") sortie[champ] = normaliserNomMarqueCom(v);
  }
  if (sortie["faq"] !== undefined) sortie["faq"] = normaliserFaq(sortie["faq"]);
  const quote = sortie["expertQuote"];
  if (quote && typeof quote === "object") {
    const q = quote as Record<string, unknown>;
    for (const k of ["name", "title", "text"]) {
      if (typeof q[k] === "string") q[k] = normaliserNomMarqueCom(q[k] as string);
    }
  }
}
