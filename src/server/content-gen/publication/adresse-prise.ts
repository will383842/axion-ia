/**
 * Une adresse est prise si un article l'occupe OU si elle est un ancien slug redirigé (301) : un
 * doublon fusionné le 2026-09-26 ne doit pas renaître sous son ancienne URL.
 * LA lecture du worker de publication et des écrans qui annoncent l'adresse numérotée.
 */
interface LecteurAdresses {
  articleTranslation: { findFirst(a: unknown): PromiseLike<unknown> };
  articleSlugHistory: { findFirst(a: unknown): PromiseLike<unknown> };
}

export async function adresseEstPrise(db: unknown, slug: string): Promise<boolean> {
  const lecteur = db as LecteurAdresses;
  const [courante, redirigee] = await Promise.all([
    lecteur.articleTranslation.findFirst({ where: { locale: "fr", slug }, select: { id: true } }),
    lecteur.articleSlugHistory.findFirst({
      where: { oldLocale: "fr", oldSlug: slug },
      select: { id: true },
    }),
  ]);
  return Boolean(courante ?? redirigee);
}

interface LecteurAdressesGroupees {
  articleTranslation: { findMany(a: unknown): PromiseLike<unknown> };
  articleSlugHistory: { findMany(a: unknown): PromiseLike<unknown> };
}

/** La même règle, en deux requêtes pour toute une liste. */
export async function adressesPrises(
  db: unknown,
  slugs: ReadonlyArray<string>,
): Promise<Set<string>> {
  if (slugs.length === 0) return new Set();
  const lecteur = db as LecteurAdressesGroupees;
  const [courantes, redirigees] = (await Promise.all([
    lecteur.articleTranslation.findMany({
      where: { locale: "fr", slug: { in: [...slugs] } },
      select: { slug: true },
    }),
    lecteur.articleSlugHistory.findMany({
      where: { oldLocale: "fr", oldSlug: { in: [...slugs] } },
      select: { oldSlug: true },
    }),
  ])) as [Array<{ slug: string }>, Array<{ oldSlug: string }>];
  return new Set([...courantes.map((c) => c.slug), ...redirigees.map((r) => r.oldSlug)]);
}
