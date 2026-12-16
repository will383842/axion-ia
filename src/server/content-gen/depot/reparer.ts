/**
 * Répare un job DÉJÀ déposé que la porte qualité retient à tort (B07 « aucun apport original
 * marqué », B05 « intention absente du registre »), sans refaire le dépôt. Dans le conteneur worker :
 *
 *   docker exec -i <worker> node_modules/.bin/tsx src/server/content-gen/depot/reparer.ts \
 *     --id E01 [--ecrire] < article.md
 *   reparer.ts --id E01 [--ecrire]            (sans fichier : seule l'intention B05 est déclarée)
 *
 * `article.md` est le markdown d'ORIGINE du dépôt. Essai à blanc par défaut, idempotente, aucun
 * appel payant, ni publication, ni changement de statut. Code de sortie : 0 essai ou réparation,
 * 2 refus, 1 erreur d'usage ou panne.
 */

import { PLAN_COMPLET } from "../plan-365/plan-complet";
import { formaterRapportReparation, reparerJobDepose } from "./reparation";

export function lireArgumentsReparation(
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
  if (!id)
    return "usage : reparer.ts --id <identifiant du plan, ex. E01> [--ecrire] [< article.md]";
  return { id, ecrire };
}

async function lireEntree(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const morceaux: Buffer[] = [];
  for await (const m of process.stdin) morceaux.push(m as Buffer);
  return Buffer.concat(morceaux).toString("utf8");
}

async function main(): Promise<number> {
  const args = lireArgumentsReparation(process.argv.slice(2));
  if (typeof args === "string") {
    console.error(args);
    return 1;
  }
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    console.error("base de données factice (stub.invalid) : réparation impossible");
    return 1;
  }
  const markdown = await lireEntree();
  const { creerPortsReparation } = await import("./depot-io");
  const rapport = await reparerJobDepose(creerPortsReparation(), PLAN_COMPLET, {
    id: args.id,
    markdown,
    ecrire: args.ecrire,
  });
  process.stdout.write(`${formaterRapportReparation(rapport)}\n`);
  return rapport.issue === "refuse" ? 2 : 0;
}

if (process.argv[1] && /reparer\.ts$/.test(process.argv[1])) {
  main()
    .then((code) => process.exit(code))
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
