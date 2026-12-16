// P-bing-1 : le workflow de diagnostic de la clé IndexNow compare des empreintes et ne sort JAMAIS la clé.
// Ce test lit le workflow (garde de forme) PUIS exécute son vrai script avec un `curl` factice, une clé
// fictive et un faux dossier public : ni la sortie, ni le résumé ne doivent contenir la clé.
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CHEMIN = ".github/workflows/diagnostic-cle-indexnow.yml";
const yml = readFileSync(CHEMIN, "utf8");

function script(): string {
  const m = yml.match(/^ {8}run: \|\n((?: {10}.*\n|\n)+)/m);
  if (!m) throw new Error("script du workflow introuvable");
  return m[1]!.replace(/^ {10}/gm, "");
}

describe("diagnostic-cle-indexnow.yml : forme", () => {
  it("lancement manuel seulement, lecture seule, aucun SSH", () => {
    expect(yml).toMatch(/^on:\n {2}workflow_dispatch:\s*\n/m);
    expect(yml).not.toMatch(/^\s+(schedule|push|pull_request):/m);
    expect(yml).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(yml.match(/^\s*permissions:/gm)?.length).toBe(1);
    const sansCommentaires = yml
      .split("\n")
      .filter((l) => !l.trim().startsWith("#"))
      .join("\n");
    expect(sansCommentaires).not.toMatch(/\bssh\b|HETZNER|\bscp\b/i);
  });
  it("ni trace shell, ni affichage de l'environnement", () => {
    const s = script();
    expect(s).not.toMatch(/set\s+-[a-z]*x/);
    expect(s).not.toMatch(/\bprintenv\b|(^|[;&|]\s*)env\b|\bdeclare -p\b|\bexport -p\b/m);
    expect(s).not.toMatch(/curl[^\n]*(-v\b|--verbose|--trace)/);
  });
  it("la première commande masque la clé", () => {
    const premiere = script()
      .split("\n")
      .find((l) => l.trim() !== "" && !l.trim().startsWith("#"));
    expect(premiere).toBe('echo "::add-mask::${INDEXNOW_KEY}"');
  });
  it("aucun echo/printf de la clé hors masque et tube vers le calcul d'empreinte", () => {
    const fautes = script()
      .split("\n")
      .filter((l) => /\$\{?INDEXNOW_KEY\b/.test(l) && /\b(echo|printf)\b/.test(l))
      .filter((l) => !/^echo "::add-mask::\$\{INDEXNOW_KEY\}"$/.test(l.trim()))
      .filter((l) => !/printf '%s' "\$INDEXNOW_KEY" \| (bash "\$EMP"|bash scripts\/seo)/.test(l));
    expect(fautes).toEqual([]);
  });
  it("le secret n'est passé que par l'environnement de l'étape", () => {
    expect(yml.match(/secrets\.INDEXNOW_KEY/g)?.length).toBe(1);
    expect(yml).toMatch(/env:\n\s+INDEXNOW_KEY: \$\{\{ secrets\.INDEXNOW_KEY \}\}/);
  });
});

const CLE = "cle-fictive-9f8e7d6c5b4a3210";
const AUTRE = "autre-cle-fictive-00112233";

/** Exécute le vrai script avec un curl factice. `reponses` : code HTTP par motif d'URL. */
function lancer(opts: {
  nomFichier: string;
  contenuFichier: string;
  cleApi: string;
  codeCle: string;
  codesPost: { indexnow: string; bing: string };
  corpsErreur?: string;
  /** Fichiers de clé supplémentaires dans public/ (ambiguïté : plusieurs candidats). */
  autresFichiers?: string[];
}) {
  const racine = mkdtempSync(join(tmpdir(), "diag-indexnow-"));
  mkdirSync(join(racine, "public"));
  mkdirSync(join(racine, "scripts/seo"), { recursive: true });
  mkdirSync(join(racine, "bin"));
  copyFileSync("scripts/seo/empreinte-cle.sh", join(racine, "scripts/seo/empreinte-cle.sh"));
  writeFileSync(join(racine, "public", `${opts.nomFichier}.txt`), opts.contenuFichier);
  for (const n of opts.autresFichiers ?? []) writeFileSync(join(racine, "public", `${n}.txt`), n);
  writeFileSync(join(racine, "public", "robots.txt"), "User-agent: *\n");
  const curl = `#!/usr/bin/env bash
sortie=""; ecrire=""; url=""
while [ $# -gt 0 ]; do
  case "$1" in
    -o) sortie="$2"; shift 2;;
    -w) ecrire="$2"; shift 2;;
    -m|-H|--data-binary) shift 2;;
    -s|-S|-L|-f) shift;;
    http*) url="$1"; shift;;
    *) shift;;
  esac
done
code=200; corps=""; type="text/plain; charset=utf-8"
case "$url" in
  */api/indexnow/key) corps="${opts.cleApi}";;
  https://axion-ia.com/*.txt) code=${opts.codeCle}; corps="${opts.cleApi}";;
  https://api.indexnow.org/*) code=${opts.codesPost.indexnow}; corps='${opts.corpsErreur ?? "{}"}'; type="application/json";;
  https://www.bing.com/*) code=${opts.codesPost.bing}; corps='{}'; type="application/json";;
esac
[ -n "$sortie" ] && [ "$sortie" != "/dev/null" ] && printf '%s' "$corps" > "$sortie"
case "$ecrire" in
  *content_type*) printf '%s %s' "$code" "$type";;
  *) printf '%s' "$code";;
esac
`;
  writeFileSync(join(racine, "bin/curl"), curl);
  chmodSync(join(racine, "bin/curl"), 0o755);
  writeFileSync(join(racine, "script.sh"), script());
  const resume = join(racine, "resume.md");
  writeFileSync(resume, "");
  const env: NodeJS.ProcessEnv = {
    PATH: `${join(racine, "bin")}:${process.env["PATH"] ?? ""}`,
    INDEXNOW_KEY: CLE,
    GITHUB_STEP_SUMMARY: resume,
    RUNNER_TEMP: racine,
    HOME: racine,
    NODE_ENV: "test",
  };
  const r = spawnSync("bash", ["script.sh"], { cwd: racine, encoding: "utf8", env });
  // Les commandes `::add-mask::` sont consommées par le runner GitHub, qui n'affiche jamais la valeur.
  const sortie = `${r.stdout}${r.stderr}`
    .split("\n")
    .filter((l) => !l.startsWith("::add-mask::"))
    .join("\n");
  return { sortie, resume: readFileSync(resume, "utf8"), statut: r.status };
}

describe("diagnostic-cle-indexnow.yml : exécution du vrai script (curl factice)", () => {
  it("clé désalignée (fichier statique ≠ secret) → verdict (a), clé jamais écrite", () => {
    const r = lancer({
      nomFichier: AUTRE,
      contenuFichier: AUTRE,
      cleApi: CLE,
      codeCle: "404",
      codesPost: { indexnow: "403", bing: "403" },
    });
    expect(r.resume).toContain("R23");
    for (const texte of [r.sortie, r.resume]) {
      expect(texte).not.toContain(CLE);
      expect(texte).not.toContain(AUTRE);
    }
  });

  it("tout aligné, Microsoft 403 partout → verdict (b) : ticket", () => {
    const r = lancer({
      nomFichier: CLE,
      contenuFichier: CLE,
      cleApi: CLE,
      codeCle: "200",
      codesPost: { indexnow: "403", bing: "403" },
      corpsErreur: '{"errorCode":"UserForbiddedToAccessSite"}',
    });
    expect(r.resume).toMatch(/ticket/i);
    expect(r.resume).toContain("UserForbiddedToAccessSite");
    expect(r.resume).not.toContain(CLE);
    expect(r.sortie).not.toContain(CLE);
  });

  it("Bing direct accepte, api.indexnow.org refuse → verdict (c) : Bing en tête (P-bing-2)", () => {
    const r = lancer({
      nomFichier: CLE,
      contenuFichier: CLE,
      cleApi: CLE,
      codeCle: "200",
      codesPost: { indexnow: "403", bing: "202" },
    });
    expect(r.resume).toContain("P-bing-2");
    expect(r.resume).not.toContain(CLE);
  });

  it("la ligne du verdict est AUSSI écrite dans le journal du run (stdout), sans clé ni empreinte", () => {
    const r = lancer({
      nomFichier: CLE,
      contenuFichier: CLE,
      cleApi: CLE,
      codeCle: "200",
      codesPost: { indexnow: "403", bing: "202" },
    });
    const ligne = r.sortie.split("\n").find((l) => l.startsWith("Verdict"));
    expect(ligne).toContain("P-bing-2");
    expect(ligne).not.toContain(CLE);
    // Le journal n'ajoute aucune empreinte : ni E1 à E5, ni valeur hexadécimale de 12 caractères.
    expect(r.sortie).not.toMatch(/\b[0-9a-f]{12}\b/);
  });

  it("adresse de clé injoignable (HTTP 000) → « non concluant », jamais la rotation", () => {
    const r = lancer({
      nomFichier: CLE,
      contenuFichier: CLE,
      cleApi: CLE,
      codeCle: "000",
      codesPost: { indexnow: "200", bing: "200" },
    });
    expect(r.resume).toMatch(/non concluant/i);
    expect(r.resume).not.toMatch(/appliquer R23/);
    expect(r.sortie).not.toMatch(/appliquer R23/);
  });

  it("plusieurs fichiers candidats (E2 = « - ») → « non concluant », jamais la rotation", () => {
    const r = lancer({
      nomFichier: CLE,
      contenuFichier: CLE,
      cleApi: CLE,
      codeCle: "200",
      codesPost: { indexnow: "200", bing: "200" },
      autresFichiers: ["autre-fichier-12345678"],
    });
    expect(r.resume).toMatch(/non concluant/i);
    expect(r.resume).not.toMatch(/appliquer R23/);
  });

  it("aucun fichier candidat dans public/ (E2 = « - », C1 = 200) → « non concluant », jamais la rotation", () => {
    const r = lancer({
      nomFichier: "lisez-moi",
      contenuFichier: "texte",
      cleApi: CLE,
      codeCle: "200",
      codesPost: { indexnow: "200", bing: "200" },
    });
    expect(r.resume).toMatch(/non concluant/i);
    expect(r.resume).not.toMatch(/appliquer R23/);
    expect(r.sortie).not.toMatch(/appliquer R23/);
  });

  it("le résumé donne les empreintes (12 caractères) et jamais le nom du fichier de clé", () => {
    const e = execFileSync("bash", ["scripts/seo/empreinte-cle.sh"], {
      input: CLE,
      encoding: "utf8",
    }).trim();
    const r = lancer({
      nomFichier: CLE,
      contenuFichier: `${CLE}\n`,
      cleApi: CLE,
      codeCle: "200",
      codesPost: { indexnow: "200", bing: "200" },
    });
    expect(r.resume).toContain(e);
    expect(r.resume).toMatch(/saut de ligne/i);
    expect(r.resume).toContain("fichier de clé du dossier public");
  });
});
