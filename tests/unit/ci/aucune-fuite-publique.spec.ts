/**
 * Aucune fuite publique par les workflows (P-produit-2).
 *
 * Le dépôt est PUBLIC : les journaux, les résumés d'étape et les artefacts d'un run y sont lisibles
 * par tout le monde. Ce test lit tous les fichiers de `.github/workflows` (texte, sans analyseur
 * YAML : aucune dépendance ajoutée) et refuse cinq choses :
 *
 *  1. `GITHUB_STEP_SUMMARY` ou `upload-artifact` alimenté par un fichier GSC / Bing / prospects
 *     non chiffré ;
 *  2. le déclencheur `pull_request_target` ;
 *  3. `workflow_run` sans filtre `branches` ;
 *  4. un montant en dollars écrit en clair ;
 *  5. une transformation d'un secret dans un `run` (base64, cut, etc.), qui contourne le masquage
 *     des journaux.
 *
 * Les exceptions sont NOMMÉES (un fichier, une règle), DATÉES et SANS JOKER. Une exception qui ne
 * sert plus fait échouer le test : elle doit alors être retirée.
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
}

interface Exception {
  readonly fichier: string;
  readonly regle: Regle;
  readonly depuis: string; // AAAA-MM-JJ
  readonly raison: string;
}

/**
 * Exceptions connues. Chacune se retire quand le workflow est corrigé (le test le dit).
 * Ajouter une ligne exige un fichier précis, une règle précise, une date et une raison.
 */
export const EXCEPTIONS: readonly Exception[] = [
  {
    fichier: "galerie-reecriture.yml",
    regle: "fuite-resume-ou-artefact",
    depuis: "2026-12-16",
    raison:
      "à corriger par la session galerie : artefacts de dépense et de propositions, et résumé d'étape alimenté par un tableau, en clair dans un dépôt public",
  },
  {
    fichier: "galerie-textes-images.yml",
    regle: "fuite-resume-ou-artefact",
    depuis: "2026-12-16",
    raison:
      "à corriger par la session galerie : artefacts non chiffrés dérivés de la chaîne galerie",
  },
  {
    fichier: "gsc-search-analytics-weekly.yml",
    regle: "fuite-resume-ou-artefact",
    depuis: "2026-12-16",
    raison:
      "résumé d'étape alimenté par le fichier galerie-gsc-resume.md : à faire relire par la session GSC (n'afficher que des comptes, jamais une ligne)",
  },
  {
    fichier: "calendly-jeton-vers-coolify.yml",
    regle: "secret-transforme",
    depuis: "2026-12-16",
    raison:
      "affiche les premiers octets du jeton (od) pour un diagnostic : à retirer une fois le diagnostic clos",
  },
  {
    fichier: "coolify-cles-anthropic.yml",
    regle: "secret-transforme",
    depuis: "2026-12-16",
    raison:
      "affiche 4 caractères de l'identifiant du worker (sous-chaîne) : à remplacer par un libellé fixe",
  },
];

const RE_SENSIBLE = /(?:\bgsc\b|gsc[-_]|[-_/]gsc|\bbing\b|bing[-_]|[-_/]bing|prospect|\bgalerie-)/i;
const RE_CHIFFRE = /(?:chiffr|\.gpg\b|\.age\b|\.enc\b|encrypt)/i;

/** Retire les lignes entièrement en commentaire (les explications ne sont pas du code). */
function lignesDeCode(texte: string): { n: number; t: string }[] {
  return texte
    .split("\n")
    .map((t, i) => ({ n: i + 1, t }))
    .filter(({ t }) => !t.trim().startsWith("#"));
}

type L = { n: number; t: string };

/** Secrets déclarés dans un bloc `env:` (`NOM: ${{ secrets.X }}`), pour les lignes données. */
function secretsDeclares(lignes: L[]): string[] {
  const noms: string[] = [];
  for (const { t } of lignes) {
    const m =
      /^\s*(?:-\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*:\s*["']?\$\{\{\s*secrets\.[A-Za-z0-9_]+\s*\}\}/.exec(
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
    if (brut !== "" && !/^[|>][+-]?$/.test(brut)) res.push(brut);
    for (const l of bloc.slice(i + 1)) {
      if (l.t.trim() === "") continue;
      if (l.t.length - l.t.trimStart().length <= indent) break;
      res.push(l.t.trim());
    }
  }
  return res;
}

export function analyser(texte: string): Constat[] {
  const lignes = lignesDeCode(texte);
  const constats: Constat[] = [];
  const poser = (regle: Regle, l: { n: number; t: string }) =>
    constats.push({ regle, ligne: l.n, extrait: l.t.trim().slice(0, 120) });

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
  for (const l of lignes) {
    const t = l.t;
    if (
      /(?<![\w$])\d[\d\s.,]*\s?(?:\$|USD\b|dollars?\b)(?![\w{(])/i.test(t) ||
      /(?<![\w$])\$\s?\d+[.,]\d{2}(?!\d)/.test(t) ||
      /(?<![\w$])\$\d{2,}(?![\w])/.test(t) ||
      /[A-Z_]*USD\s*:\s*["']?\d/.test(t)
    ) {
      poser("montant-en-dollars", l);
    }
  }

  // 1 et 5 : par étape.
  const niveaux = secretsWorkflowEtJob(lignes);
  for (const { job, lignes: bloc } of etapes(lignes)) {
    const cmds = commandes(bloc);
    // 1a. résumé d'étape alimenté par un fichier sensible non chiffré.
    for (const c of cmds) {
      // Un `echo` d'un texte fixe ne fuit rien ; un `cat`, un `tee` ou une lecture de fichier, si.
      const alimente = /\bcat\b|\btee\b|<(?!<)|\$\(/.test(c.t);
      if (
        c.t.includes("GITHUB_STEP_SUMMARY") &&
        alimente &&
        RE_SENSIBLE.test(c.t) &&
        !RE_CHIFFRE.test(c.t)
      )
        poser("fuite-resume-ou-artefact", c);
    }
    // 1b. artefact dont le nom ou le chemin est sensible et non chiffré.
    const iUp = bloc.findIndex(({ t }) => /uses:\s*actions\/upload-artifact@/.test(t));
    if (iUp !== -1) {
      const depart = bloc[iUp] as { n: number; t: string };
      // Chaque chemin est jugé SEUL : un chemin chiffré ne blanchit pas les autres.
      const chemins = cheminsArtefact(bloc);
      // Le `name:` de l'artefact (sous `with:`), pas celui de l'étape.
      const nom =
        bloc.slice(iUp).find(({ t }) => /^\s*name\s*:/.test(t))?.t ??
        bloc.find(({ t }) => /^\s+name\s*:/.test(t))?.t ??
        "";
      const fuiteChemin = chemins.some((c) => RE_SENSIBLE.test(c) && !RE_CHIFFRE.test(c));
      const tousChiffres = chemins.length > 0 && chemins.every((c) => RE_CHIFFRE.test(c));
      // Le nom seul (sans chemin sensible) ne fuit que si ni lui, ni le libellé de l'étape ne disent « chiffré ».
      const libelle = bloc.find(({ t }) => /^\s*-\s+name\s*:/.test(t))?.t ?? "";
      const fuiteNom =
        RE_SENSIBLE.test(nom) &&
        !RE_CHIFFRE.test(nom) &&
        !RE_CHIFFRE.test(libelle) &&
        !tousChiffres;
      if (fuiteChemin || fuiteNom) poser("fuite-resume-ou-artefact", depart);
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
        /\$\{\{\s*secrets\./.test(x) ||
        [...secrets].some((nom) => new RegExp(`\\$\\{?${nom}\\b`).test(x));
      if (!cite_(c.t)) continue;
      // La source du flux est le secret lui-même (echo, printf, cat, ici-chaîne), puis un outil de
      // transformation ; ou une sous-chaîne `${NOM:0:4}`. Un secret passé à curl ne compte pas.
      // Une commande se coupe d'abord sur `;`, `&&` et `||`, puis chaque morceau sur `|`.
      const morceaux = c.t
        .replace(/^(?:-\s+)?(?:run\s*:\s*\|?\s*)?/, "")
        .split(/&&|\|\||;/)
        .map((x) => x.trim());
      const outil = /\b(?:base64|cut|xxd|rev|od)\b/;
      const source = (x: string) => /^(?:echo|printf|cat)\b|<<</.test(x);
      const transforme =
        morceaux.some((morceau) => {
          const segments = morceau.split("|").map((x) => x.trim());
          return segments.some(
            (x, i) => cite_(x) && source(x) && segments.slice(i).some((y) => outil.test(y)),
          );
        }) || [...secrets].some((nom) => new RegExp(`\\$\\{${nom}:\\d+(?::\\d+)?\\}`).test(c.t));
      if (transforme) poser("secret-transforme", c);
    }
  }
  return constats;
}

function exceptionAutorisee(fichier: string, regle: Regle): boolean {
  return EXCEPTIONS.some((e) => e.fichier === fichier && e.regle === regle);
}

const fichiers = readdirSync(DOSSIER)
  .filter((f) => /\.ya?ml$/.test(f))
  .sort();

describe("workflows : aucune fuite publique", () => {
  it("il existe des workflows à lire", () => {
    expect(fichiers.length).toBeGreaterThan(10);
  });

  it("aucun workflow ne viole les cinq règles, hors exceptions nommées", () => {
    const fautes: string[] = [];
    for (const f of fichiers) {
      const constats = analyser(readFileSync(path.join(DOSSIER, f), "utf8"));
      for (const c of constats) {
        if (!exceptionAutorisee(f, c.regle))
          fautes.push(`${f}:${c.ligne} [${c.regle}] ${c.extrait}`);
      }
    }
    expect(fautes, fautes.join("\n")).toEqual([]);
  });

  describe("exceptions : nommées, datées, sans joker, toujours utiles", () => {
    it("chaque exception a un fichier existant, une date, une raison, aucun joker", () => {
      for (const e of EXCEPTIONS) {
        expect(e.fichier, e.fichier).not.toMatch(/[*?[\]{}]/);
        expect(e.fichier).toMatch(/^[\w.-]+\.ya?ml$/);
        expect(existsSync(path.join(DOSSIER, e.fichier)), `${e.fichier} n'existe plus`).toBe(true);
        expect(e.depuis).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(e.raison.trim().length).toBeGreaterThan(10);
      }
      const cles = EXCEPTIONS.map((e) => `${e.fichier}|${e.regle}`);
      expect(new Set(cles).size).toBe(cles.length);
    });

    it("une exception qui ne sert plus est à retirer", () => {
      const inutiles = EXCEPTIONS.filter((e) => {
        const constats = analyser(readFileSync(path.join(DOSSIER, e.fichier), "utf8"));
        return !constats.some((c) => c.regle === e.regle);
      }).map((e) => `${e.fichier} [${e.regle}]`);
      expect(inutiles, `exceptions inutiles : ${inutiles.join(", ")}`).toEqual([]);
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

    it("5 vert. un secret simplement passé en variable n'est pas transformé", () => {
      const ok = `${ENTETE}      - env:\n          JETON: \${{ secrets.JETON }}\n        run: curl -H "Authorization: Bearer $JETON" https://example.invalid\n`;
      expect(regles(ok)).toEqual([]);
    });

    it("un commentaire ne déclenche rien", () => {
      expect(
        regles(`${ENTETE}      # cat gsc.csv >> $GITHUB_STEP_SUMMARY ; 1 $\n      - run: true\n`),
      ).toEqual([]);
    });
  });
});
