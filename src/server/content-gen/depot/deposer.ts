/**
 * Dépôt d'un article du plan 365 rédigé hors de l'application (entrée standard).
 *
 *   docker exec -i <worker> node_modules/.bin/tsx src/server/content-gen/depot/deposer.ts \
 *     --id E01 [--ecrire] [--verifier] < article.md
 *   deposer.ts --id E01 --verifier            (job DÉJÀ déposé : sans fichier)
 *
 * Essai à blanc par défaut. `--verifier` lance la vérification des faits de la plateforme (appel
 * PAYANT, plafonds de la plateforme). Voir `README.md`. Code de sortie : 0 essai, dépôt ou
 * vérification réussis, 2 refus (rien d'écrit, rien d'appelé), 3 vérification avec réserve,
 * 1 erreur d'usage ou panne.
 */

import { PLAN_COMPLET } from "../plan-365/plan-complet";
import { deposerArticle, formaterRapport } from "./depot";
import { formaterRapportVerification, verifierJobDepose } from "./verification";

export function lireArguments(
  argv: ReadonlyArray<string>,
): { id: string; ecrire: boolean; verifier: boolean } | string {
  let id = "";
  let ecrire = false;
  let verifier = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--ecrire") ecrire = true;
    else if (a === "--verifier") verifier = true;
    else if (a === "--id") id = argv[++i] ?? "";
    else if (a.startsWith("--id=")) id = a.slice(5);
    else return `argument inconnu : ${a}`;
  }
  if (!id) {
    return "usage : deposer.ts --id <identifiant du plan, ex. E01> [--ecrire] [--verifier] < article.md";
  }
  return { id, ecrire, verifier };
}

async function lireEntree(): Promise<string> {
  if (process.stdin.isTTY) return "";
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
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    console.error("base de données factice (stub.invalid) : dépôt impossible");
    return 1;
  }
  const markdown = await lireEntree();
  const avecFichier = markdown.trim() !== "";
  if (!avecFichier && !args.verifier) {
    console.error("le fichier markdown se passe sur l'entrée standard (< article.md)");
    return 1;
  }
  if (!avecFichier && args.ecrire) {
    console.error("--ecrire demande le fichier markdown (< article.md)");
    return 1;
  }
  const { creerPortsDepot, creerPortsVerification } = await import("./depot-io");
  let code = 0;
  let deposeEtEcrit = false;
  if (avecFichier) {
    const rapport = await deposerArticle(creerPortsDepot(), PLAN_COMPLET, {
      id: args.id,
      markdown,
      ecrire: args.ecrire,
    });
    process.stdout.write(`${formaterRapport(rapport)}\n`);
    if (rapport.issue === "refuse") return 2;
    deposeEtEcrit = rapport.issue === "ecrit";
    if (args.verifier && !deposeEtEcrit) {
      process.stdout.write(
        "· --verifier ignoré en essai à blanc : la vérification est un appel payant sur un job écrit (ajouter --ecrire, ou la relancer ensuite avec --id seul)\n",
      );
    }
  }
  if (args.verifier && (deposeEtEcrit || !avecFichier)) {
    const v = await verifierJobDepose(creerPortsVerification(), PLAN_COMPLET, { id: args.id });
    process.stdout.write(`${formaterRapportVerification(v)}\n`);
    code = v.issue === "verifie" ? 0 : v.issue === "refuse" ? (avecFichier ? 3 : 2) : 3;
  }
  return code;
}

if (process.argv[1] && /deposer\.ts$/.test(process.argv[1])) {
  main()
    .then((code) => process.exit(code))
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
