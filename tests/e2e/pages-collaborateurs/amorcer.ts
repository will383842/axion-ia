// Amorce deux apporteurs fictifs signés dans la base LOCALE du bac à sable et imprime leurs liens.
// Lancer : PAGES_COLLABORATEURS_BAC_A_SABLE=1 DATABASE_URL=postgresql://…@127.0.0.1/… pnpm exec tsx tests/e2e/pages-collaborateurs/amorcer.ts
import "./outils";

import { urlDossier } from "@/features/apporteurs-reseau/jeton";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { ADRESSE_FICTIVE } from "./outils";

async function un(prenom: string, nom: string): Promise<void> {
  const email = ADRESSE_FICTIVE(prenom);
  const emailHash = hashEmailForLookup(email)!;
  const existant = await prisma.apporteurReseau.findUnique({ where: { emailHash } });
  const a =
    existant ??
    (await prisma.apporteurReseau.create({
      data: {
        statut: "signe",
        prenom,
        nom,
        email: encryptPii(email) as string,
        emailHash,
        signeParApporteurAt: new Date(Date.now() - 20 * 86400e3),
        signeParSocieteAt: new Date(Date.now() - 19 * 86400e3),
      },
    }));
  process.stdout.write(`${prenom} ${a.id} ${urlDossier(a.id, a.versionLien)}\n`);
}

void (async () => {
  // Prénoms en argument (« Marie Luc »…) ; sans argument : Camille et Paul.
  const prenoms = process.argv.slice(2);
  for (const p of prenoms.length > 0 ? prenoms : ["Camille", "Paul"]) await un(p, "Essai");
  await prisma.$disconnect();
})();
