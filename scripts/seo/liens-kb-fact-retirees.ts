// P-technique-4 — liste les liens internes restants vers des fiches `kb-fact` retirées.
// Lecture seule : fichiers suivis par git ; avec `--base`, corps publiés en base aussi.
//
//   pnpm tsx scripts/seo/liens-kb-fact-retirees.ts
//   DATABASE_URL=… pnpm tsx scripts/seo/liens-kb-fact-retirees.ts --base

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import {
  listerLiensKbFactRetirees,
  type TexteAExaminer,
} from "../../src/lib/knowledge/kb-fact-retirees";
import { KB_AUDITS } from "../../src/server/content-gen/kb/audits";
import { KB_IMPLEMENTATIONS } from "../../src/server/content-gen/kb/implementations";
import { KB_INTERVENTIONS_FORMATIONS } from "../../src/server/content-gen/kb/interventions-formations";
import { KB_SITES_WEB_AUGMENTES } from "../../src/server/content-gen/kb/sites-web-augmentes";
import { KB_UN_A_UN } from "../../src/server/content-gen/kb/un-a-un";
import { KB_VILLES_ALL } from "../../src/server/content-gen/kb/villes-facts";

function textesDuDepot(): TexteAExaminer[] {
  return execFileSync("git", ["ls-files", "-z", "src", "messages", "public", "content"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\0")
    .filter((f) => /\.(tsx?|jsx?|json|md|mdx|txt|html|xml)$/.test(f))
    .filter((f) => !/__tests__|\.(test|spec)\./.test(f))
    .map((f) => ({ origine: f, texte: readFileSync(f, "utf8") }));
}

async function textesDeLaBase(): Promise<TexteAExaminer[]> {
  const { PrismaClient } = await import("../../prisma/generated/client");
  const prisma = new PrismaClient();
  try {
    const requete = {
      where: { body: { contains: "/kb-fact-" } },
      select: { locale: true, slug: true, body: true },
    } as const;
    const [kb, articles, aide] = [
      await prisma.knowledgeTranslation.findMany({
        ...requete,
        where: { ...requete.where, entry: { status: "published", deletedAt: null } },
      }),
      await prisma.articleTranslation.findMany(requete),
      await prisma.helpArticleTranslation.findMany(requete),
    ];
    return Object.entries({ kb, article: articles, aide }).flatMap(([type, lignes]) =>
      lignes.map((l) => ({ origine: `base:${type}/${l.locale}/${l.slug}`, texte: l.body })),
    );
  } finally {
    await prisma.$disconnect();
  }
}

async function main(): Promise<void> {
  const conserves = new Set(
    [
      ...KB_AUDITS,
      ...KB_INTERVENTIONS_FORMATIONS,
      ...KB_UN_A_UN,
      ...KB_IMPLEMENTATIONS,
      ...KB_SITES_WEB_AUGMENTES,
      ...KB_VILLES_ALL,
    ].map((f) => f.id),
  );
  const textes = textesDuDepot();
  if (process.argv.includes("--base")) textes.push(...(await textesDeLaBase()));
  const liens = listerLiensKbFactRetirees(textes, conserves);
  for (const l of liens) console.log(`${l.origine}:${l.ligne} → ${l.slug}`);
  console.log(`${liens.length} lien(s) vers des fiches retirées (${textes.length} textes lus).`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
