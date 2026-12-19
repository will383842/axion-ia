// Commande de maintenance : secours de la 2FA d'un compte d'administration.
// Lancée par `tsx` dans l'image worker (qui copie `src`, pas `scripts`). Voir --help.
// Aucun import de `server-only` ; n'exige pas PII_ENCRYPTION_KEY.

import { createInterface } from "node:readline/promises";
import { PrismaClient } from "../../../../prisma/generated/client";
import {
  AIDE,
  CODES_SORTIE,
  aBlanc,
  appliquer,
  etat,
  lireArguments,
  type ClientBase,
  type Resultat,
} from "./secours-2fa-logique";

async function demanderEmail(): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question("Retapez l'adresse e-mail du compte pour confirmer : ");
  } finally {
    rl.close();
  }
}

async function main(): Promise<number> {
  const args = lireArguments(process.argv.slice(2));
  if ("erreur" in args) {
    console.error(`${args.erreur}\n\n${AIDE}`);
    return CODES_SORTIE.usage;
  }
  if (args.aide) {
    process.stdout.write(`${AIDE}\n`);
    return CODES_SORTIE.ok;
  }

  const prisma = new PrismaClient({ log: ["error"] });
  const db = prisma as unknown as ClientBase;
  try {
    let r: Resultat;
    if (args.etat) r = await etat(db);
    else if (args.appliquer) {
      const retape = await demanderEmail();
      r = await appliquer(db, args.compte as string, retape);
    } else r = await aBlanc(db, args.compte as string);
    for (const l of r.lignes) {
      if (r.code === 0) process.stdout.write(`${l}\n`);
      else console.error(l);
    }
    return r.code;
  } catch (err) {
    console.error(`Échec : ${err instanceof Error ? err.message : String(err)}`);
    return CODES_SORTIE.echecBase;
  } finally {
    await prisma.$disconnect();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = CODES_SORTIE.echecBase;
  },
);
