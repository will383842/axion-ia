/**
 * Approuve un job DÉPOSÉ (plan 365), comme le bouton de la console. Dans le conteneur worker :
 *
 *   docker exec <worker> node_modules/.bin/tsx src/server/content-gen/depot/approuver.ts \
 *     --id E01 --par prenom@axion-ia.com [--ecrire]
 *
 * Essai à blanc par défaut. `--par` nomme le validateur (e-mail ou identifiant d'un compte admin,
 * admin ou éditeur, actif) : il devient `reviewedBy`. Aucune garde n'est contournée : le worker de
 * publication les rejoue toutes. Code de sortie : 0 essai ou approbation, 2 refus, 1 erreur.
 */

import { PLAN_365 } from "../plan-365/donnees";
import { approuverJobDepose, formaterRapportApprobation } from "./approbation";

export function lireArguments(
  argv: ReadonlyArray<string>,
): { id: string; par: string; ecrire: boolean } | string {
  let id = "";
  let par = "";
  let ecrire = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--ecrire") ecrire = true;
    else if (a === "--id") id = argv[++i] ?? "";
    else if (a.startsWith("--id=")) id = a.slice(5);
    else if (a === "--par") par = argv[++i] ?? "";
    else if (a.startsWith("--par=")) par = a.slice(6);
    else return `argument inconnu : ${a}`;
  }
  if (!id || !par.trim()) {
    return "usage : approuver.ts --id <identifiant du plan, ex. E01> --par <e-mail du validateur> [--ecrire]";
  }
  return { id, par, ecrire };
}

async function main(): Promise<number> {
  const args = lireArguments(process.argv.slice(2));
  if (typeof args === "string") {
    console.error(args);
    return 1;
  }
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    console.error("base de données factice (stub.invalid) : approbation impossible");
    return 1;
  }
  const { creerPortsApprobation } = await import("./approbation-io");
  const r = await approuverJobDepose(creerPortsApprobation(), PLAN_365, args);
  process.stdout.write(`${formaterRapportApprobation(r)}\n`);
  return r.issue === "refuse" ? 2 : 0;
}

if (process.argv[1] && /approuver\.ts$/.test(process.argv[1])) {
  main()
    .then((code) => process.exit(code))
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
