/**
 * Lecture d'un workflow qui partage des étapes par ancres YAML (`- &nom`, `run: &nom |`, `- *nom`).
 * Sans bibliothèque YAML (le dépôt n'en a pas en dépendance directe) : deux vues en texte.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

export const lireBrut = (fichier: string): string =>
  readFileSync(path.join(process.cwd(), ".github", "workflows", fichier), "utf8");

/** Ancres retirées, renvois `*nom` laissés tels quels : le texte des étapes d'origine, inchangé. */
export const sansAncres = (yaml: string): string =>
  yaml.replace(/^( *)- &\w+\n +/gm, "$1- ").replace(/: &\w+( \||\n| \/)/g, ":$1");

/** Texte d'un seul job, de son nom au job suivant. */
export function texteJob(yaml: string, nom: string): string {
  const jobs = yaml.slice(yaml.indexOf("\njobs:\n"));
  const i = jobs.indexOf(`\n  ${nom}:\n`);
  if (i < 0) throw new Error(`job ${nom} absent`);
  const suite = jobs.slice(i + 1);
  const fin = suite.slice(1).search(/\n {2}[a-z][a-z-]*:\n/);
  return fin < 0 ? suite : suite.slice(0, fin + 1);
}

/** Bloc défini par une ancre : de sa ligne à la première ligne moins (ou autant) indentée. */
function bloc(yaml: string, ancre: string): { valeur: string; etape: boolean } {
  const m = new RegExp(`^( *)(- |[\\w-]+: )&${ancre}(?: (.*))?$`, "m").exec(yaml);
  if (!m) throw new Error(`ancre &${ancre} absente`);
  const retrait = m[1]!.length;
  const lignes: string[] = [];
  for (const l of yaml.slice(m.index + m[0].length + 1).split("\n")) {
    if (l.trim() !== "" && l.length - l.trimStart().length <= retrait) break;
    lignes.push(l);
  }
  while (lignes.at(-1)?.trim() === "") lignes.pop();
  return { valeur: [m[3] ?? "", ...lignes].join("\n"), etape: m[2] === "- " };
}

/** Un job, renvois remplacés par le texte qu'ils désignent : ce que GitHub exécute vraiment. */
export function jobDeplie(yaml: string, nom: string): string {
  let t = texteJob(yaml, nom);
  for (let tour = 0; tour < 5 && /(- |: )\*\w+$/m.test(t); tour++) {
    t = t.replace(/(- |: )\*(\w+)$/gm, (_tout, avant: string, ancre: string) => {
      const b = bloc(yaml, ancre);
      return b.etape ? `- ${b.valeur.replace(/^\s+/, "")}` : `${avant}${b.valeur}`;
    });
  }
  return sansAncres(t);
}

/** Script `run:` de l'étape `id` d'un job déplié. */
export function scriptEtape(job: string, id: string): string {
  const i = job.indexOf(`id: ${id}\n`);
  if (i < 0) throw new Error(`étape ${id} absente`);
  const apres = job.slice(i);
  const r = apres.indexOf("run: ");
  const texte = apres.slice(r + 5);
  if (!texte.startsWith("|\n")) return texte.slice(0, texte.indexOf("\n"));
  const lignes: string[] = [];
  for (const l of texte.slice(2).split("\n")) {
    if (l.trim() !== "" && !l.startsWith("          ")) break;
    lignes.push(l.slice(10));
  }
  return lignes.join("\n");
}

/** Fonctions que l'étape des outils de claude-credit-api.yml écrit dans `$RUNNER_TEMP/diagnostic.sh`. */
export function fonctionsDiagnostic(yaml: string): string {
  const i = yaml.indexOf("diagnostic.sh\" <<'EOF'\n");
  const fin = yaml.indexOf("\n          EOF\n", i);
  if (i < 0 || fin < 0) throw new Error("diagnostic.sh absent");
  return yaml.slice(yaml.indexOf("\n", i) + 1, fin).replace(/^ {10}/gm, "");
}

/**
 * Le chemin « un seul job » (drapeau éteint), tel qu'il était avant P-autonomie-14 : ancres retirées, jobs « un par
 * compte » ôtés. Ces derniers ont leur propre garde : `un-job-par-compte.spec.ts`.
 */
export function lireJobUnique(fichier: string): string {
  const yaml = lireBrut(fichier);
  const debut = yaml.indexOf("\n  # ─────────── P-autonomie-14");
  if (debut < 0) throw new Error(`${fichier} : repère P-autonomie-14 absent`);
  const fin = yaml.indexOf("\n  # Preuve du confinement", debut);
  return sansAncres(yaml.slice(0, debut) + (fin < 0 ? "\n" : yaml.slice(fin)));
}
