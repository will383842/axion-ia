/**
 * Un fichier d'essais qu'aucune configuration ne ramasse ne rougit jamais : personne ne le voit
 * (30/12/2026 : douze essais d'intégration et un essai du délai d'accès, jamais joués).
 * Cette garde lit les motifs dans les configurations elles-mêmes, sans les exécuter.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

/** Essais d'intégration volontairement hors passage automatique (nuit et CI ne prennent que `.spec.ts`). */
const HORS_PASSAGE: Readonly<Record<string, string>> = {
  "tests/integration/chatbot/real-llm.test.ts": "clés payantes d'un modèle : à la main",
  "tests/integration/chatbot/reembed-openai.test.ts": "clé payante d'embeddings : à la main",
  "tests/integration/chatbot/tool-calling.test.ts": "clé payante d'un modèle : à la main",
  "tests/integration/chatbot/capture-transcripts.test.ts": "écrit un document d'audit : à la main",
  "tests/integration/chatbot/lead-concurrence.test.ts":
    "défaut connu : deux envois simultanés d'un lead chatbot",
  "tests/integration/contact-double-envoi.test.ts":
    "défaut connu : double envoi du formulaire de contact",
};

const lire = (f: string) => readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "");

/** Motif de fichiers (`**`, `*`, `{a,b}`) vers expression régulière. */
function motif(glob: string): RegExp {
  const source = glob
    .split(/(\*\*\/|\*\*|\*|\{[^}]*\})/)
    .map((p) => {
      if (p === "**/") return "(?:.*/)?";
      if (p === "**") return ".*";
      if (p === "*") return "[^/]*";
      if (p.startsWith("{")) return `(?:${p.slice(1, -1).split(",").join("|")})`;
      return p.replace(/[.+^$()|[\]\\?]/g, "\\$&");
    })
    .join("");
  return new RegExp(`^${source}$`);
}

/** Chaînes du premier tableau `cle: [...]` qui suit `apres`. */
function liste(source: string, cle: string, apres = ""): string[] {
  const bloc = new RegExp(`${cle}:\\s*\\[([\\s\\S]*?)\\]`).exec(
    source.slice(source.indexOf(apres)),
  );
  return [...(bloc?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
}

function ramasseurVitest(fichier: string): (f: string) => boolean {
  const source = lire(fichier);
  const inclus = liste(source, "include", "test:").map(motif);
  const exclus = liste(source, "exclude", "test:").map(motif);
  return (f) => inclus.some((r) => r.test(f)) && !exclus.some((r) => r.test(f));
}

function ramasseurPlaywright(fichier: string): (f: string) => boolean {
  const source = lire(fichier);
  const dossier = /testDir:\s*"\.\/([^"]+)"/.exec(source)![1]!;
  const match = /testMatch:\s*"([^"]+)"/.exec(source)?.[1];
  const inclus = match ? motif(match) : /\.(spec|test)\.[cm]?[jt]sx?$/;
  const ignores = liste(source, "testIgnore").map(motif);
  return (f) =>
    f.startsWith(`${dossier}/`) &&
    inclus.test(f.slice(dossier.length + 1)) &&
    !ignores.some((r) => r.test(f));
}

const suivis = execFileSync("git", ["ls-files"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  .split("\n")
  .filter((f) => /\.(spec|test)\.[cm]?[jt]sx?$/.test(f));

const ramasseurs = [
  ramasseurVitest("vitest.config.ts"),
  ramasseurVitest("vitest.integration.config.ts"),
  ...[
    "playwright.config.ts",
    "playwright.bac-a-sable.config.ts",
    "playwright.prod.config.ts",
    "playwright.recette.config.ts",
  ].map(ramasseurPlaywright),
];

const oublies = (fichiers: readonly string[]) =>
  fichiers.filter((f) => !ramasseurs.some((ramasse) => ramasse(f)));

describe("aucun fichier d'essais oublié", () => {
  it("la garde voit un fichier oublié", () => {
    const faux = ["tests/ailleurs/x.spec.ts", "outils/y.test.mjs"];
    expect(oublies([...faux, "src/lib/z.test.ts", "tests/e2e/a.spec.ts"])).toEqual(faux);
  });

  it("chaque fichier d'essais est ramassé par au moins une configuration", () => {
    expect(suivis.length).toBeGreaterThan(1000);
    expect(oublies(suivis)).toEqual([]);
  });

  it("chaque essai d'intégration est un `.spec.ts`, ou une exception nommée et motivée", () => {
    const jamaisJoues = suivis.filter(
      (f) => f.startsWith("tests/integration/") && !f.endsWith(".spec.ts"),
    );
    expect(jamaisJoues.sort()).toEqual(Object.keys(HORS_PASSAGE).sort());
  });
});
