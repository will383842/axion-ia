/**
 * Retire du résultat de `next build` la clé stable des Server Actions, pour qu'elle
 * ne reste pas dans l'image publiée. Au démarrage, Next la lit dans la variable
 * NEXT_SERVER_ACTIONS_ENCRYPTION_KEY (vérifiée par `scripts/docker-entrypoint.sh`).
 *
 * Usage : node scripts/ci/retirer-cle-actions.mjs <dossier .next>
 *
 * Sans la variable à la construction, rien n'est touché : Next a tiré une clé au
 * hasard et l'image doit la garder.
 *
 * Ce que Next écrit (build webpack), copie `standalone` comprise :
 *   - `server-reference-manifest.json` : champ `encryptionKey`, mis à "" ;
 *   - `server-reference-manifest.js` : un nom de variable à la place de la clé ;
 *   - `middleware-manifest.json` : `env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` des routes
 *     « edge ». La propriété est SUPPRIMÉE (et non vidée) : cette valeur passe devant
 *     celle du serveur au démarrage ;
 *   - `cache/` (`.rscinfo`, et le cache webpack s'il est actif) : copies de travail de
 *     la clé. Le dossier ne va pas dans l'image ; il est supprimé en entier pour que
 *     la clé ne reste pas non plus dans la couche de construction ;
 *   - `standalone/.next/cache/.rscinfo` : la même copie, suivie par le traçage des
 *     fichiers, et qui, elle, part dans l'image. Next ne la lit qu'à la construction.
 *
 * ⛔ La valeur de la clé n'est jamais affichée.
 */
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const VARIABLE = "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY";
const PREFIXE = "[retirer-cle-actions]";

function echouer(message) {
  console.error(`${PREFIXE} ÉCHEC : ${message}`);
  process.exit(1);
}

const dossier = process.argv[2];
if (!dossier || !existsSync(dossier)) echouer("dossier .next absent ou non précisé.");

const cle = process.env[VARIABLE];
if (!cle) {
  console.log(`${PREFIXE} ${VARIABLE} non fournie à la construction : rien n'est modifié.`);
  process.exit(0);
}

/** Tous les fichiers de `.next`, sans `.next/cache` et sans suivre les liens. */
function* fichiers(courant) {
  for (const entree of readdirSync(courant, { withFileTypes: true })) {
    const chemin = join(courant, entree.name);
    if (entree.isDirectory()) {
      if (relative(dossier, chemin) !== "cache") yield* fichiers(chemin);
    } else if (entree.isFile()) {
      yield chemin;
    }
  }
}

function lireJson(chemin) {
  try {
    return JSON.parse(readFileSync(chemin, "utf8"));
  } catch {
    // Le message d'origine peut citer le contenu du fichier : il n'est pas repris.
    return echouer(`JSON illisible : ${chemin}`);
  }
}

let manifestes = 0;
for (const chemin of fichiers(dossier)) {
  const nom = chemin.split(/[\\/]/).pop();
  if (nom === "server-reference-manifest.json") {
    const manifeste = lireJson(chemin);
    manifeste.encryptionKey = "";
    writeFileSync(chemin, JSON.stringify(manifeste));
    manifestes += 1;
  } else if (nom === "server-reference-manifest.js") {
    const texte = readFileSync(chemin, "utf8");
    if (texte.includes(cle)) writeFileSync(chemin, texte.replaceAll(cle, ""));
  } else if (nom === "middleware-manifest.json") {
    const manifeste = lireJson(chemin);
    const entrees = [
      ...Object.values(manifeste.functions ?? {}),
      ...Object.values(manifeste.middleware ?? {}),
    ];
    for (const entree of entrees) delete entree.env?.[VARIABLE];
    writeFileSync(chemin, JSON.stringify(manifeste, null, 2));
  } else if (nom === ".rscinfo") {
    rmSync(chemin);
  }
}

if (manifestes === 0) echouer("aucun server-reference-manifest.json trouvé sous .next.");

rmSync(join(dossier, "cache"), { recursive: true, force: true });

const restes = [];
for (const chemin of fichiers(dossier)) {
  if (readFileSync(chemin).includes(cle)) restes.push(chemin);
}
if (restes.length > 0) {
  echouer(`la clé est encore présente dans :\n${restes.join("\n")}`);
}

console.log(`${PREFIXE} clé retirée (${manifestes} manifeste(s) vidé(s)), aucune copie restante.`);
