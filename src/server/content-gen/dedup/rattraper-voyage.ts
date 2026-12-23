/**
 * Rattrape `articles.embedding_voyage` des articles publiés (B06 : comparaison sémantique de la porte).
 * Dans le conteneur worker :
 *
 *   docker exec <worker> node_modules/.bin/tsx src/server/content-gen/dedup/rattraper-voyage.ts \
 *     [--max=2000] [--ecrire]
 *
 * ESSAI À BLANC par défaut : affiche le nombre d'articles et le coût estimé, n'appelle pas Voyage.
 * `--ecrire` appelle Voyage (PAYANT, faible) et n'écrit que les colonnes NULL : idempotent.
 * Variable optionnelle `VOYAGE_PRIX_USD_PAR_MILLION` (estimation). Code de sortie : 0, 2 refus/interruption, 1 erreur.
 */

import {
  lireArgumentsRattrapage,
  formaterRapportRattrapage,
  rattraperVecteursVoyage,
} from "./rattrapage-voyage";

async function main(): Promise<number> {
  const args = lireArgumentsRattrapage(process.argv.slice(2));
  if (typeof args === "string") {
    console.error(args);
    return 1;
  }
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    console.error("base de données factice (stub.invalid) : rattrapage impossible");
    return 1;
  }
  const { prisma } = await import("@/lib/prisma");
  const { readKillSwitchFailSafe } = await import("@/server/content-gen/config-store");
  const { embedVoyageBatch } = await import("./voyage-embedder");
  const prix = Number(process.env.VOYAGE_PRIX_USD_PAR_MILLION);
  const rapport = await rattraperVecteursVoyage(
    {
      cleDisponible: () => Boolean(process.env.VOYAGE_API_KEY?.trim()),
      coupureActive: async () => (await readKillSwitchFailSafe()).active,
      candidats: async (max) => {
        const rows = (await prisma.$queryRawUnsafe(
          `SELECT a.id::text AS id, t.title, t.meta_description, t.body_text, t.body
             FROM articles a
             JOIN article_translations t ON t.article_id = a.id AND t.locale = 'fr'
            WHERE a.status = 'published' AND a.embedding_voyage IS NULL
              AND btrim(COALESCE(t.title, '')) <> ''
            ORDER BY a.published_at DESC NULLS LAST
            LIMIT ${Math.trunc(max)}`,
        )) as Array<{
          id: string;
          title: string;
          meta_description: string | null;
          body_text: string | null;
          body: string | null;
        }>;
        return rows.map((r) => ({
          id: r.id,
          title: r.title,
          metaDescription: r.meta_description,
          bodyText: r.body_text,
          bodyHtml: r.body,
        }));
      },
      sansTraduction: async () => {
        const rows = (await prisma.$queryRawUnsafe(
          `SELECT a.id::text AS id FROM articles a
            WHERE a.status = 'published' AND a.embedding_voyage IS NULL
              AND NOT EXISTS (SELECT 1 FROM article_translations t
                               WHERE t.article_id = a.id AND t.locale = 'fr'
                                 AND btrim(COALESCE(t.title, '')) <> '')
            LIMIT 200`,
        )) as Array<{ id: string }>;
        return rows.map((r) => r.id);
      },
      embedLot: async (textes) => {
        const out = await embedVoyageBatch(textes);
        return out.ok
          ? { ok: true, embeddings: out.embeddings, tokensUsed: out.tokensUsed }
          : { ok: false, raison: out.reason, ...(out.status ? { status: out.status } : {}) };
      },
      ecrire: async (id, vecteur) =>
        (await prisma.$executeRaw`
          UPDATE articles SET embedding_voyage = ${`[${vecteur.join(",")}]`}::vector
          WHERE id = ${id}::uuid AND embedding_voyage IS NULL`) > 0,
    },
    {
      ecrire: args.ecrire,
      max: args.max,
      ...(Number.isFinite(prix) && prix > 0 ? { prixParMillion: prix } : {}),
    },
  );
  process.stdout.write(`${formaterRapportRattrapage(rapport)}\n`);
  return rapport.issue === "refuse" || rapport.issue === "interrompu" ? 2 : 0;
}

if (process.argv[1] && /rattraper-voyage\.ts$/.test(process.argv[1])) {
  main()
    .then((code) => process.exit(code))
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
