// Second serveur, « suivi Google ALLUMÉ », pour les parcours de la console « Visibilité ».
//
// 🔑 POURQUOI. L'interrupteur `CONTENT_PILOTAGE_SEO` est lu par le SERVEUR, à l'exécution. Gate B lance
// `pnpm start` sans lui : l'écran y est donc « éteint », et ni les cartes de chiffres, ni la liste « À faire
// maintenant », ni l'onglet « Équipe » (donc le masquage des coûts) ne s'y affichent. Un test qui se
// contenterait de se sauter là rendrait vert un écran dont les trois quarts ne sont jamais ouverts.
//
// Deux cas, et un seul code de test :
//   - le serveur principal est DÉJÀ allumé (`CONTENT_PILOTAGE_SEO=true` dans l'environnement de la suite,
//     cas d'un essai local) : on s'en sert tel quel ;
//   - sinon, et si un build de production existe (`.next/BUILD_ID`, cas de Gate B), on démarre un second
//     `next start` sur le port 3101, avec le même environnement plus l'interrupteur, et on l'arrête en
//     partant. Même base, même Redis : le décor posé par `visibilite-donnees.ts` y est visible.
//
// Sans build, sans serveur allumé : `null`, et les parcours concernés se sautent AVEC leur motif.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export const PORT_ALLUME = 3101;
export const URL_ALLUME = `http://localhost:${PORT_ALLUME}`;

/** Le serveur principal de la suite est-il déjà allumé ? (lu dans l'environnement de la suite) */
export const PRINCIPAL_ALLUME = process.env["CONTENT_PILOTAGE_SEO"] === "true";

export function buildDisponible(): boolean {
  return existsSync(join(process.cwd(), ".next", "BUILD_ID"));
}

/** Adresse du serveur allumé : le principal s'il l'est, sinon le second serveur. */
export const BASE_ALLUME = PRINCIPAL_ALLUME
  ? (process.env["E2E_BASE_URL"] ?? "http://localhost:3000")
  : URL_ALLUME;

export interface ServeurAllume {
  arreter(): Promise<void>;
}

async function attendreReponse(
  url: string,
  processus: ChildProcess,
  delaiMs: number,
): Promise<void> {
  const fin = Date.now() + delaiMs;
  let sortie = false;
  processus.once("exit", () => {
    sortie = true;
  });
  while (Date.now() < fin) {
    if (sortie) throw new Error("le second serveur (suivi allumé) s'est arrêté avant de répondre");
    try {
      const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(5_000) });
      if (r.status > 0 && r.status < 500) return;
    } catch {
      /* pas encore prêt */
    }
    await new Promise((ok) => setTimeout(ok, 1_000));
  }
  throw new Error(
    `le second serveur (suivi allumé) n'a pas répondu en ${delaiMs / 1000} s : ${url}`,
  );
}

/**
 * Environnement du second serveur : écrans neufs allumés, redirections éteintes (le proxy et « Valider »
 * liraient l'adresse publique figée au build, donc le site réel) et aucun `fetch` hors de la machine.
 */
export function envServeurAllume(
  base: NodeJS.ProcessEnv,
  port: number = PORT_ALLUME,
): NodeJS.ProcessEnv {
  const garde = join(process.cwd(), "tests", "e2e", "fixtures", "hors-ligne.cjs");
  return {
    ...base,
    CONTENT_PILOTAGE_SEO: "true",
    SEO_ECRAN_IMAGES_ENABLED: "true",
    SEO_EXPLOREES_ENABLED: "true",
    SEO_REDIRECTIONS_ENABLED: "false",
    NODE_OPTIONS: `${base["NODE_OPTIONS"] ?? ""} --require "${garde}"`.trim(),
    PORT: String(port),
  };
}

/** Rend le serveur « allumé » à utiliser, ou `null` s'il n'y en a aucun de disponible. */
export async function demarrerServeurAllume(
  prefixeAdmin: string,
  // Un port par fichier de spec : deux fichiers peuvent tourner en même temps sur la même machine.
  port: number = PORT_ALLUME,
): Promise<ServeurAllume | null> {
  if (PRINCIPAL_ALLUME) return { arreter: async () => undefined };
  if (!buildDisponible()) return null;
  return lancerServeur(prefixeAdmin, port, envServeurAllume(process.env, port));
}

/** Démarre un `next start` sur `port` avec cet environnement, et attend qu'il réponde. */
export async function lancerServeur(
  prefixeAdmin: string,
  port: number,
  env: NodeJS.ProcessEnv,
): Promise<ServeurAllume> {
  const suivant = join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const processus = spawn(process.execPath, [suivant, "start", "-p", String(port)], {
    env,
    stdio: "ignore",
  });
  try {
    await attendreReponse(`http://localhost:${port}/fr/${prefixeAdmin}/login`, processus, 150_000);
  } catch (e) {
    processus.kill("SIGKILL");
    throw e;
  }
  return {
    arreter: async () => {
      if (processus.exitCode !== null) return;
      processus.kill("SIGTERM");
      await new Promise((ok) => {
        const t = setTimeout(() => {
          processus.kill("SIGKILL");
          ok(undefined);
        }, 10_000);
        processus.once("exit", () => {
          clearTimeout(t);
          ok(undefined);
        });
      });
    },
  };
}
