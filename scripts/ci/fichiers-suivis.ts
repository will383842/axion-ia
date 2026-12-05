/**
 * Liste des fichiers examinés par les gardes `*:isolation-check` — ÉCHEC FERMÉ.
 *
 * Incident 2026-12 : `execSync("git ls-files")` sans `maxBuffer` déborde à 1 Mo
 * (le dépôt en sort 1,12 Mo). Node lève ENOBUFS, un `catch { return [] }` l'avalait,
 * et la garde de content-gen annonçait « 0 fichiers scannés, 0 violation » : verte
 * sur un dépôt qu'elle n'avait pas lu. Les deux autres gardes avaient le même
 * `catch` muet derrière un `maxBuffer` plus large.
 *
 * Règle : toute erreur d'exécution est FATALE (exception → exit 2 → CI rouge).
 *  - la commande git qui échoue lève ;
 *  - une liste « all » VIDE lève (un dépôt versionné n'est jamais vide) ;
 *  - un fichier listé mais illisible lève, sauf ENOENT/EISDIR (suppression non
 *    indexée, sous-module, lien vers dossier) qui ne sont pas du contenu à garder.
 */
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";

export type ModeListe = "staged" | "all";

const TAMPON_MAX = 512 * 1024 * 1024;

export type ExecGit = (args: string[]) => string;

export const execGitDans =
  (cwd: string): ExecGit =>
  (args) =>
    execFileSync("git", args, { encoding: "utf8", maxBuffer: TAMPON_MAX, cwd });

const execGitReel: ExecGit = (args) => execGitDans(process.cwd())(args);

export function listerFichiers(mode: ModeListe, execGit: ExecGit = execGitReel): string[] {
  const args =
    mode === "staged" ? ["diff", "--cached", "--name-only", "--diff-filter=ACMR"] : ["ls-files"];
  let sortie: string;
  try {
    sortie = execGit(args);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    throw new Error(
      `git ${args.join(" ")} a échoué${code ? ` (${code})` : ""} : ` +
        `${(err as Error)?.message ?? String(err)} — la garde ne peut pas dire qu'elle a regardé.`,
    );
  }
  const fichiers = sortie
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (mode === "all" && fichiers.length === 0) {
    throw new Error(
      "git ls-files n'a rendu aucun fichier : liste vide = garde aveugle, pas verte.",
    );
  }
  return fichiers;
}

/** Contenu du fichier, ou `null` s'il n'a pas de contenu à examiner (ENOENT/EISDIR). */
export async function lireFichierOuNull(racine: string, fichier: string): Promise<string | null> {
  try {
    return await fs.readFile(path.join(racine, fichier), "utf8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT" || code === "EISDIR") return null;
    throw err;
  }
}
