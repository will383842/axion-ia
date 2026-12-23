/**
 * La CI donne sa liste de fichiers à Vitest par un FICHIER (`LISTE_FICHIERS_DE_TEST`, lu par
 * `vitest.config.ts`), plus par la ligne de commande, limitée à 131 072 octets par le système.
 *
 * Verrouille : les cinq morceaux, lus par ce chemin, lancent chaque fichier de test EXACTEMENT une fois ;
 * une liste vide ou fausse fait échouer au lieu de tout lancer ou de ne rien lancer.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import {
  fichiersDeTest,
  lireRepartition,
  repartir,
} from "../../../scripts/ci/couverture-morceaux.mjs";

const RACINE = process.cwd();
const DOSSIER = mkdtempSync(path.join(tmpdir(), "liste-de-tests-"));
afterAll(() => rmSync(DOSSIER, { recursive: true, force: true }));

function lancerListe(liste: string): string[] {
  return execFileSync(
    process.execPath,
    [path.join(RACINE, "node_modules/vitest/vitest.mjs"), "list", "--filesOnly"],
    {
      cwd: RACINE,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, LISTE_FICHIERS_DE_TEST: liste },
    },
  )
    .split("\n")
    .map((l) => l.trim().split(path.sep).join("/"))
    .filter((l) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(l))
    .sort();
}

function ecrire(nom: string, lignes: string[]): string {
  const chemin = path.join(DOSSIER, nom);
  writeFileSync(chemin, lignes.map((l) => `${l}\n`).join(""));
  return chemin;
}

describe("la liste des fichiers de test lue dans un fichier", () => {
  it("chaque morceau lance exactement sa liste, et les cinq font toute la suite, sans doublon", () => {
    const tous = fichiersDeTest();
    const morceaux = repartir(tous, lireRepartition() as Parameters<typeof repartir>[1]);
    const lances = morceaux.map((m, i) => lancerListe(ecrire(`m${i + 1}.lst`, m)));
    lances.forEach((l, i) => expect(l, `morceau ${i + 1}`).toEqual(morceaux[i]));
    expect(lances.flat().sort()).toEqual([...tous].sort());
  }, 120_000);

  it.each([
    ["vide", [] as string[], /liste vide/],
    ["faite de lignes blanches", ["", "  "], /liste vide/],
    ["citant un fichier absent", ["tests/unit/ci/absent.spec.ts"], /fichiers absents/],
  ])(
    "une liste %s fait échouer",
    (_nom, lignes, motif) => {
      expect(() => lancerListe(ecrire("fausse.lst", lignes))).toThrow(motif);
    },
    60_000,
  );

  it.each(["", "/nulle/part.lst"])(
    "la variable « %s » fait échouer",
    (liste) => {
      expect(() => lancerListe(liste)).toThrow();
    },
    60_000,
  );
});
