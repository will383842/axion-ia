/**
 * Deux remplacements exacts dans QUATRE actualités déjà publiées (décision du dirigeant, 26/12/2026) :
 *   « Diagnostic IA gratuit »                        → « un premier échange gratuit »
 *   la même formule, « Diagnostic IA » en lien vers /audit (champ `body`) → idem, sans le lien
 *   « Pour une direction d'ETI ou de grand groupe »  → « Pour une direction de TPE ou de PME »
 *
 *   tsx scripts/corriger-quatre-actualites.ts            essai à blanc (défaut, comme --dry-run)
 *   tsx scripts/corriger-quatre-actualites.ts --ecrire   écrit, puis rafraîchit le cache
 *
 * Slugs en dur, locale fr, champs affichés seulement (`ArticleTranslation` et son `Article`).
 * Jamais écrits : date de publication, statut, slug. Aucune suppression. Rejouable sans effet.
 * `updatedAt` avance (`@updatedAt` de Prisma) : la page affiche « Mis à jour le », et c'est exact.
 *
 * Tout ou rien : slug introuvable, colonne trop courte ou fiche modifiée entre-temps = rien n'est écrit.
 */
import { Prisma, PrismaClient } from "../prisma/generated/client";
import {
  SLUGS_AUTORISES,
  formulesVoisines,
  remplacerDansFaq,
  remplacerDansTexte,
  type Occurrence,
} from "./corriger-quatre-actualites-regles";

// Champ → longueur maximale de la colonne (null = texte libre).
const CHAMPS_TRADUCTION = {
  title: 255,
  excerpt: null,
  body: null,
  bodyText: null,
  metaTitle: 70,
  metaDescription: 160,
} as const;
const CHAMPS_ARTICLE = {
  keyTakeaway: null,
  expertQuoteTitle: null,
  expertQuoteText: null,
  featuredImageAltFr: 255,
} as const;

const prisma = new PrismaClient();

function lireMode(args: string[]): { ecrire: boolean } {
  const inconnus = args.filter((a) => a !== "--dry-run" && a !== "--ecrire");
  if (inconnus.length > 0) throw new Error(`Option inconnue : ${inconnus.join(", ")}`);
  if (args.includes("--dry-run") && args.includes("--ecrire")) {
    throw new Error("Choisir --dry-run OU --ecrire.");
  }
  return { ecrire: args.includes("--ecrire") };
}

function imprimer(champ: string, occurrences: ReadonlyArray<Occurrence>): void {
  const uneLigne = (s: string) => s.replace(/\s+/g, " ");
  for (const o of occurrences) {
    console.log(`  ${champ}`);
    console.log(`    avant : ${uneLigne(o.avant)}`);
    console.log(`    après : ${uneLigne(o.apres)}`);
  }
}

/** Corrige les champs demandés d'une ligne ; ne rend que ceux qui changent. */
function corrigerChamps<C extends string>(
  ligne: Record<NoInfer<C>, string | null>,
  champs: Record<C, number | null>,
  erreurs: string[],
): { data: Partial<Record<C, string>>; total: number } {
  const data: Partial<Record<C, string>> = {};
  let total = 0;
  for (const champ of Object.keys(champs) as C[]) {
    const valeur = ligne[champ];
    if (!valeur) continue;
    const { texte, occurrences } = remplacerDansTexte(valeur, {
      corpsHtml: champ === "body",
    });
    for (const v of formulesVoisines(texte)) {
      console.log(`  à relire (${champ}, laissé tel quel) : ${v.replace(/\s+/g, " ")}`);
    }
    if (occurrences.length === 0) continue;
    imprimer(champ, occurrences);
    const max = champs[champ];
    if (max !== null && [...texte].length > max) {
      erreurs.push(`${champ} : ${[...texte].length} caractères, maximum ${max}`);
    }
    data[champ] = texte;
    total += occurrences.length;
  }
  return { data, total };
}

/** `revalidatePath` n'existe pas hors de Next : on passe par la route interne (origine puis Cloudflare). */
async function rafraichirCache(): Promise<void> {
  const secret = process.env.REVALIDATE_SECRET;
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!secret || !site) throw new Error("REVALIDATE_SECRET ou NEXT_PUBLIC_SITE_URL absent.");
  const paths = [
    "/fr/actualites",
    "/fr/actualites/feed.xml",
    ...SLUGS_AUTORISES.flatMap((s) => [`/fr/actualites/${s}`, `/api/markdown/actualites/${s}`]),
  ];
  const res = await fetch(`${site}/api/internal/revalidate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Revalidate-Secret": secret },
    body: JSON.stringify({ paths }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`route de rafraîchissement : HTTP ${res.status}`);
  console.log(`Cache rafraîchi : ${paths.length} chemins.`);
}

async function main(): Promise<void> {
  const { ecrire } = lireMode(process.argv.slice(2));
  console.log(ecrire ? "── ÉCRITURE ──" : "── ESSAI À BLANC : rien n'est écrit ──");

  const lignes = await prisma.articleTranslation.findMany({
    where: {
      locale: "fr",
      slug: { in: [...SLUGS_AUTORISES] },
      article: { isNews: true, status: "published" },
    },
    select: {
      id: true,
      slug: true,
      updatedAt: true,
      title: true,
      excerpt: true,
      body: true,
      bodyText: true,
      metaTitle: true,
      metaDescription: true,
      article: {
        select: {
          id: true,
          updatedAt: true,
          keyTakeaway: true,
          expertQuoteTitle: true,
          expertQuoteText: true,
          featuredImageAltFr: true,
          faqJson: true,
        },
      },
    },
  });

  const erreurs: string[] = [];
  const bilan: string[] = [];
  const ecritures: Array<(tx: Prisma.TransactionClient) => Promise<void>> = [];

  for (const slug of SLUGS_AUTORISES) {
    console.log(`\n${slug}`);
    const t = lignes.find((l) => l.slug === slug);
    if (!t) {
      erreurs.push(`${slug} : actualité publiée introuvable`);
      bilan.push(`${slug} : introuvable`);
      continue;
    }
    const a = t.article;
    const erreursFiche: string[] = [];
    const trad = corrigerChamps(t, CHAMPS_TRADUCTION, erreursFiche);
    const art = corrigerChamps(a, CHAMPS_ARTICLE, erreursFiche);
    const faq = remplacerDansFaq(a.faqJson);
    imprimer("faqJson", faq.occurrences);
    for (const v of formulesVoisines(JSON.stringify(faq.valeur ?? null))) {
      console.log(`  à relire (faqJson, laissé tel quel) : ${v}`);
    }
    erreurs.push(...erreursFiche.map((e) => `${slug} : ${e}`));

    const total = trad.total + art.total + faq.occurrences.length;
    if (total === 0) console.log("  rien à remplacer");
    bilan.push(`${slug} : ${total} occurrence(s)`);

    // `updatedAt` dans le filtre : une fiche modifiée depuis la lecture n'est pas écrasée.
    if (trad.total > 0) {
      ecritures.push(async (tx) => {
        const { count } = await tx.articleTranslation.updateMany({
          where: { id: t.id, updatedAt: t.updatedAt },
          data: trad.data,
        });
        if (count !== 1) throw new Error(`${slug} : texte modifié entre-temps, relancer.`);
      });
    }
    if (art.total + faq.occurrences.length > 0) {
      ecritures.push(async (tx) => {
        const { count } = await tx.article.updateMany({
          where: { id: a.id, updatedAt: a.updatedAt },
          data: {
            ...art.data,
            ...(faq.occurrences.length > 0 ? { faqJson: faq.valeur as Prisma.InputJsonValue } : {}),
          },
        });
        if (count !== 1) throw new Error(`${slug} : fiche modifiée entre-temps, relancer.`);
      });
    }
  }

  console.log(`\n── Bilan ──\n${bilan.join("\n")}`);
  if (erreurs.length > 0) throw new Error(`Rien n'est écrit :\n- ${erreurs.join("\n- ")}`);
  if (!ecrire) {
    console.log("Essai à blanc : rien n'a été écrit. Relancer avec --ecrire pour appliquer.");
    return;
  }

  await prisma.$transaction(async (tx) => {
    for (const ecriture of ecritures) await ecriture(tx);
  });
  console.log(`Écrit en base : ${ecritures.length} ligne(s).`);
  // Toujours tenté, même sans rien à écrire : une relance suffit si le rafraîchissement avait échoué.
  try {
    await rafraichirCache();
  } catch (e) {
    throw new Error(
      `Base à jour, mais cache NON rafraîchi (${e instanceof Error ? e.message : String(e)}). Relancer --ecrire.`,
    );
  }
}

main()
  .catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
