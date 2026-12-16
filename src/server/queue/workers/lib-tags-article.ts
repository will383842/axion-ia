/**
 * Liens article ↔ étiquettes (tags) à la publication.
 *
 * 🔴 Avant : un `upsert` par étiquette. Deux publications simultanées qui créent la MÊME nouvelle
 * étiquette (le rattrapage en enfile des dizaines) perdent la course sur `slug` : l'une lève
 * « Unique constraint failed on the fields: (slug) » et toute la publication échoue — alors que le
 * commentaire d'origine la disait « fail-soft ». Dans une transaction Postgres, une instruction en
 * échec l'abandonne : on ne peut pas la rattraper par un `try/catch`. On crée donc par
 * `INSERT … ON CONFLICT DO NOTHING` (`createMany` + `skipDuplicates`), puis on relit par slug.
 */

export interface TagTx {
  articleTag: {
    createMany(args: {
      data: Array<{ slug: string; nameFr: string; nameEn: string }>;
      skipDuplicates: true;
    }): Promise<unknown>;
    findMany(args: {
      where: { slug: { in: string[] } };
      select: { id: true };
    }): Promise<Array<{ id: string }>>;
  };
  articleTagOnArticle: {
    createMany(args: {
      data: Array<{ articleId: string; tagId: string }>;
      skipDuplicates: true;
    }): Promise<unknown>;
  };
}

export async function lierTagsArticle(
  tx: TagTx,
  articleId: string,
  noms: readonly string[],
  slugify: (nom: string) => string,
): Promise<void> {
  const parSlug = new Map<string, string>();
  for (const nom of noms) {
    const slug = slugify(nom);
    if (slug && !parSlug.has(slug)) parSlug.set(slug, nom);
  }
  if (parSlug.size === 0) return;
  const slugs = [...parSlug.keys()];
  await tx.articleTag.createMany({
    data: slugs.map((slug) => ({ slug, nameFr: parSlug.get(slug)!, nameEn: parSlug.get(slug)! })),
    skipDuplicates: true,
  });
  const tags = await tx.articleTag.findMany({
    where: { slug: { in: slugs } },
    select: { id: true },
  });
  if (tags.length === 0) return;
  await tx.articleTagOnArticle.createMany({
    data: tags.map((t) => ({ articleId, tagId: t.id })),
    skipDuplicates: true,
  });
}
