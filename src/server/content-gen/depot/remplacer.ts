/**
 * Remplace le texte d'un job DÉJÀ déposé (dépôt manuel, en attente de relecture) par une version
 * corrigée, sans créer de second job. Dans le conteneur worker :
 *
 *   docker exec -i <worker> node_modules/.bin/tsx src/server/content-gen/depot/remplacer.ts \
 *     --id E02 [--ecrire] < article.md
 *
 * Essai à blanc par défaut, idempotente, aucun appel payant, ni publication, ni changement de
 * statut. La vérification des faits est invalidée : la relancer par `deposer.ts --id E02 --verifier`.
 * Code de sortie : 0 essai, remplacement ou déjà à jour, 2 refus (rien d'écrit), 1 erreur ou panne.
 */

import { PLAN_COMPLET } from "../plan-365/plan-complet";
import { formaterRapportRemplacement, remplacerTexteDepose } from "./remplacement";

export function lireArgumentsRemplacement(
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
    return "usage : remplacer.ts --id <identifiant du plan, ex. E02> [--ecrire] < article.md";
  return { id, ecrire };
}

async function lireEntree(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const morceaux: Buffer[] = [];
  for await (const m of process.stdin) morceaux.push(m as Buffer);
  return Buffer.concat(morceaux).toString("utf8");
}

async function main(): Promise<number> {
  const args = lireArgumentsRemplacement(process.argv.slice(2));
  if (typeof args === "string") {
    console.error(args);
    return 1;
  }
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    console.error("base de données factice (stub.invalid) : remplacement impossible");
    return 1;
  }
  const markdown = await lireEntree();
  const { creerPortsRemplacement } = await import("./depot-io");
  const rapport = await remplacerTexteDepose(creerPortsRemplacement(), PLAN_COMPLET, {
    id: args.id,
    markdown,
    ecrire: args.ecrire,
  });
  process.stdout.write(`${formaterRapportRemplacement(rapport)}\n`);
  return rapport.issue === "refuse" ? 2 : 0;
}

if (process.argv[1] && /remplacer\.ts$/.test(process.argv[1])) {
  main()
    .then((code) => process.exit(code))
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
