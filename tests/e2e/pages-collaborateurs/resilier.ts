// S-W13 : prise d'effet d'une résiliation sur un apporteur FICTIF du bac à sable (même fonction que le passage
// quotidien). L'e-mail de résiliation reste dans la file Redis locale : aucun worker d'e-mails, rien n'est envoyé.
// Lancer : PAGES_COLLABORATEURS_BAC_A_SABLE=1 … pnpm exec tsx tests/e2e/pages-collaborateurs/resilier.ts <apporteurId>
import "./outils";

import { executerResiliation } from "@/features/apporteurs-reseau/resiliation";
import { prisma } from "@/lib/prisma";

void (async () => {
  const id = process.argv[2] ?? "";
  const r = await executerResiliation(id, new Date());
  process.stdout.write(`${r.ok ? "OK" : "ECHEC"} : ${r.message}\n`);
  await prisma.$disconnect();
  process.exit(0);
})();
