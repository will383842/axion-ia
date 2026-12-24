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

/** Message écrit ici, donc sans détail de connexion : seul affichable tel quel. */
class ErreurMesure extends Error {}

// Prisma et le cache des extraits journalisent leurs erreurs (hôte de la base compris) : on coupe la
// console et l'on n'écrit que nos propres lignes.
const ecrire = console.log.bind(console);
const signaler = console.error.bind(console);
console.log = console.info = console.warn = console.error = () => undefined;

function lireN(argv: ReadonlyArray<string>): number {
  const brut = argv.find((a) => a.startsWith("--n="))?.slice("--n=".length) ?? "100";
  const n = Number(brut);
  if (!Number.isInteger(n) || n < 1)
    throw new ErreurMesure(`--n attend un entier positif, reçu « ${brut} ».`);
  return n;
}

async function main(): Promise<void> {
  const n = lireN(process.argv.slice(2));
  if (process.env["DATABASE_URL"]?.includes("stub.invalid") !== false) {
    throw new ErreurMesure("DATABASE_URL absente ou factice : rien à mesurer.");
  }
  await hydraterExtraits();
  if (!cacheExtraitsCharge()) throw new ErreurMesure("Lecture des extraits impossible.");

  const articles = await prisma.articleTranslation.findMany({
    where: { locale: "fr", article: { status: "published" } },
    orderBy: { article: { createdAt: "desc" } },
    take: n,
    select: { articleId: true, body: true },
  });

  let retenus = 0;
  let absents = 0;
  let nonVerifiables = 0;
  for (const article of articles) {
    const controle = controlerChiffresDansExtrait(article.body, extraitDe);
    absents += controle.absents.length;
    nonVerifiables += controle.nonVerifiables.length;
    const premier = controle.absents[0];
    if (!premier) continue;
    retenus += 1;
    const autres = controle.absents.length - 1;
    ecrire(
      `${article.articleId}  ${premier.nombre}${autres > 0 ? ` (+${autres})` : ""}  « ${premier.phrase.slice(0, 200)} »`,
    );
  }

  const part = articles.length > 0 ? ((100 * retenus) / articles.length).toFixed(1) : "0.0";
  ecrire(`\nArticles lus : ${articles.length}`);
  ecrire(`Seraient retenus : ${retenus} (${part} %)`);
  ecrire(`Chiffres absents (retiennent) : ${absents}`);
  ecrire(`Chiffres non vérifiables (ne retiennent pas) : ${nonVerifiables}`);
}

main()
  .catch((err) => {
    signaler(
      err instanceof ErreurMesure
        ? err.message
        : "Mesure interrompue : erreur d'accès à la base (détail masqué).",
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
