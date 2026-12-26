// Copie d'une base PostgreSQL par `pg_dump` puis `pg_restore`, quelle que soit la version du client.
import { execFileSync, spawnSync } from "node:child_process";
import { join } from "node:path";

/**
 * Un client 17 ou plus récent envoie `SET transaction_timeout = 0`, que le serveur 16 ne connaît pas :
 * `pg_restore` continue mais sort en 1. Seul ce message est admis, une fois, et rien d'autre à côté : la
 * moindre ligne en plus est une vraie erreur de copie.
 */
const SEUL_REFUS_ADMIS =
  /^pg_restore: error: could not execute query: ERROR: {2}unrecognized configuration parameter "transaction_timeout"\nCommand was: SET transaction_timeout = 0;\n+pg_restore: warning: errors ignored on restore: 1\n*$/;

export function restaurationReussie(code: number | null, erreurs: string): boolean {
  return code === 0 || (code === 1 && SEUL_REFUS_ADMIS.test(erreurs));
}

/** Copie `source` dans `cible` (vide). Lève si un seul objet ou une seule ligne n'a pas été copié. */
export function copierBase(source: string, cible: string, dossier: string): void {
  const copie = join(dossier, "copie.dump");
  // Messages en anglais : ils sont comparés mot pour mot.
  const env = { ...process.env, LC_ALL: "C" };
  execFileSync("pg_dump", ["-Fc", "-Z0", "--no-owner", "-f", copie, source], {
    env,
    stdio: ["ignore", "ignore", "pipe"],
  });
  // Pas de `-j` : plusieurs connexions mêlent leurs messages, on ne pourrait plus les vérifier.
  const r = spawnSync("pg_restore", ["--no-owner", "-d", cible, copie], {
    env,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  if (!restaurationReussie(r.status, r.stderr)) {
    throw new Error(`copie de la base refusée (pg_restore, code ${r.status}) :\n${r.stderr}`);
  }
}
