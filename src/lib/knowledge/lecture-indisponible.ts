/**
 * Erreur « la base est injoignable » levée par les lecteurs publics de fiche
 * (KB, FAQ) : « absent » (→ `null`, 404 voulu) et « panne » (→ cette erreur,
 * 5xx non cachée, l'ISR garde la dernière bonne version) ne se confondent plus.
 *
 * Module minuscule, sans import, sur le modèle de `SitemapDbIndisponibleError`.
 */
export class LectureBaseIndisponibleError extends Error {
  readonly source: "kb" | "faq";

  constructor(source: "kb" | "faq", cause?: unknown) {
    super(`[${source}] lecture indisponible : base injoignable`, { cause });
    this.name = "LectureBaseIndisponibleError";
    this.source = source;
  }
}
