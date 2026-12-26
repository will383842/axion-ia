/**
 * Garde : toute clé APPORTEUR_* de la liste fermée de `coolify-drapeau.yml` (celle qu'on peut POSER)
 * est aussi (1) déclarée dans `src/env.ts` et (2) LISIBLE par `coolify-lire-drapeaux.yml`. Un drapeau
 * qu'on sait allumer sans pouvoir relire son état est un drapeau qu'on allume à l'aveugle.
 *
 * Le périmètre est la famille APPORTEUR_* : les autres familles de la liste (SEO, éditorial, guides…)
 * ne sont ni toutes dans env.ts (lues par process.env) ni toutes lisibles ; les y forcer est un autre lot.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const env = readFileSync("src/env.ts", "utf8");

/** Lues par `process.env` dans leur module d'interrupteur, jamais déclarées dans `src/env.ts`. */
const HORS_ENV_TS = [
  "APPORTEUR_ESPACE_V10_ENABLED",
  "APPORTEUR_ESPACE_V10_PILOTES",
  "APPORTEUR_CONSOLE_V10_ENABLED",
  "APPORTEUR_CHANGEMENT_EMAIL_ENABLED",
  "APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED",
];

/** Les options de l'entrée `cle` : lignes `- "CLE"`, jusqu'à l'entrée `valeur`. */
function listeFermee(): string[] {
  const debut = poser.indexOf("        options:");
  const fin = poser.indexOf("      valeur:", debut);
  expect(debut).toBeGreaterThan(-1);
  expect(fin).toBeGreaterThan(debut);
  return [...poser.slice(debut, fin).matchAll(/^\s+- "([A-Z0-9_]+)"/gm)].map((m) => m[1]!);
}

/** Les clés de la liste `cles='[...]'` de la lecture. */
function clesLues(): string[] {
  const m = /cles='(\[[^']*\])'/.exec(lire);
  expect(m).not.toBeNull();
  return JSON.parse(m![1]!) as string[];
}

describe("drapeaux APPORTEUR_* : posables, déclarés, lisibles", () => {
  const apporteur = listeFermee().filter((k) => k.startsWith("APPORTEUR_"));

  it("la liste fermée contient bien des drapeaux APPORTEUR_* (le test ne tourne pas à vide)", () => {
    expect(apporteur).toContain("APPORTEUR_CARTE_VISITE_ENABLED");
    expect(apporteur).toContain("APPORTEUR_SUPPORTS_FICHES_ENABLED");
    expect(apporteur).toContain("APPORTEUR_KIT_RESEAUX_ENABLED");
  });

  it.each(apporteur.filter((k) => !HORS_ENV_TS.includes(k)))("%s figure dans src/env.ts", (cle) => {
    expect(env).toMatch(new RegExp(`\\b${cle}\\b`));
  });

  it.each(apporteur)("%s est lisible par coolify-lire-drapeaux.yml", (cle) => {
    expect(clesLues()).toContain(cle);
  });
});

describe("drapeaux du design V10 de l'espace : lisibles", () => {
  it.each(["APPORTEUR_ESPACE_V10_ENABLED", "APPORTEUR_ESPACE_V10_PILOTES"])(
    "%s est lisible par coolify-lire-drapeaux.yml",
    (cle) => {
      expect(clesLues()).toContain(cle);
    },
  );
});

const PILOTE_1 = "11111111-1111-4111-8111-111111111111";
const PILOTE_2 = "22222222-2222-4222-8222-222222222222";

/** Le script `run: |` d'une étape (indentation retirée). */
function script(source: string, nom: string): string {
  const etape = source.split(`      - name: ${nom}\n`)[1];
  if (!etape) throw new Error(`étape introuvable : ${nom}`);
  return etape
    .split("        run: |\n")[1]!
    .split("\n\n      - name:")[0]!
    .replace(/^ {10}/gm, "");
}

/** Joue un script sous bash, avec un événement workflow_dispatch et un faux `curl` (lecture seule). */
function jouer(
  code: string,
  inputs: Record<string, string>,
  variables: Record<string, string>,
  reponse: unknown = [],
) {
  const dir = mkdtempSync(path.join(tmpdir(), "reglages-"));
  const evenement = path.join(dir, "event.json");
  writeFileSync(evenement, JSON.stringify({ inputs }));
  writeFileSync(path.join(dir, "reponse.json"), JSON.stringify(reponse));
  writeFileSync(path.join(dir, "curl"), `#!/bin/bash\ncat "${dir}/reponse.json"\n`);
  chmodSync(path.join(dir, "curl"), 0o755);
  const r = spawnSync("bash", ["-c", code], {
    env: {
      NODE_ENV: "test",
      PATH: `${dir}:${process.env.PATH}`,
      GITHUB_EVENT_PATH: evenement,
      COOLIFY_API_TOKEN: "jeton",
      COOLIFY_URL: "https://coolify.invalid",
      COOLIFY_APP_UUID: "uuid-site",
      COOLIFY_WORKER_APP_UUID: "uuid-worker",
      ...variables,
    },
    encoding: "utf8",
  });
  rmSync(dir, { recursive: true, force: true });
  return { code: r.status, sortie: `${r.stdout}${r.stderr}` };
}

describe("lecture : réglages des apporteurs ajoutés au lot 6-A", () => {
  it.each([
    "APPORTEUR_CONSOLE_V10_ENABLED",
    "APPORTEUR_CHANGEMENT_EMAIL_ENABLED",
    "APPORTEUR_COMMISSION_TEST_ENABLED",
    "APPORTEUR_PAIEMENT_TELEGRAM_ENABLED",
    "APPORTEUR_PAIEMENT_TELEGRAM_BOUTON_ENABLED",
    "APPORTEUR_ESPACE_DEMARRAGE_ENABLED",
    "APPORTEURS_CONTRAT_2_11",
    "APPORTEURS_CONTRAT_2_12",
    "APPORTEURS_CONTACT_AUTO",
    "APPORTEURS_PURGE_RGPD",
    "APPORTEURS_RESERVATION_SUFFIT",
  ])("%s est lisible, une seule fois", (cle) => {
    expect(clesLues().filter((k) => k === cle)).toHaveLength(1);
  });

  it("les pilotes sont comptés, leurs identifiants jamais affichés", () => {
    const r = jouer(script(lire, "Lire les drapeaux"), {}, {}, [
      {
        key: "APPORTEUR_ESPACE_V10_PILOTES",
        value: ` ${PILOTE_1} ,${PILOTE_2},`,
        is_preview: false,
      },
    ]);
    expect(r.code).toBe(0);
    expect(r.sortie).toContain("APPORTEUR_ESPACE_V10_PILOTES = 2 pilote(s)");
    expect(r.sortie).not.toContain(PILOTE_1);
    expect(r.sortie).not.toContain(PILOTE_2);
  });
});

describe("outil d'allumage : les identifiants des pilotes ne s'impriment pas", () => {
  it("l'état actuel n'en donne que le nombre", () => {
    const r = jouer(
      script(poser, "Lire l'état actuel"),
      {},
      { CLE: "APPORTEUR_ESPACE_V10_PILOTES" },
      [
        {
          key: "APPORTEUR_ESPACE_V10_PILOTES",
          value: `${PILOTE_1},${PILOTE_2}`,
          is_preview: false,
        },
      ],
    );
    expect(r.sortie).toContain("2 pilote(s)");
    expect(r.sortie).not.toContain(PILOTE_1);
  });
});

describe("allumage : espace V10, pilotes, console V10, changement d'adresse", () => {
  const valider = (cle: string, valeur: string, cible: string) =>
    jouer(script(poser, "Valider la valeur"), { valeur }, { CLE: cle, CIBLE: cible });

  it("publication programmée : sur le site ET le worker, jamais d'un seul côté", () => {
    const cle = "APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED";
    for (const cible of ["site", "worker"]) expect(valider(cle, "true", cible).code).toBe(1);
    expect(valider(cle, "true", "les-deux").code).toBe(0);
    expect(valider(cle, "oui", "les-deux").code).toBe(1);
  });

  it.each([
    "APPORTEUR_ESPACE_V10_ENABLED",
    "APPORTEUR_CONSOLE_V10_ENABLED",
    "APPORTEUR_CHANGEMENT_EMAIL_ENABLED",
  ])("%s : posable sur « site » seulement", (cle) => {
    expect(listeFermee()).toContain(cle);
    expect(valider(cle, "true", "site").code).toBe(0);
    expect(valider(cle, "true", "worker").code).toBe(1);
    expect(valider(cle, "true", "les-deux").code).toBe(1);
  });

  it("pilotes : des identifiants de dossiers ou vide, sur « site », jamais repris", () => {
    const cle = "APPORTEUR_ESPACE_V10_PILOTES";
    expect(listeFermee()).toContain(cle);
    expect(valider(cle, `${PILOTE_1},${PILOTE_2}`, "site").code).toBe(0);
    expect(valider(cle, "", "site").code).toBe(0);
    expect(valider(cle, PILOTE_1, "les-deux").code).toBe(1);
    for (const mauvaise of ["true", "personne@exemple.fr", `${PILOTE_1}, ${PILOTE_2}`]) {
      const r = valider(cle, mauvaise, "site");
      expect(r.code).toBe(1);
      expect(r.sortie).not.toContain("personne@exemple.fr");
    }
  });
});

describe("allumer un réglage apporteur exige une confirmation écrite", () => {
  const NOM = "Exiger la confirmation écrite avant d'allumer un réglage apporteur";
  const jouerConfirmation = (cle: string, inputs: Record<string, string>) =>
    jouer(script(poser, NOM), inputs, { CLE: cle });

  it("l'étape précède toute lecture et toute écriture", () => {
    expect(poser.indexOf(NOM)).toBeGreaterThan(-1);
    expect(poser.indexOf(NOM)).toBeLessThan(poser.indexOf("- name: Lire l'état actuel"));
  });

  it.each(listeFermee().filter((k) => /^APPORTEURS?_/.test(k)))("%s", (cle) => {
    const valeur = cle === "APPORTEUR_ESPACE_V10_PILOTES" ? PILOTE_1 : "true";
    expect(jouerConfirmation(cle, { valeur }).code).toBe(1);
    expect(jouerConfirmation(cle, { valeur, confirmation_allumage: "oui" }).code).toBe(1);
    expect(
      jouerConfirmation(cle, { valeur, confirmation_allumage: "ALLUMER AUTRE_CHOSE" }).code,
    ).toBe(1);
    expect(jouerConfirmation(cle, { valeur, confirmation_allumage: `ALLUMER ${cle}` }).code).toBe(
      0,
    );
  });

  it("sans valeur fournie (défaut « true »), la confirmation est exigée aussi", () => {
    expect(jouerConfirmation("APPORTEUR_ESPACE_V10_ENABLED", {}).code).toBe(1);
  });

  it("éteindre, retirer les pilotes ou un autre réglage : aucune confirmation", () => {
    expect(jouerConfirmation("APPORTEUR_ESPACE_V10_ENABLED", { valeur: "false" }).code).toBe(0);
    expect(jouerConfirmation("APPORTEUR_ESPACE_V10_PILOTES", { valeur: "" }).code).toBe(0);
    expect(jouerConfirmation("EN_LOCALE_ENABLED", { valeur: "true" }).code).toBe(0);
  });
});

describe("outil d'allumage : masquage et écriture des pilotes", () => {
  const cle = "APPORTEUR_ESPACE_V10_PILOTES";
  const valeur = `${PILOTE_1},${PILOTE_2}`;

  it("la valeur et chaque identifiant sont masqués dès la première étape", () => {
    const r = jouer(script(poser, "Masquer la valeur"), { cle, valeur }, {});
    expect(r.code).toBe(0);
    for (const v of [valeur, PILOTE_1, PILOTE_2]) expect(r.sortie).toContain(`::add-mask::${v}\n`);
  });

  it("l'écriture n'affiche que le nombre", () => {
    const r = jouer(
      script(poser, "Écrire le drapeau (Production seulement)"),
      { valeur },
      { CLE: cle, CIBLE: "site" },
      200,
    );
    expect(r.code).toBe(0);
    expect(r.sortie).toContain(`${cle}=2 pilote(s)`);
    expect(r.sortie).not.toContain(PILOTE_1);
    expect(r.sortie).not.toContain(PILOTE_2);
  });

  it("pilotes retirés (valeur vide) : la lecture dit 0, pas « non lisible »", () => {
    const r = jouer(script(lire, "Lire les drapeaux"), {}, {}, [
      { key: cle, value: "", is_preview: false },
    ]);
    expect(r.sortie).toContain(`${cle} = 0 pilote(s)`);
  });

  it("un identifiant en majuscules est refusé, sans être repris", () => {
    const majuscules = "ABCDEF12-1111-4111-8111-111111111111";
    const r = jouer(
      script(poser, "Valider la valeur"),
      { valeur: majuscules },
      { CLE: cle, CIBLE: "site" },
    );
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("en minuscules");
    expect(r.sortie).not.toContain(majuscules);
  });
});
