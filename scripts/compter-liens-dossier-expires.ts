// Lecture seule : combien de liens de dossier d'apporteur seraient EXPIRÉS à la mise en ligne
// (30 jours après le dernier lien envoyé, contrat non signé). Aucune écriture ; seuls le nombre
// et les âges (en jours) sont affichés — aucune donnée personnelle.
//
//   pnpm tsx scripts/compter-liens-dossier-expires.ts

import { existsSync, readFileSync } from "node:fs";
import { PrismaClient } from "../prisma/generated/client";
import {
  LIEN_DOSSIER_VALIDITE_JOURS,
  lienConcerne,
  lienExpire,
  origineDuLien,
} from "../src/features/apporteurs-reseau/expiration-lien";

if (!process.env["DATABASE_URL"] && existsSync(".env.local")) {
  for (const l of readFileSync(".env.local", "utf8").split("\n")) {
    const m = /^DATABASE_URL=(.*)$/.exec(l);
    if (m?.[1]) process.env["DATABASE_URL"] = m[1].replace(/^["']|["']$/g, "");
  }
}

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const maintenant = new Date();
  const fiches = await prisma.apporteurReseau.findMany({
    where: { statut: "dossier_en_cours", signeParApporteurAt: null },
    select: { id: true, statut: true, signeParApporteurAt: true, submissionId: true, creeAt: true },
  });
  const ages: number[] = [];
  for (const f of fiches) {
    if (!lienConcerne(f)) continue;
    const select = { status: true, sentAt: true, createdAt: true, jobId: true } as const;
    const lien = await prisma.emailLog.findMany({
      where: {
        template: "apporteur-dossier-lien",
        entityType: "ApporteurReseau",
        entityId: f.id,
        status: { not: "failed" },
      },
      select,
    });
    const retenu = f.submissionId
      ? await prisma.emailLog.findMany({
          where: {
            template: "apporteur-issue-retenu",
            entityType: "Submission",
            entityId: f.submissionId,
            status: { not: "failed" },
          },
          select,
        })
      : [];
    const origine = origineDuLien([...lien, ...retenu]);
    if (lienExpire(origine, f.creeAt, maintenant)) {
      ages.push(Math.floor((maintenant.getTime() - (origine ?? f.creeAt).getTime()) / 86_400_000));
    }
  }
  ages.sort((a, b) => a - b);
  console.log(`Dossiers concernés (en cours, non signés) : ${fiches.length}`);
  console.log(`Liens qui seraient expirés (> ${LIEN_DOSSIER_VALIDITE_JOURS} j) : ${ages.length}`);
  console.log(`Âges en jours : ${ages.join(", ") || "aucun"}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.name : "erreur");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
