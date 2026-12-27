/**
 * Garde de source : UN SEUL fichier émet les e-mails de l'espace client (ADR 0086, lot L4).
 *
 * Lus dans l'arbre syntaxique (un commentaire ne compte pas), dans tout `src` et `scripts`, tests
 * exclus : les noms des gabarits, les constantes qui les portent, les modules qui les exportent.
 * Seuls les fichiers de `INSCRIPTIONS` et l'`EMETTEUR` peuvent les citer ; seul l'`EMETTEUR` enfile, avec
 * les options de tâche qui ne laissent pas le lien dans Redis (AGENTS.md, « Exception écrite :
 * espace-client-invitation et espace-client-lien »).
 *
 * Limite : un nom reçu d'une variable au moment de l'exécution n'est pas vu.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();

const INSCRIPTIONS: Readonly<Record<string, string>> = {
  "src/lib/email/templates/espace-client-noms.ts": "déclare les noms",
  "src/lib/email/templates/espace-client-acces.tsx": "les deux gabarits",
  "src/lib/email/templates/index.tsx": "registre des rendus",
  "src/server/queue/types.ts": "union des noms",
  "src/server/queue/options-lien-espace-client.ts": "options de tâche",
  "src/server/queue/lib/sanitize-job-data.ts": "masque la charge",
  "src/server/email/outbox-policy.ts": "« part seul » et libellés",
  "src/server/email/tache-espace-client-bloquee.ts":
    "clôt le journal d'une tâche morte par blocage",
  "src/server/email/templates-reglables.ts": "hors du menu des règles",
  "src/server/email/apercu/catalogue.ts": "aperçu de la console",
};

/** Relit l'interrupteur juste avant d'enfiler. */
const EMETTEUR = "src/server/espace-client/acces/liens.ts";
/** Lit les durées annoncées par l'e-mail, dans le module des noms. N'enfile rien. */
const LECTEUR_DES_DUREES = "src/server/espace-client/acces/regles.ts";

const NOM = /^espace-client-(?:invitation|lien)$/;
const PREFIXE_COMPOSE = /^espace-client-$/;
const SYMBOLE = /^(?:NOMS?_ESPACE_CLIENT(?:_\w+)?|OPTIONS_TACHE_LIEN_ESPACE_CLIENT)$/;
const MODULE = /(?:espace-client-noms|espace-client-acces|options-lien-espace-client)$/;
const INDICE = /espace-client-|ESPACE_CLIENT/;
const ENFILE = new Set(["enqueueEmail", "emailsQueue", "sendEmail"]);

/** Ce que `source` cite des gabarits de l'espace client ; et ce qu'elle a pour envoyer. */
function lire(chemin: string, source: string): { cite: string[]; envoie: string[] } {
  const genre = chemin.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const arbre = ts.createSourceFile(chemin, source, ts.ScriptTarget.Latest, false, genre);
  const cite: string[] = [];
  const envoie: string[] = [];
  const visiter = (n: ts.Node): void => {
    if (ts.isStringLiteralLike(n) && (NOM.test(n.text) || MODULE.test(n.text))) cite.push(n.text);
    if (ts.isTemplateHead(n) && PREFIXE_COMPOSE.test(n.text)) cite.push(n.text);
    if (ts.isStringLiteralLike(n) && PREFIXE_COMPOSE.test(n.text)) cite.push(n.text);
    if (ts.isIdentifier(n)) {
      if (SYMBOLE.test(n.text)) cite.push(n.text);
      if (ENFILE.has(n.text)) envoie.push(n.text);
    }
    ts.forEachChild(n, visiter);
  };
  visiter(arbre);
  return { cite, envoie };
}

function fichiers(dossier: string, acc: string[] = []): string[] {
  for (const entree of readdirSync(dossier)) {
    if (["node_modules", "__tests__", "generated"].includes(entree)) continue;
    const chemin = join(dossier, entree);
    if (statSync(chemin).isDirectory()) fichiers(chemin, acc);
    else if (/\.(?:[cm]?[jt]s|tsx)$/.test(entree) && !/\.(?:spec|test)\.\w+$/.test(entree)) {
      acc.push(chemin);
    }
  }
  return acc;
}

describe("espace client : un seul émetteur", () => {
  const tous = [...fichiers(join(RACINE, "src")), ...fichiers(join(RACINE, "scripts"))];
  const lus = tous.flatMap((f) => {
    const source = readFileSync(f, "utf8");
    if (!INDICE.test(source)) return [];
    const chemin = relative(RACINE, f).split(sep).join("/");
    return [{ chemin, ...lire(chemin, source) }];
  });

  it("le balayage a lu le dépôt, et chaque inscription déclarée existe encore", () => {
    expect(tous.length).toBeGreaterThan(1000);
    const citent = lus.filter((l) => l.cite.length > 0).map((l) => l.chemin);
    // Le module d'options ne se cite que par sa propre constante : il en fait partie.
    expect(Object.keys(INSCRIPTIONS).filter((f) => !citent.includes(f))).toEqual([]);
  });

  it("aucun autre fichier ne cite ces gabarits", () => {
    const fautifs = lus
      .filter((l) => l.cite.length > 0 && !(l.chemin in INSCRIPTIONS))
      .filter((l) => l.chemin !== EMETTEUR && l.chemin !== LECTEUR_DES_DUREES)
      .map((l) => `${l.chemin} : ${[...new Set(l.cite)].join(", ")}`);
    expect(
      fautifs,
      "Un second émetteur apparaît : voir AGENTS.md, « Exception écrite : espace-client ».",
    ).toEqual([]);
  });

  it("aucun fichier d'inscription, ni le lecteur des durées, n'envoie d'e-mail", () => {
    const fautifs = lus
      .filter((l) => l.chemin in INSCRIPTIONS || l.chemin === LECTEUR_DES_DUREES)
      .filter((l) => l.envoie.length > 0)
      .map((l) => `${l.chemin} : ${l.envoie.join(", ")}`);
    expect(fautifs).toEqual([]);
  });

  it("l'émetteur relit l'accès, puis enfile une seule fois avec les options de tâche", () => {
    const source = readFileSync(join(RACINE, EMETTEUR), "utf8");
    expect(source.match(/enqueueEmail\(/g)).toHaveLength(1);
    const appel = source.slice(source.indexOf("enqueueEmail("));
    expect(appel.slice(0, appel.indexOf(");"))).toContain("...OPTIONS_TACHE_LIEN_ESPACE_CLIENT");
    expect(source.indexOf("await accesOuvert(membre)")).toBeGreaterThan(0);
    expect(source.indexOf("await accesOuvert(membre)")).toBeLessThan(
      source.indexOf("enqueueEmail("),
    );
    const importeurs = lus
      .filter((l) => l.cite.some((c) => c.endsWith("options-lien-espace-client")))
      .map((l) => l.chemin);
    expect(importeurs).toEqual([EMETTEUR]);
  });

  it("test du test : les formes d'émission sont vues, un commentaire ne l'est pas", () => {
    const cite = (source: string) => lire("x.ts", source).cite.length > 0;
    expect(cite('await enqueueEmail("espace-client-lien", a, "fr", {});')).toBe(true);
    expect(cite("await enqueueEmail(`espace-client-${type}`, a, 'fr', {});")).toBe(true);
    expect(cite('const n = "espace-client-" + type;')).toBe(true);
    expect(cite('import { X } from "@/lib/email/templates/espace-client-noms";')).toBe(true);
    expect(cite("emailsQueue.add(NOM_ESPACE_CLIENT_LIEN, d);")).toBe(true);
    expect(cite('// "espace-client-lien" en commentaire\nconst a = 1;')).toBe(false);
    expect(cite('const page = "/fr/espace-client/acces";')).toBe(false);
  });
});

describe("espace client : aucun repli", () => {
  it("ni le gabarit, ni les noms, ni les options, ni l'émetteur ne posent de `gabaritRepli`", () => {
    for (const f of [...Object.keys(INSCRIPTIONS), EMETTEUR]) {
      const arbre = ts.createSourceFile(
        f,
        readFileSync(join(RACINE, f), "utf8"),
        ts.ScriptTarget.Latest,
        false,
      );
      const vus: string[] = [];
      const visiter = (n: ts.Node): void => {
        if (ts.isIdentifier(n) && n.text === "gabaritRepli") vus.push(f);
        ts.forEachChild(n, visiter);
      };
      visiter(arbre);
      expect(vus).toEqual([]);
    }
  });

  it("l'exception est écrite dans AGENTS.md", () => {
    const regles = readFileSync(join(RACINE, "AGENTS.md"), "utf8").replace(/\s+/g, " ");
    expect(regles).toContain(
      "Exception écrite : `espace-client-invitation` et `espace-client-lien` (ADR 0086, lot L3) n'ont jamais de `gabaritRepli`",
    );
  });
});
