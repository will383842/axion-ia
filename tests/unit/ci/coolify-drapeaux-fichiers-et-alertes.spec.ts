// Interrupteurs posables par `coolify-drapeau.yml` et lisibles par `coolify-lire-drapeaux.yml` :
// `CV_ANTIVIRUS_OUVERTURE` (site, et worker pour l'import ZIP des kits) et `SECURITE_ALERTES_ENABLED` (site et worker).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const doc = readFileSync("docs/guides-reseau-interrupteurs.md", "utf8");
const exemple = readFileSync(".env.example", "utf8");
const lisibles = JSON.parse(/cles='(\[[^\n]*\])'/.exec(lire)![1]!) as string[];

/** Joue le vrai script de l'étape « Valider la valeur ». */
function valider(cle: string, valeur: string, cible: string, confirmer = "false"): number | null {
  const script = poser
    .split("      - name: Valider la valeur\n")[1]!
    .split("        run: |\n")[1]!
    .split("\n\n      - name:")[0]!
    .replace(/^ {10}/gm, "");
  const dossier = mkdtempSync(path.join(tmpdir(), "drapeau-"));
  const evenement = path.join(dossier, "evenement.json");
  writeFileSync(evenement, JSON.stringify({ inputs: { valeur } }));
  const r = spawnSync("bash", ["-c", script], {
    encoding: "utf8",
    env: {
      NODE_ENV: "test",
      PATH: process.env["PATH"],
      GITHUB_EVENT_PATH: evenement,
      CLE: cle,
      CIBLE: cible,
      CONFIRMER_EXTINCTION: confirmer,
    },
  });
  rmSync(dossier, { recursive: true, force: true });
  return r.status;
}

describe.each([
  { cle: "CV_ANTIVIRUS_OUVERTURE", cible: "site", refusees: ["worker"] },
  { cle: "SECURITE_ALERTES_ENABLED", cible: "les-deux", refusees: ["site", "worker"] },
  { cle: "ANALYSE_ANCIENS_FICHIERS_ENABLED", cible: "worker", refusees: ["site", "les-deux"] },
])("$cle", ({ cle, cible, refusees }) => {
  it("est dans les deux listes fermées, une fois", () => {
    expect(poser.match(new RegExp(`^ {10}- "${cle}"$`, "gm"))).toHaveLength(1);
    expect(lisibles.filter((c) => c === cle)).toHaveLength(1);
  });

  it("accepte true et false, sur sa seule cible", () => {
    expect(valider(cle, "true", cible)).toBe(0);
    expect(valider(cle, "false", cible, "true")).toBe(0);
    for (const autre of refusees) expect(valider(cle, "true", autre), autre).toBe(1);
    for (const valeur of ["essai", "1", "TRUE"])
      expect(valider(cle, valeur, cible), valeur).toBe(1);
  });

  it("est documenté, et vide dans .env.example", () => {
    expect(doc).toContain(`## \`${cle}\``);
    expect(exemple).toMatch(new RegExp(`^${cle}=$`, "m"));
  });
});

it("éteindre SECURITE_ALERTES_ENABLED exige la confirmation, pas l'antivirus", () => {
  expect(valider("SECURITE_ALERTES_ENABLED", "false", "les-deux")).toBe(1);
  expect(valider("SECURITE_ALERTES_ENABLED", "false", "les-deux", "true")).toBe(0);
  expect(valider("SECURITE_ALERTES_ENABLED", "true", "les-deux")).toBe(0);
  expect(valider("CV_ANTIVIRUS_OUVERTURE", "false", "site")).toBe(0);
});

it("l'antivirus se pose aussi sur les deux applications (import ZIP sur le worker)", () => {
  expect(valider("CV_ANTIVIRUS_OUVERTURE", "true", "les-deux")).toBe(0);
});

it("EMAILS_NON_RANGES_ENABLED est lisible aussi", () => {
  expect(lisibles.filter((c) => c === "EMAILS_NON_RANGES_ENABLED")).toHaveLength(1);
});

it("ANTIVIRUS_TAILLE_SURE_MO : deux listes, les deux applications, 1 à 250 ou vide", () => {
  const cle = "ANTIVIRUS_TAILLE_SURE_MO";
  expect(poser.match(new RegExp(`^ {10}- "${cle}"$`, "gm"))).toHaveLength(1);
  expect(lisibles.filter((c) => c === cle)).toHaveLength(1);
  for (const v of ["", "1", "99", "200", "250"]) expect(valider(cle, v, "les-deux"), v).toBe(0);
  for (const v of ["0", "251", "1000", "true", "2,5"])
    expect(valider(cle, v, "les-deux"), v).toBe(1);
  for (const cible of ["site", "worker"]) expect(valider(cle, "200", cible), cible).toBe(1);
  expect(doc).toContain(`## \`${cle}\``);
  expect(exemple.match(new RegExp(`^${cle}=$`, "gm"))).toHaveLength(1);
});
