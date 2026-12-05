/**
 * Dépôt d'un article du plan 365 rédigé hors de l'application (entrée standard).
 *
 *   docker exec -i <worker> node_modules/.bin/tsx src/server/content-gen/depot/deposer.ts \
 *     --id E01 [--ecrire] < article.md
 *
 * Essai à blanc par défaut. Voir `README.md` pour le format. Code de sortie : 0 essai ou dépôt
 * réussi, 2 refus, 1 erreur d'usage ou panne.
 */

import { PLAN_365 } from "../plan-365/donnees";
import { deposerArticle, formaterRapport } from "./depot";

export function lireArguments(
  argv: ReadonlyArray<string>,
): { id: string; ecrire: boolean } | string {
  let id = "";
  let ecrire = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--ecrire") ecrire = true;
    else if (a === "--id") id = argv[++i] ?? "";
    else if (a.startsWith("--id=")) id = a.slice(5);
    else return `argument inconnu : ${a}`;
  }
  if (!id) return "usage : deposer.ts --id <identifiant du plan, ex. E01> [--ecrire] < article.md";
  return { id, ecrire };
}

async function lireEntree(): Promise<string> {
  const morceaux: Buffer[] = [];
  for await (const m of process.stdin) morceaux.push(m as Buffer);
  return Buffer.concat(morceaux).toString("utf8");
}

async function main(): Promise<number> {
  const args = lireArguments(process.argv.slice(2));
  if (typeof args === "string") {
    console.error(args);
    return 1;
  }
  if (process.stdin.isTTY) {
    console.error("le fichier markdown se passe sur l'entrée standard (< article.md)");
    return 1;
  }
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    console.error("base de données factice (stub.invalid) : dépôt impossible");
    return 1;
  }
  const { creerPortsDepot } = await import("./depot-io");
  const rapport = await deposerArticle(creerPortsDepot(), PLAN_365, {
    id: args.id,
    markdown: await lireEntree(),
    ecrire: args.ecrire,
  });
  process.stdout.write(`${formaterRapport(rapport)}\n`);
  return rapport.issue === "refuse" ? 2 : 0;
}

if (process.argv[1] && /deposer\.ts$/.test(process.argv[1])) {
  main()
    .then((code) => process.exit(code))
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
