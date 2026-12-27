/**
 * Depuis « prix, financement, texte caché » : une fiche dont le corps est illisible ne s'approuve
 * plus (les contrôles ne peuvent pas être faits). Les tests qui portent sur autre chose décrivent
 * leurs fiches sans texte : on leur en donne un neutre, et rien d'autre n'est touché.
 */
type Fiche = { job?: Record<string, unknown> } | null | undefined;

export function avecCorps<T>(fiche: T): T {
  const f = fiche as Fiche;
  if (!f?.job || f.job["outputJsonRaw"] !== undefined) return fiche;
  return {
    ...(f as object),
    job: {
      contentType: "blog_article",
      ...f.job,
      outputJsonRaw: { title: "Titre", bodyHtml: "<p>Texte neutre.</p>" },
    },
  } as T;
}

export const avecCorpsListe = <T>(fiches: T): T =>
  (Array.isArray(fiches) ? fiches.map(avecCorps) : fiches) as T;
