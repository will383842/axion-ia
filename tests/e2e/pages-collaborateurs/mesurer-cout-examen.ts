// RED-4z : lit le COÛT RÉEL des examens de pages (team_page_examens.cout_usd) du bac à sable et le compare au
// § 8.2 de RED-4-CONCEPTION.md. Jamais en CI, jamais contre la production (même garde que le reste de l'outillage).
//
// Mode d'emploi, dans le bac à sable (interrupteur `equipe.examen_pages` allumé, worker de textes seul lancé,
// faux modèles sur 127.0.0.1) : passer 3 pages fictives « à valider » (ou « Relancer l'examen » dans la console),
// attendre la fin des 3 examens, puis :
//   PAGES_COLLABORATEURS_BAC_A_SABLE=1 DATABASE_URL=postgresql://…@127.0.0.1/… \
//     pnpm exec tsx tests/e2e/pages-collaborateurs/mesurer-cout-examen.ts
// Sortie : un tableau Markdown à coller dans le rapport de ZR (une ligne par examen, puis la moyenne).
import "./outils";

import { prisma } from "@/lib/prisma";

/** § 8.2 : prête du premier coup, une reprise, deux reprises (examen seul, sans la mise en forme initiale). */
const ESTIMATION_USD: Readonly<Record<number, number>> = { 0: 0.2, 1: 0.45, 2: 0.7 };

void (async () => {
  const examens = await prisma.teamPageExamen.findMany({
    where: { etat: "termine" },
    orderBy: { creeLe: "desc" },
    take: 3,
    select: { id: true, verdict: true, tours: true, reprises: true, coutUsd: true },
  });
  if (examens.length === 0) {
    process.stdout.write("Aucun examen terminé dans ce bac à sable : rien à mesurer.\n");
  } else {
    process.stdout.write(
      "| Examen | Verdict | Tours | Reprises | Coût mesuré | Estimation § 8.2 | Écart |\n",
    );
    process.stdout.write("|---|---|---|---|---|---|---|\n");
    let somme = 0;
    for (const x of examens) {
      const mesure = Number(x.coutUsd);
      const estime = ESTIMATION_USD[Math.min(x.reprises, 2)] ?? 0.7;
      somme += mesure;
      const ecart = ((mesure - estime) / estime) * 100;
      process.stdout.write(
        `| ${x.id.slice(0, 8)} | ${x.verdict ?? "—"} | ${x.tours} | ${x.reprises} | ${mesure.toFixed(4)} $ | ${estime.toFixed(2)} $ | ${ecart >= 0 ? "+" : ""}${ecart.toFixed(0)} % |\n`,
      );
    }
    process.stdout.write(
      `\nMoyenne : ${(somme / examens.length).toFixed(4)} $ sur ${examens.length} examen(s).\n`,
    );
  }
  await prisma.$disconnect();
})();
