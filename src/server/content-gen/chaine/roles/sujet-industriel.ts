/** Sujet d'industrie ou de sous-traitance : les plans et données du donneur d'ordre y comptent (pur). */
const INDUSTRIE =
  /sous[- ]?trait|donneurs? d.ordres?|industri|usinage|m[ée]canique|chaudronnerie|m[ée]tallurgie|d[ée]colletage|plasturgie|(?<!\p{L})usines?(?!\p{L})/iu;

export const sujetIndustriel = (textes: ReadonlyArray<string | null | undefined>): boolean =>
  textes.some((t) => !!t && INDUSTRIE.test(t));
