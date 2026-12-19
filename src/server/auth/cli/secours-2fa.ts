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
  type Resultat,
} from "./secours-2fa-logique";

const MSG_SANS_TERMINAL = "Terminal interactif requis (docker exec -it) : rien n'a été modifié";

/** Renvoie l'adresse retapée, ou null si l'entrée se ferme avant la réponse. */
async function demanderEmail(): Promise<string | null> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const fermeture = new Promise<null>((resolve) => rl.once("close", () => resolve(null)));
    return await Promise.race([
      rl.question("Retapez l'adresse e-mail du compte pour confirmer : "),
      fermeture,
    ]);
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

  if (args.appliquer && !process.stdin.isTTY) {
    console.error(MSG_SANS_TERMINAL);
    return CODES_SORTIE.usage;
  }

  const prisma = new PrismaClient({ log: ["error"] });
  const db: Pick<PrismaClient, "adminUser" | "activityLog" | "$transaction"> = prisma;
  try {
    let r: Resultat;
    if (args.etat) r = await etat(db);
    else if (args.appliquer) {
      const compte = args.compte as string;
      const avant = await aBlanc(db, compte);
      const sortie = avant.code === 0 ? process.stdout : process.stderr;
      for (const l of avant.lignes) sortie.write(`${l}\n`);
      if (avant.code !== 0) return avant.code;
      const retape = await demanderEmail();
      if (retape === null) {
        console.error("Entrée fermée avant la réponse : rien n'a été modifié.");
        return CODES_SORTIE.confirmationDifferente;
      }
      r = await appliquer(db, compte, retape);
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

// Code non nul tant que la commande n'est pas allée au bout : il ne passe à 0 qu'en cas de succès réel.
process.exitCode = CODES_SORTIE.echecBase;
main().then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = CODES_SORTIE.echecBase;
  },
);
