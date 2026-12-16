/**
 * Aucune fuite publique par les workflows (P-produit-2).
 *
 * ⚠️ C'est un GARDE-FOU CONTRE LES OUBLIS, pas une preuve d'absence de fuite. Il lit le texte des
 * workflows avec des motifs : il attrape les gestes courants et les oublis, pas un contournement
 * voulu (variable intermédiaire, script externe, construction de commande, etc.). Un test vert ne
 * dit pas « rien ne fuit » ; il dit « aucun des motifs connus n'est présent ». La relecture
 * humaine d'un workflow qui touche à des données reste nécessaire.
 *
 * Le dépôt est PUBLIC : les journaux, les résumés d'étape et les artefacts d'un run y sont lisibles
 * par tout le monde. Ce test lit tous les fichiers de `.github/workflows` (texte, sans analyseur
 * YAML : aucune dépendance ajoutée) et refuse cinq choses :
 *
 *  1. `GITHUB_STEP_SUMMARY` ou `upload-artifact` alimenté par un fichier GSC / Bing / prospects
 *     non chiffré. « Chiffré » se juge sur l'EXTENSION du chemin (`.enc`, `.gpg`, `.age`), jamais
 *     sur le titre d'une étape ni sur un commentaire. Un DOSSIER n'est accepté que si une étape
 *     antérieure du même job vérifie, en échouant, que tout son contenu est en `*.enc`/`*.gpg`/`*.age` ;
 *  2. le déclencheur `pull_request_target` ;
 *  3. `workflow_run` sans filtre `branches` ;
 *  4. un montant en dollars écrit en clair ;
 *  5. une transformation d'un secret dans un `run` (base64, cut, sous-chaîne, etc.), qui contourne
 *     le masquage des journaux, ou `toJSON(secrets)`.
 *
 * Les exceptions sont NOMMÉES (un fichier, une règle), DATÉES, SANS JOKER, et liées à un nombre de
 * constats attendu (et, si possible, à une étape). Un constat de plus, ou de moins, fait échouer
 * le test. Leur texte reste neutre : il ne décrit pas ce qui est visible.
 * Chaque règle a son cas rouge : un workflow factice, en mémoire.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const DOSSIER = path.join(process.cwd(), ".github", "workflows");

type Regle =
  | "fuite-resume-ou-artefact"
  | "pull-request-target"
  | "workflow-run-sans-branches"
  | "montant-en-dollars"
  | "secret-transforme";

interface Constat {
  readonly regle: Regle;
  readonly ligne: number;
  readonly extrait: string;
  /** Nom de l'étape (`- name:`) quand le constat vient d'une étape, sinon vide. */
  readonly etape: string;
}

interface Exception {
  readonly fichier: string;
  readonly regle: Regle;
  /** Si présent, seuls les constats de cette étape sont couverts. */
  readonly etape?: string;
  /** Nombre EXACT de constats couverts : ni plus, ni moins. */
  readonly attendus: number;
  readonly depuis: string; // AAAA-MM-JJ
  readonly raison: string;
}

/**
 * Exceptions connues. Chacune se retire quand le workflow est corrigé (le test le dit).
 * Ajouter une ligne exige un fichier, une règle, un nombre de constats attendu, une date et une
 * raison neutre.
 */
export const EXCEPTIONS: readonly Exception[] = [
  {
    fichier: "galerie-reecriture.yml",
    regle: "fuite-resume-ou-artefact",
    attendus: 5,
    depuis: "2026-12-16",
    raison: "Écart connu, repris par la session galerie.",
  },
  {
    fichier: "galerie-textes-images.yml",
    regle: "fuite-resume-ou-artefact",
    attendus: 3,
    depuis: "2026-12-16",
    raison: "Écart connu, repris par la session galerie.",
  },
  {
    fichier: "gsc-search-analytics-weekly.yml",
    regle: "fuite-resume-ou-artefact",
    etape: "Suivi galerie (totaux)",
    attendus: 1,
    depuis: "2026-12-16",
    raison: "Écart connu, à faire relire par la session GSC.",
  },
  {
    fichier: "calendly-jeton-vers-coolify.yml",
    regle: "secret-transforme",
    etape: "Valider les secrets",
    attendus: 1,
    depuis: "2026-12-16",
    raison: "Écart connu, à lever une fois l'étape de diagnostic close.",
  },
  {
    fichier: "coolify-cles-anthropic.yml",
    regle: "secret-transforme",
    etape: "Tester les clés du worker et aligner (jamais une valeur dans le journal)",
    attendus: 1,
    depuis: "2026-12-16",
    raison: "Écart connu, à lever à la prochaine reprise du workflow.",
  },
];

const RE_SENSIBLE = /(?:\bgsc\b|gsc[-_]|[-_/]gsc|\bbing\b|bing[-_]|[-_/]bing|prospect|\bgalerie-)/i;
/** « Chiffré » se juge sur l'extension du chemin, jamais sur un titre, un nom d'étape ou un commentaire. */
const RE_EXT_CHIFFREE = /\.(?:enc|gpg|age)$/i;

function nettoyerChemin(brut: string): string {
  return brut
    .replace(/\s+#.*$/, "") // commentaire en fin de ligne
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();
}

function estChiffre(chemin: string): boolean {
  return RE_EXT_CHIFFREE.test(nettoyerChemin(chemin));
}

/** Un chemin sans extension, ou finissant par `/`, `/*` ou `/**`, désigne un dossier. */
function dossierDe(chemin: string): string | null {
  const c = nettoyerChemin(chemin)
    .replace(/^\.\//, "")
    .replace(/\/\*{1,2}$/, "");
  if (c === "" || c.startsWith("!") || c.includes("*")) return null;
  const dernier = c.replace(/\/+$/, "").split("/").pop() ?? "";
  return c.endsWith("/") || !dernier.includes(".") ? c.replace(/\/+$/, "") : null;
}

const echapper = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Une étape est un GARDE de dossier si elle contient un `find <dossier> … ! -name '*.enc'` (ou
 * `.gpg`, `.age`), un `exit 1`, et n'est pas `continue-on-error`.
 */
function estGardeDe(dossier: string, bloc: L[]): boolean {
  const texte = bloc.map(({ t }) => t).join("\n");
  const find = new RegExp(
    `\\bfind\\s+["']?(?:\\./)?${echapper(dossier)}/?["']?(?:\\s|$)[^\\n]*!\\s*-name\\s+["']\\*\\.(?:enc|gpg|age)["']`,
  );
  return (
    find.test(texte) &&
    /\bexit\s+1\b/.test(texte) &&
    !/continue-on-error\s*:\s*(?!false\b)/.test(texte)
  );
}

/** Retire les lignes entièrement en commentaire (les explications ne sont pas du code). */
function lignesDeCode(texte: string): { n: number; t: string }[] {
  return texte
    .split("\n")
    .map((t, i) => ({ n: i + 1, t }))
    .filter(({ t }) => !t.trim().startsWith("#"));
}

type L = { n: number; t: string };

/** Remplace, avant le découpage, une expression `${{ }}` qui cite un secret. */
const MARQUEUR_SECRET = "__EXPR_SECRET__";

/**
 * Secrets déclarés dans un bloc `env:` (`NOM: ${{ secrets.X }}`), pour les lignes données.
 * Toute expression `${{ }}` qui contient `secrets.` compte, repli compris (`${{ secrets.A || secrets.B }}`).
 */
function secretsDeclares(lignes: L[]): string[] {
  const noms: string[] = [];
  for (const { t } of lignes) {
    const m =
      /^\s*(?:-\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*:\s*["']?\$\{\{[^}]*\bsecrets\.[A-Za-z0-9_]+[^}]*\}\}/.exec(
        t,
      );
    if (m?.[1]) noms.push(m[1]);
  }
  return noms;
}

/** Lignes enfants (indentation plus grande) de chaque clé `env:` dont l'indentation vaut `indentCle`. */
function blocsEnv(lignes: L[], indentCle: number): L[] {
  const res: L[] = [];
  let dedans = false;
  for (const l of lignes) {
    if (l.t.trim() === "") continue;
    const indent = l.t.length - l.t.trimStart().length;
    if (indent === indentCle && /^\s*env:\s*$/.test(l.t)) {
      dedans = true;
      continue;
    }
    if (dedans && indent > indentCle) res.push(l);
    else dedans = false;
  }
  return res;
}

/** Secrets de niveau workflow (`env:` en colonne 0) et de niveau job (`env:` à 4 espaces), par job. */
function secretsWorkflowEtJob(lignes: L[]): { workflow: string[]; jobs: Map<string, string[]> } {
  const iJobs = lignes.findIndex(({ t }) => /^jobs:\s*(?:\{\s*\})?\s*$/.test(t));
  const avant = iJobs === -1 ? lignes : lignes.slice(0, iJobs);
  const workflow = secretsDeclares(blocsEnv(avant, 0));
  const jobs = new Map<string, string[]>();
  if (iJobs === -1) return { workflow, jobs };
  let nom = "";
  let corps: L[] = [];
  const fermer = () => {
    if (nom) jobs.set(nom, secretsDeclares(blocsEnv(corps, 4)));
  };
  for (const l of lignes.slice(iJobs + 1)) {
    const m = /^ {2}([\w-]+):\s*$/.exec(l.t);
    if (m?.[1]) {
      fermer();
      nom = m[1];
      corps = [];
    } else corps.push(l);
  }
  fermer();
  return { workflow, jobs };
}

/** Découpe en étapes : le bloc de lignes de chaque `- ` placé sous un `steps:`, avec son job. */
function etapes(lignes: L[]): { job: string; lignes: L[] }[] {
  const res: { job: string; lignes: L[] }[] = [];
  let job = "";
  let enSteps = false;
  let indentSteps = -1;
  let indentEtape = -1;
  let courante: L[] | null = null;
  for (const l of lignes) {
    if (l.t.trim() === "") continue;
    const indent = l.t.length - l.t.trimStart().length;
    const mj = /^ {2}([\w-]+):\s*$/.exec(l.t);
    if (mj?.[1]) job = mj[1];
    if (/^\s*steps:\s*$/.test(l.t)) {
      enSteps = true;
      indentSteps = indent;
      indentEtape = -1;
      courante = null;
      continue;
    }
    if (!enSteps) continue;
    if (indent <= indentSteps) {
      enSteps = false;
      courante = null;
      continue;
    }
    if (l.t.trimStart().startsWith("- ") && (indentEtape === -1 || indent === indentEtape)) {
      indentEtape = indent;
      courante = [];
      res.push({ job, lignes: courante });
    }
    courante?.push(l);
  }
  return res;
}

/** Reconstitue les commandes d'un bloc : une ligne finissant par `\` ou `|` se joint à la suivante. */
function commandes(bloc: { n: number; t: string }[]): { n: number; t: string }[] {
  const res: { n: number; t: string }[] = [];
  let tampon: { n: number; t: string } | null = null;
  for (const l of bloc) {
    const t = l.t.trim();
    tampon = tampon
      ? { n: tampon.n, t: `${tampon.t} ${t.replace(/^[|]\s*/, "| ")}` }
      : { n: l.n, t };
    if (/[\\|]\s*$/.test(t)) {
      tampon = { n: tampon.n, t: tampon.t.replace(/\\\s*$/, "") };
      continue;
    }
    res.push(tampon);
    tampon = null;
  }
  if (tampon) res.push(tampon);
  return res;
}

/**
 * Un groupe `{ … }` écrit sur plusieurs lignes devient UNE commande : sa redirection ou son tube
 * (`} >> "$GITHUB_STEP_SUMMARY"`) s'applique à tout ce qu'il contient.
 */
function fusionnerGroupes(bloc: L[]): L[] {
  const res: L[] = [];
  const ferme = /(?:^|[\s;])\}\s*(?:[>|;&]|$)/;
  for (let i = 0; i < bloc.length; i++) {
    const l = bloc[i] as L;
    const t = l.t.trim();
    const ouvre = /^(?:-\s+run\s*:\s*\|?\s*)?\{(?:\s|$)/.test(t);
    if (!ouvre || ferme.test(t)) {
      res.push(l);
      continue;
    }
    let profondeur = 1;
    const morceaux = [t.replace(/\\\s*$/, "")];
    let j = i + 1;
    for (; j < bloc.length && profondeur > 0; j++) {
      const u = (bloc[j] as L).t.trim();
      if (/^\{(?:\s|$)/.test(u) && !ferme.test(u)) profondeur++;
      else if (/^\}/.test(u)) profondeur--;
      morceaux.push(u.replace(/\\\s*$/, ""));
    }
    res.push({ n: l.n, t: morceaux.join(" ; ") });
    i = j - 1;
  }
  return res;
}

/** Retire les comptes (`wc -l`, `wc -c`…), y compris en fin de tube : ce ne sont pas des données. */
function sansComptes(cmd: string): string {
  return cmd
    .replace(/(?:(?:(?!GITHUB_STEP_SUMMARY)[^|;&(){}`])+\|\s*)*wc\s+-[lcwm]+\b[^|;&()`]*/g, "")
    .replace(/\$\(\s*\)/g, "");
}

/** Retire les textes entre guillemets que `echo` / `printf` affichent tels quels (sans `$(` ni `` ` ``). */
function sansTexteLitteral(cmd: string): string {
  return cmd
    .split(/(\|\|?|&&|;)/)
    .map((m) =>
      /^\s*(?:\{\s*)?(?:echo|printf)\b/.test(m)
        ? m.replace(/"(?:[^"\\`$]|\\.|\$(?!\())*"|'[^']*'/g, '""')
        : m,
    )
    .join("");
}

const FOURNISSEURS =
  /(?<![\w./-])(?:cat|tee|head|tail|sed|awk|gawk|grep|cut|sort|uniq|column|jq|paste|nl|tr|xargs|node|npx|tsx|pnpm|python3?|bash|sh|perl|ruby|source)(?![\w-])|(?<![\w.])\.\/\S+/;

/** Vrai si la commande envoie le CONTENU d'un fichier ou la sortie d'un programme (pas un texte fixe). */
function alimente(cmd: string): boolean {
  return /\$\((?!\()|(?<!\\)`|<(?!<)/.test(cmd) || FOURNISSEURS.test(cmd);
}

/** Vrai si la commande envoie vers le résumé d'étape un fichier ou un programme sensible non chiffré. */
function fuiteVersResume(cmd: string): boolean {
  if (!cmd.includes("GITHUB_STEP_SUMMARY")) return false;
  const utile = sansTexteLitteral(sansComptes(cmd));
  if (!alimente(utile)) return false;
  return utile
    .split(/[\s"'<>|;&()={}`,]+/)
    .some((jeton) => RE_SENSIBLE.test(jeton) && !estChiffre(jeton));
}

function declencheurs(lignes: { n: number; t: string }[]): { n: number; t: string }[] {
  const i = lignes.findIndex(({ t }) => /^(?:on|"on"|'on'|true):/.test(t));
  if (i === -1) return [];
  const sortie = [lignes[i] as { n: number; t: string }];
  for (const l of lignes.slice(i + 1)) {
    if (l.t.trim() !== "" && !/^\s/.test(l.t)) break;
    sortie.push(l);
  }
  return sortie;
}

/** Valeurs de `path:` d'une étape `upload-artifact` : en ligne, ou en bloc, une par ligne. */
function cheminsArtefact(bloc: L[]): string[] {
  const res: string[] = [];
  for (let i = 0; i < bloc.length; i++) {
    const t = (bloc[i] as L).t;
    const m = /^(\s*)(?:-\s+)?path\s*:\s*(.*)$/.exec(t);
    if (!m) continue;
    const indent = (m[1] as string).length;
    const brut = (m[2] as string).trim();
    if (brut !== "" && !/^[|>][+-]?$/.test(brut)) res.push(nettoyerChemin(brut));
    for (const l of bloc.slice(i + 1)) {
      if (l.t.trim() === "") continue;
      if (l.t.length - l.t.trimStart().length <= indent) break;
      res.push(nettoyerChemin(l.t));
    }
  }
  return res;
}

function nomEtape(bloc: L[]): string {
  const m = bloc
    .map(({ t }) => /^\s*-\s+name\s*:\s*(.*)$/.exec(t))
    .find((x): x is RegExpExecArray => x !== null);
  return nettoyerChemin(m?.[1] ?? "");
}

export function analyser(texte: string): Constat[] {
  const lignes = lignesDeCode(texte);
  const constats: Constat[] = [];
  const poser = (regle: Regle, l: { n: number; t: string }, etape = "") =>
    constats.push({ regle, ligne: l.n, extrait: l.t.trim().slice(0, 120), etape });

  // 2 et 3 : déclencheurs.
  const on = declencheurs(lignes);
  for (const l of on) if (/\bpull_request_target\b/.test(l.t)) poser("pull-request-target", l);
  const iWr = on.findIndex(({ t }) => /^\s*workflow_run\s*:/.test(t));
  if (iWr !== -1) {
    const debut = on[iWr] as { n: number; t: string };
    const indent = debut.t.length - debut.t.trimStart().length;
    const bloc: { n: number; t: string }[] = [];
    for (const l of on.slice(iWr + 1)) {
      if (l.t.trim() === "") continue;
      if (l.t.length - l.t.trimStart().length <= indent) break;
      bloc.push(l);
    }
    if (!bloc.some(({ t }) => /^\s*branches(?:-ignore)?\s*:/.test(t)))
      poser("workflow-run-sans-branches", debut);
  }

  // 4 : montants en dollars, en clair (dollars écrits avec un chiffre ; `$1`, `${…}` et `$(…)` ne comptent pas).
  // `$10`, `$12` dans un programme awk/sed sont des champs, pas des montants : on suit les quotes simples
  // d'une commande awk/sed, y compris sur plusieurs lignes.
  let dansProgramme = false;
  for (const l of lignes) {
    const t = l.t;
    const impairs = (t.replace(/\\'/g, "").match(/'/g) ?? []).length % 2 === 1;
    const programme = dansProgramme || /\b(?:awk|gawk|sed)\b/.test(t);
    if (dansProgramme) {
      if (impairs) dansProgramme = false;
    } else if (impairs && /\b(?:awk|gawk|sed)\b/.test(t)) dansProgramme = true;
    if (
      /(?<![\w$])\d[\d\s.,]*\s?(?:\$|USD\b|dollars?\b)(?![\w{(])/i.test(t) ||
      /(?<![\w$])\$\s?\d+[.,]\d{2}(?!\d)/.test(t) ||
      (!programme && /(?<![\w$])\$\d{2,}(?![\w])/.test(t)) ||
      /[A-Z_]*USD\s*:\s*["']?\d/.test(t)
    ) {
      poser("montant-en-dollars", l);
    }
    // 5 (bloc) : tous les secrets d'un coup (`toJSON(secrets)`) contournent le masquage des journaux.
    if (/toJSON\s*\(\s*secrets\b/i.test(t)) poser("secret-transforme", l);
  }

  // 1 et 5 : par étape.
  const niveaux = secretsWorkflowEtJob(lignes);
  const toutes = etapes(lignes);
  toutes.forEach(({ job, lignes: bloc }, indice) => {
    const etape = nomEtape(bloc);
    const cmds = commandes(fusionnerGroupes(bloc));
    // 1a. résumé d'étape alimenté par un fichier ou un programme sensible non chiffré.
    for (const c of cmds) if (fuiteVersResume(c.t)) poser("fuite-resume-ou-artefact", c, etape);
    // 1b. artefact dont le nom ou le chemin est sensible et non chiffré.
    const iUp = bloc.findIndex(({ t }) => /uses:\s*actions\/upload-artifact@/.test(t));
    if (iUp !== -1) {
      const depart = bloc[iUp] as { n: number; t: string };
      const gardes = toutes.slice(0, indice).filter((e) => e.job === job);
      // Chaque chemin est jugé SEUL, sur son extension : un chemin chiffré ne blanchit pas les autres.
      // Un dossier passe seulement si une étape antérieure du même job vérifie son contenu.
      const chiffre = (c: string) => {
        if (estChiffre(c)) return true;
        const dossier = dossierDe(c);
        return dossier !== null && gardes.some((g) => estGardeDe(dossier, g.lignes));
      };
      const chemins = cheminsArtefact(bloc);
      // Le `name:` de l'artefact (sous `with:`), pas celui de l'étape.
      const nom = nettoyerChemin(
        (bloc.slice(iUp).find(({ t }) => /^\s*name\s*:/.test(t))?.t ?? "").replace(
          /^\s*name\s*:/,
          "",
        ),
      );
      const fuiteChemin = chemins.some((c) => RE_SENSIBLE.test(c) && !chiffre(c));
      const tousChiffres = chemins.length > 0 && chemins.every(chiffre);
      // Un nom sensible seul fuit si les chemins ne sont pas tous chiffrés. Ni le titre de l'étape ni
      // le mot « chiffré » dans un nom ne comptent : seule l'extension ou le garde de dossier comptent.
      const fuiteNom = RE_SENSIBLE.test(nom) && !tousChiffres;
      if (fuiteChemin || fuiteNom) poser("fuite-resume-ou-artefact", depart, etape);
    }
    // 5. secret transformé.
    // Les secrets viennent des trois niveaux : workflow, job, étape.
    const secrets = new Set<string>([
      ...niveaux.workflow,
      ...(niveaux.jobs.get(job) ?? []),
      ...secretsDeclares(bloc),
    ]);
    for (const c of cmds) {
      if (/^\s*[A-Za-z_][A-Za-z0-9_]*\s*:\s*\$\{\{/.test(c.t) && !/\brun\s*:/.test(c.t)) continue; // déclaration d'env
      const cite_ = (x: string) =>
        /\$\{\{[^}]*\bsecrets\./.test(x) ||
        x.includes(MARQUEUR_SECRET) ||
        [...secrets].some((nom) => new RegExp(`\\$\\{?${nom}\\b`).test(x));
      if (!cite_(c.t)) continue;
      // La source du flux est le secret lui-même (echo, printf, cat, ici-chaîne), puis un outil de
      // transformation ; ou une sous-chaîne `${NOM:0:4}`. Un secret passé à curl ne compte pas.
      // Une commande se coupe d'abord sur `;`, `&&`, `||` et sur les parenthèses / apostrophes inverses
      // (substitution `$(echo "$X" | base64)`), puis chaque morceau sur `|`.
      // Les `||` et `&&` d'une expression `${{ }}` ne coupent rien : on la remplace d'abord par un
      // marqueur (qui garde « contient un secret »). En tête de morceau, `then`, `do`, `else`, `{`
      // et `(` précèdent la vraie commande : on les retire avant de chercher echo, printf ou cat.
      const morceaux = c.t
        .replace(/^(?:-\s+)?(?:run\s*:\s*\|?\s*)?/, "")
        .replace(/\$\{\{[^}]*\}\}/g, (e) => (/\bsecrets\./.test(e) ? MARQUEUR_SECRET : "__EXPR__"))
        .replace(/\$\(|`|\(|\)/g, ";")
        .split(/&&|\|\||;/)
        .map((x) => x.trim().replace(/^(?:(?:then|do|else)\b\s*|[{(]\s*)+/, ""));
      const outil = /\b(?:base64|cut|xxd|rev|od)\b/;
      const source = (x: string) => /^(?:echo|printf|cat)\b|<<</.test(x);
      const transforme =
        morceaux.some((morceau) => {
          const segments = morceau.split("|").map((x) => x.trim());
          return segments.some(
            (x, i) => cite_(x) && source(x) && segments.slice(i).some((y) => outil.test(y)),
          );
        }) || [...secrets].some((nom) => new RegExp(`\\$\\{${nom}:\\d+(?::\\d+)?\\}`).test(c.t));
      if (transforme) poser("secret-transforme", c, etape);
    }
  });
  return constats;
}

/** Constats d'un fichier que AUCUNE exception ne couvre, et exceptions dont le décompte ne tombe pas juste. */
function jugerFichier(fichier: string, constats: Constat[]): string[] {
  const fautes: string[] = [];
  const couverts = new Set<Constat>();
  for (const e of EXCEPTIONS.filter((x) => x.fichier === fichier)) {
    const siens = constats.filter((c) => c.regle === e.regle && (!e.etape || c.etape === e.etape));
    siens.forEach((c) => couverts.add(c));
    if (siens.length !== e.attendus)
      fautes.push(
        `${fichier} [${e.regle}]${e.etape ? ` étape « ${e.etape} »` : ""} : ${siens.length} constat(s), ${e.attendus} attendu(s)`,
      );
  }
  for (const c of constats)
    if (!couverts.has(c)) fautes.push(`${fichier}:${c.ligne} [${c.regle}] ${c.extrait}`);
  return fautes;
}

const fichiers = readdirSync(DOSSIER)
  .filter((f) => /\.ya?ml$/.test(f))
  .sort();

describe("workflows : aucune fuite publique", () => {
  it("il existe des workflows à lire", () => {
    expect(fichiers.length).toBeGreaterThan(10);
  });

  it("aucun workflow ne viole les cinq règles, hors exceptions chiffrées", () => {
    const fautes: string[] = [];
    for (const f of fichiers)
      fautes.push(...jugerFichier(f, analyser(readFileSync(path.join(DOSSIER, f), "utf8"))));
    expect(fautes, fautes.join("\n")).toEqual([]);
  });

  describe("exceptions : nommées, datées, sans joker, chiffrées, neutres", () => {
    it("chaque exception a un fichier existant, une date, une raison, un décompte, aucun joker", () => {
      for (const e of EXCEPTIONS) {
        expect(e.fichier, e.fichier).not.toMatch(/[*?[\]{}]/);
        expect(e.fichier).toMatch(/^[\w.-]+\.ya?ml$/);
        expect(existsSync(path.join(DOSSIER, e.fichier)), `${e.fichier} n'existe plus`).toBe(true);
        expect(e.depuis).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(e.raison.trim().length).toBeGreaterThan(10);
        expect(Number.isInteger(e.attendus) && e.attendus >= 1, `${e.fichier} : attendus`).toBe(
          true,
        );
      }
      const cles = EXCEPTIONS.map((e) => `${e.fichier}|${e.regle}|${e.etape ?? ""}`);
      expect(new Set(cles).size).toBe(cles.length);
    });

    it("le texte d'une exception est neutre : il ne décrit pas ce qui est visible", () => {
      for (const e of EXCEPTIONS) {
        expect(e.raison.length, e.fichier).toBeLessThanOrEqual(80);
        expect(e.raison, e.fichier).not.toMatch(
          /\b(?:fuit\w*|clair|jeton|secret|dépense|montant|artefact|résumé|octets?|caract\w+|propositions?|tableau|identifiant)\b/i,
        );
      }
    });

    it("une exception dont le décompte ne tombe plus juste (en trop ou en moins) est à corriger", () => {
      const fautes: string[] = [];
      for (const e of EXCEPTIONS) {
        const constats = analyser(readFileSync(path.join(DOSSIER, e.fichier), "utf8"));
        const n = constats.filter(
          (c) => c.regle === e.regle && (!e.etape || c.etape === e.etape),
        ).length;
        if (n !== e.attendus) fautes.push(`${e.fichier} [${e.regle}] : ${n} pour ${e.attendus}`);
      }
      expect(fautes, fautes.join("\n")).toEqual([]);
    });

    it("le décompte est exigé : un constat de plus dans un fichier excepté échoue", () => {
      const e = EXCEPTIONS[0] as Exception;
      const faux: Constat = { regle: e.regle, ligne: 1, extrait: "x", etape: "" };
      expect(jugerFichier(e.fichier, [faux]).length).toBeGreaterThan(0);
      expect(jugerFichier(e.fichier, []).length).toBeGreaterThan(0);
    });
  });

  describe("cas rouges : un workflow factice, en mémoire, déclenche chaque règle", () => {
    const regles = (yml: string) => analyser(yml).map((c) => c.regle);
    const ENTETE =
      "name: factice\non:\n  workflow_dispatch:\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n";

    it("1a. résumé d'étape alimenté par un export GSC en clair", () => {
      const yml = `${ENTETE}      - run: |\n          cat gsc-export.csv >> "$GITHUB_STEP_SUMMARY"\n`;
      expect(regles(yml)).toContain("fuite-resume-ou-artefact");
    });

    it("1a bis. idem pour Bing et prospects", () => {
      expect(
        regles(`${ENTETE}      - run: cat bing-clics.csv | tee -a "$GITHUB_STEP_SUMMARY"\n`),
      ).toContain("fuite-resume-ou-artefact");
      expect(regles(`${ENTETE}      - run: cat prospects.csv >> $GITHUB_STEP_SUMMARY\n`)).toContain(
        "fuite-resume-ou-artefact",
      );
    });

    it("1b. artefact téléversé depuis un fichier de prospects non chiffré", () => {
      const yml = `${ENTETE}      - uses: actions/upload-artifact@v7\n        with:\n          name: export\n          path: prospects.csv\n`;
      expect(regles(yml)).toContain("fuite-resume-ou-artefact");
    });

    it("1 vert. le même artefact chiffré passe, un résumé sans donnée aussi", () => {
      const ok = `${ENTETE}      - uses: actions/upload-artifact@v7\n        with:\n          name: gsc-chiffre\n          path: gsc.csv.gpg\n      - run: echo "export OK, 12 lignes" >> "$GITHUB_STEP_SUMMARY"\n`;
      expect(regles(ok)).toEqual([]);
    });

    it("1 rouge. un chemin chiffré ne blanchit pas un autre chemin de la même étape", () => {
      const yml = `${ENTETE}      - uses: actions/upload-artifact@v7\n        with:\n          name: export\n          path: |\n            gsc.csv.gpg\n            prospects.csv\n`;
      expect(regles(yml)).toContain("fuite-resume-ou-artefact");
      const ok = `${ENTETE}      - uses: actions/upload-artifact@v7\n        with:\n          name: export\n          path: |\n            gsc.csv.gpg\n            prospects.csv.gpg\n`;
      expect(regles(ok)).toEqual([]);
    });

    it("2. pull_request_target", () => {
      const yml = "name: f\non:\n  pull_request_target:\n    types: [opened]\njobs: {}\n";
      expect(regles(yml)).toContain("pull-request-target");
    });

    it("3. workflow_run sans branches, et vert avec branches", () => {
      const sans =
        "name: f\non:\n  workflow_run:\n    workflows: [CI]\n    types: [completed]\njobs: {}\n";
      expect(regles(sans)).toContain("workflow-run-sans-branches");
      const avec =
        "name: f\non:\n  workflow_run:\n    workflows: [CI]\n    types: [completed]\n    branches: [main]\njobs: {}\n";
      expect(regles(avec)).not.toContain("workflow-run-sans-branches");
    });

    it("4. montant en dollars en clair", () => {
      expect(regles(`${ENTETE}      - run: echo "plafond 1 $"\n`)).toContain("montant-en-dollars");
      expect(regles(`${ENTETE}      - run: echo "coût $999.99"\n`)).toContain("montant-en-dollars");
      expect(
        regles(`${ENTETE}      - env:\n          PLAFOND_MENSUEL_USD: 999\n        run: true\n`),
      ).toContain("montant-en-dollars");
    });

    it("4 vert. $1, ${VAR}, $(cmd) et un secret ne sont pas des montants", () => {
      const ok = `${ENTETE}      - env:\n          PLAFOND_MENSUEL_USD: \${{ secrets.X }}\n        run: echo "$1 \${VAR} $(date)"\n`;
      expect(regles(ok)).not.toContain("montant-en-dollars");
    });

    it("5. secret passé par base64 ou cut dans un run", () => {
      const envB64 = `${ENTETE}      - env:\n          JETON: \${{ secrets.JETON }}\n        run: echo "$JETON" | base64\n`;
      expect(regles(envB64)).toContain("secret-transforme");
      const direct = `${ENTETE}      - run: echo "\${{ secrets.JETON }}" | cut -c1-4\n`;
      expect(regles(direct)).toContain("secret-transforme");
      const sousChaine = `${ENTETE}      - env:\n          JETON: \${{ secrets.JETON }}\n        run: echo "\${JETON:0:4}"\n`;
      expect(regles(sousChaine)).toContain("secret-transforme");
    });

    it("5 rouge. secret déclaré au niveau du workflow ou du job", () => {
      const corps = `        run: echo "$JETON" | base64\n`;
      const wf = `name: f\non:\n  workflow_dispatch:\nenv:\n  JETON: \${{ secrets.JETON }}\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - name: x\n${corps}`;
      expect(regles(wf)).toContain("secret-transforme");
      const job = `name: f\non:\n  workflow_dispatch:\njobs:\n  j:\n    runs-on: ubuntu-latest\n    env:\n      JETON: \${{ secrets.JETON }}\n    steps:\n      - name: x\n${corps}`;
      expect(regles(job)).toContain("secret-transforme");
      const autreJob = `name: f\non:\n  workflow_dispatch:\njobs:\n  a:\n    runs-on: ubuntu-latest\n    env:\n      JETON: \${{ secrets.JETON }}\n    steps:\n      - run: true\n  b:\n    runs-on: ubuntu-latest\n    steps:\n      - name: x\n${corps}`;
      expect(regles(autreJob)).not.toContain("secret-transforme");
    });

    it("5 rouge. commande enchaînée par ; ou &&", () => {
      const env = `      - env:\n          JETON: \${{ secrets.JETON }}\n`;
      expect(regles(`${ENTETE}${env}        run: cd /tmp && echo "$JETON" | base64\n`)).toContain(
        "secret-transforme",
      );
      expect(regles(`${ENTETE}${env}        run: true; echo "$JETON" | cut -c1-4\n`)).toContain(
        "secret-transforme",
      );
    });

    it("5 rouge. env défini par une expression avec repli : ${{ secrets.A || secrets.B }}", () => {
      const yml = `${ENTETE}      - env:\n          JETON: \${{ secrets.A || secrets.B }}\n        run: echo "$JETON" | base64\n`;
      expect(regles(yml)).toContain("secret-transforme");
    });

    it("5 rouge. le || d'une expression ${{ }} ne coupe pas la commande", () => {
      const yml = `${ENTETE}      - run: echo "\${{ secrets.A || secrets.B }}" | base64\n`;
      expect(regles(yml)).toContain("secret-transforme");
      const et = `${ENTETE}      - run: echo "\${{ secrets.A && secrets.B }}" | cut -c1-4\n`;
      expect(regles(et)).toContain("secret-transforme");
    });

    it("5 rouge. then, do, else, { et ( en tête de morceau n'abritent pas la commande", () => {
      const env = `      - env:\n          JETON: \${{ secrets.JETON }}\n`;
      for (const corps of [
        'if true; then echo "$JETON" | base64; fi',
        'for i in 1; do echo "$JETON" | cut -c1-4; done',
        'if false; then true; else echo "$JETON" | base64; fi',
        '{ echo "$JETON" | base64; }',
        '(echo "$JETON" | base64)',
      ])
        expect(regles(`${ENTETE}${env}        run: ${corps}\n`), corps).toContain(
          "secret-transforme",
        );
    });

    it("5 vert. un secret simplement passé en variable n'est pas transformé", () => {
      const ok = `${ENTETE}      - env:\n          JETON: \${{ secrets.JETON }}\n        run: curl -H "Authorization: Bearer $JETON" https://example.invalid\n`;
      expect(regles(ok)).toEqual([]);
    });

    const SOMMAIRE = '"$GITHUB_STEP_SUMMARY"';
    const run = (corps: string) => `${ENTETE}      - run: |\n${corps}`;
    const ligne = (c: string) => `          ${c}\n`;

    it("1a ter. groupe { ... } >> résumé, sur plusieurs lignes", () => {
      const groupe = run(
        ligne("{") +
          ligne('  echo "### export"') +
          ligne("  cat gsc-export.csv") +
          ligne(`} >> ${SOMMAIRE}`),
      );
      expect(regles(groupe)).toContain("fuite-resume-ou-artefact");
      const tube = run(
        ligne("{") + ligne("  head -5 prospects.csv") + ligne(`} | tee -a ${SOMMAIRE}`),
      );
      expect(regles(tube)).toContain("fuite-resume-ou-artefact");
      const vert = run(
        ligne("{") +
          ligne('  echo "Sauvegardes (galerie-textes-images) : 3"') +
          ligne('  echo "GSC : $(wc -l < gsc.csv) lignes"') +
          ligne(`} >> ${SOMMAIRE}`),
      );
      expect(regles(vert)).toEqual([]);
    });

    it("1a quater. head, tail, sed ou un script vers le résumé", () => {
      for (const c of [
        `head -20 gsc-export.csv >> ${SOMMAIRE}`,
        `tail -n 3 bing-clics.csv | tee -a ${SOMMAIRE}`,
        `sed -n 1,5p prospects.csv >> ${SOMMAIRE}`,
        `node scripts/perf/gsc-resume.mjs >> ${SOMMAIRE}`,
        `python3 scripts/bing-resume.py | tee -a ${SOMMAIRE}`,
        `./scripts/prospects-resume.sh >> ${SOMMAIRE}`,
        `echo "$(head -3 gsc-export.csv)" >> ${SOMMAIRE}`,
      ])
        expect(regles(run(ligne(c))), c).toContain("fuite-resume-ou-artefact");
    });

    it("1a vert. un compte par wc ou un texte fixe vers le résumé ne fuit pas", () => {
      for (const c of [
        `echo "lignes : $(wc -l < gsc-export.csv)" >> ${SOMMAIRE}`,
        `echo "lignes : $(( $(wc -l < gsc-export.csv) - 1 ))" >> ${SOMMAIRE}`,
        `echo "n=$(cat prospects.csv | wc -l)" >> ${SOMMAIRE}`,
        `wc -l gsc-export.csv >> ${SOMMAIRE}`,
        `echo "### GSC — export OK (\\\`GSC_OAUTH_*\\\`)" >> ${SOMMAIRE}`,
      ])
        expect(regles(run(ligne(c))), c).toEqual([]);
    });

    it("1a rouge. un tube qui finit par wc ne cache pas ce qui passe par le résumé", () => {
      expect(regles(run(ligne(`cat gsc-export.csv | tee -a ${SOMMAIRE} | wc -l`)))).toContain(
        "fuite-resume-ou-artefact",
      );
    });

    it("1b rouge. « chiffré » se juge sur l'extension, pas sur un titre ni un commentaire", () => {
      const artefact = (nom: string, chemin: string, titre = "x") =>
        `${ENTETE}      - name: ${titre}\n        uses: actions/upload-artifact@v7\n        with:\n          name: ${nom}\n          path: ${chemin}\n`;
      expect(regles(artefact("export", "gsc.csv", "Publier l'artefact chiffré"))).toContain(
        "fuite-resume-ou-artefact",
      );
      expect(regles(artefact("gsc-chiffre", "gsc.csv"))).toContain("fuite-resume-ou-artefact");
      expect(regles(artefact("export", "gsc.csv # .gpg"))).toContain("fuite-resume-ou-artefact");
      expect(regles(artefact("export", "gsc.csv.gz"))).toContain("fuite-resume-ou-artefact");
      expect(regles(artefact("gsc-export", "gsc.csv.age"))).toEqual([]);
      expect(regles(artefact("gsc-export", "upload/*.enc"))).toEqual([]);
    });

    describe("1b. un dossier n'est accepté que par un garde antérieur du même job", () => {
      const GARDE = (dossier: string, extra = "") =>
        `      - name: Garde\n${extra}        run: |\n          intrus=$(find ${dossier} -mindepth 1 \\( ! -type f -o ! -name '*.enc' \\) | wc -l)\n          if [ "$intrus" -ne 0 ]; then exit 1; fi\n`;
      const PUBLIER = (dossier: string) =>
        `      - name: Publier l'artefact chiffré\n        uses: actions/upload-artifact@v7\n        with:\n          name: gsc-export\n          path: ${dossier}\n`;

      it("vert : garde sur le même dossier, avant l'envoi", () => {
        expect(regles(`${ENTETE}${GARDE("upload")}${PUBLIER("upload/")}`)).toEqual([]);
      });

      it("rouge : pas de garde, ou garde sur un autre dossier, ou garde après l'envoi", () => {
        expect(regles(`${ENTETE}${PUBLIER("upload/")}`)).toContain("fuite-resume-ou-artefact");
        expect(regles(`${ENTETE}${GARDE("autre")}${PUBLIER("upload/")}`)).toContain(
          "fuite-resume-ou-artefact",
        );
        expect(regles(`${ENTETE}${PUBLIER("upload/")}${GARDE("upload")}`)).toContain(
          "fuite-resume-ou-artefact",
        );
      });

      it("rouge : garde qui ne fait pas échouer, ou muet (continue-on-error)", () => {
        const sansSortie = GARDE("upload").replace("exit 1", "true");
        expect(regles(`${ENTETE}${sansSortie}${PUBLIER("upload/")}`)).toContain(
          "fuite-resume-ou-artefact",
        );
        const muet = GARDE("upload", "        continue-on-error: true\n");
        expect(regles(`${ENTETE}${muet}${PUBLIER("upload/")}`)).toContain(
          "fuite-resume-ou-artefact",
        );
      });

      it("rouge : garde d'un autre job", () => {
        const autre = `${ENTETE}${GARDE("upload")}  k:\n    runs-on: ubuntu-latest\n    steps:\n${PUBLIER("upload/")}`;
        expect(regles(autre)).toContain("fuite-resume-ou-artefact");
      });
    });

    it("5 rouge. substitution $(echo … | base64) et toJSON(secrets)", () => {
      const env = `      - env:\n          JETON: \${{ secrets.JETON }}\n`;
      expect(regles(`${ENTETE}${env}        run: x=$(echo "$JETON" | base64)\n`)).toContain(
        "secret-transforme",
      );
      expect(
        regles(`${ENTETE}      - run: x=$(echo "\${{ secrets.JETON }}" | base64)\n`),
      ).toContain("secret-transforme");
      expect(regles(`${ENTETE}${env}        run: echo \`echo "$JETON" | cut -c1-4\`\n`)).toContain(
        "secret-transforme",
      );
      expect(
        regles(
          `${ENTETE}      - env:\n          TOUT: \${{ toJSON(secrets) }}\n        run: true\n`,
        ),
      ).toContain("secret-transforme");
      expect(regles(`${ENTETE}      - run: echo '\${{ toJSON(secrets.X) }}'\n`)).toContain(
        "secret-transforme",
      );
    });

    it("4 vert. $10 et $12 d'awk ou de sed ne sont pas des montants, $500 en est un", () => {
      expect(regles(run(ligne(`awk '{ print $10, $12 }' sortie.txt`)))).toEqual([]);
      expect(regles(run(ligne(`sed -E 's/(a)/$10/' sortie.txt`)))).toEqual([]);
      expect(
        regles(run(ligne(`awk '`) + ligne(`  { print $10 }`) + ligne(`' sortie.txt`))),
      ).toEqual([]);
      expect(regles(run(ligne('echo "plafond $500"')))).toContain("montant-en-dollars");
      expect(regles(run(ligne(`awk '{ print $10 }' x; echo "coût $999"`)))).toEqual([]);
    });

    it("un commentaire ne déclenche rien", () => {
      expect(
        regles(`${ENTETE}      # cat gsc.csv >> $GITHUB_STEP_SUMMARY ; 1 $\n      - run: true\n`),
      ).toEqual([]);
    });
  });
});
