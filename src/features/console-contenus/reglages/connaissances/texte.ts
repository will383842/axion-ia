// Texte lisible d'une fiche : le texte brut s'il existe, sinon le HTML sans ses balises.

export function texteLisible(bodyText: string | null, body: string): string {
  const brut = bodyText?.trim();
  if (brut) return brut;
  return body
    .replace(/<\/(p|h[1-6]|li|blockquote|tr)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
