/**
 * AUD-L5b-3 : combien d'articles le contrôle « chiffre absent de l'extrait » retiendrait-il ?
 *
 * LECTURE SEULE : deux lectures en base (articles publiés en français, extraits des sources), aucune
 * écriture, aucun appel IA, aucune page web relue. Ne dépend d'aucun réglage et ne retient rien.
 *
 * Usage : npx tsx scripts/contenu/mesure-chiffre-dans-extrait.ts [--n=100]
 */
import { prisma } from "../../src/lib/prisma";
import { controlerChiffresDansExtrait } from "../../src/server/content-gen/fact-check/chiffres-dans-extrait";
import {
  cacheExtraitsCharge,
  extraitDe,
  hydraterExtraits,
} from "../../src/server/content-gen/links/extraits-sources";

function lireN(argv: ReadonlyArray<string>): number {
  const brut = argv.find((a) => a.startsWith("--n="))?.slice("--n=".length) ?? "100";
  const n = Number(brut);
  if (!Number.isInteger(n) || n < 1)
    throw new Error(`--n attend un entier positif, reçu « ${brut} ».`);
  return n;
}

async function main(): Promise<void> {
  const n = lireN(process.argv.slice(2));
  if (process.env["DATABASE_URL"]?.includes("stub.invalid") !== false) {
    throw new Error("DATABASE_URL absente ou factice : rien à mesurer.");
  }
  await hydraterExtraits();
  if (!cacheExtraitsCharge()) throw new Error("Lecture des extraits impossible.");

  const articles = await prisma.articleTranslation.findMany({
    where: { locale: "fr", article: { status: "published" } },
    orderBy: { article: { createdAt: "desc" } },
    take: n,
    select: { articleId: true, body: true },
  });

  let retenus = 0;
  let nonVerifiables = 0;
  for (const article of articles) {
    const controle = controlerChiffresDansExtrait(article.body, extraitDe);
    nonVerifiables += controle.nonVerifiables.length;
    const premier = controle.absents[0];
    if (!premier) continue;
    retenus += 1;
    const autres = controle.absents.length - 1;
    console.log(
      `${article.articleId}  ${premier.nombre}${autres > 0 ? ` (+${autres})` : ""}  « ${premier.phrase.slice(0, 200)} »`,
    );
  }

  const part = articles.length > 0 ? ((100 * retenus) / articles.length).toFixed(1) : "0.0";
  console.log(`\nArticles lus : ${articles.length}`);
  console.log(`Seraient retenus : ${retenus} (${part} %)`);
  console.log(`Chiffres non vérifiables (ne retiennent pas) : ${nonVerifiables}`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
