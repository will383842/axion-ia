/**
 * `depot-fonds-supports.yml` : manuel seulement, lecture seule sur le dépôt, aucune entrée libre
 * interpolée ni recopiée au journal, confirmation par empreinte. La validation des entrées est
 * REJOUÉE avec bash, et le script lancé dans le conteneur avec un faux `tsx`.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { lireBrut } from "./_lire-workflow";

const yaml = lireBrut("depot-fonds-supports.yml");
const code = yaml.replace(/^\s*#.*$/gm, "");
const dir = mkdtempSync(path.join(tmpdir(), "depot-fonds-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Le script `run: |` de l'étape nommée. */
function script(nom: string): string {
  const i = yaml.indexOf(`- name: ${nom}\n`);
  expect(i, nom).toBeGreaterThan(-1);
  const lignes: string[] = [];
  for (const l of yaml.slice(yaml.indexOf("run: |\n", i) + 7).split("\n")) {
    if (l.trim() !== "" && !l.startsWith("          ")) break;
    lignes.push(l.slice(10));
  }
  return lignes.join("\n");
}

describe("le fichier YAML", () => {
  it("manuel seulement, contents: read et rien d'autre", () => {
    const on = code.slice(code.indexOf("\non:\n"), code.indexOf("\npermissions:\n"));
    expect([...on.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1])).toEqual(["workflow_dispatch"]);
    expect(code).toMatch(/\npermissions:\n {2}contents: read\n\n/);
    expect(code.match(/permissions:/g)).toHaveLength(1);
  });

  it("seuls les deux choix fermés sont interpolés, jamais dans un script", () => {
    const usages = [...code.matchAll(/\binputs\.(\w+)/g)].map((m) => m[1]!);
    // `.inputs.empreinte` est une lecture jq du fichier de l'événement, pas une interpolation.
    const interpoles = [...code.matchAll(/\$\{\{[^}]*\}\}/g)].flatMap((m) =>
      [...m[0].matchAll(/inputs\.(\w+)/g)].map((x) => x[1]!),
    );
    expect(usages.length).toBeGreaterThan(0);
    expect([...new Set(interpoles)].sort()).toEqual(["choix", "mode"]);
    for (const l of code.split("\n").filter((x) => /\$\{\{[^}]*inputs\./.test(x)))
      expect(l).toMatch(/^\s*(- )?(MODE|CHOIX|name|if): /);
  });

  it("appliquer exige l'empreinte, et la compare avant toute connexion au serveur", () => {
    const verif = code.indexOf("- name: Vérifier l'empreinte lue à l'essai");
    expect(verif).toBeGreaterThan(code.indexOf("controler-fonds.mjs controler"));
    expect(verif).toBeLessThan(code.indexOf("- name: Setup SSH"));
    expect(script("Vérifier l'empreinte lue à l'essai")).toMatch(
      /\[ "\$VUE" = "\$ATTENDUE" \] \|\| .*exit 1/,
    );
  });

  it("clé d'hôte connue d'avance, et aucun réglage ni redémarrage", () => {
    expect(code).toContain("vars.CLE_HOTE_SSH");
    expect(code).not.toMatch(/ssh-keyscan|docker (restart|stop|start)|coolify\.|\/api\/v1\//i);
  });
});

describe("validation des entrées (bash)", () => {
  const bon = {
    commit: "a".repeat(40),
    dossier_flyers: "apporteurs/flyers-a5",
    dossier_catalogue: "apporteurs/catalogue",
    empreinte: "0123456789abcdef",
  };
  const valider = (entrees: Record<string, string>, mode = "appliquer", choix = "tout") => {
    const evenement = path.join(dir, "evenement.json");
    writeFileSync(evenement, JSON.stringify({ inputs: { ...bon, ...entrees } }));
    return spawnSync("bash", ["-c", script("Valider les entrées")], {
      encoding: "utf8",
      env: { ...process.env, GITHUB_EVENT_PATH: evenement, MODE: mode, CHOIX: choix },
    }).status;
  };

  it("accepte des entrées bien formées, et etat sans rien", () => {
    expect(valider({})).toBe(0);
    expect(valider({ commit: "", dossier_flyers: "", empreinte: "" }, "etat")).toBe(0);
    expect(valider({ dossier_catalogue: "" }, "essai", "flyers")).toBe(0);
  });

  it.each<[string, string]>([
    ["commit", "a".repeat(39)],
    ["commit", "main"],
    ["commit", `${"a".repeat(40)}\nx`],
    ["dossier_flyers", "/apporteurs"],
    ["dossier_flyers", "apporteurs/../x"],
    ["dossier_flyers", "a b"],
    ["dossier_flyers", "a$(id)"],
    ["dossier_flyers", "apporteurs\n/etc"],
    ["dossier_catalogue", ""],
    ["empreinte", ""],
    ["empreinte", "0123"],
  ])("refuse %s = %j", (champ, valeur) => {
    expect(valider({ [champ]: valeur })).toBe(1);
  });
});

describe("script lancé dans le conteneur", () => {
  const appels = path.join(dir, "appels.txt");
  const faux = path.join(dir, "tsx");
  writeFileSync(
    faux,
    [
      "#!/bin/sh",
      `echo "$*" >>"${appels}"`,
      'case "$*" in',
      '  *refuse.pdf*) echo "Refusé : format"; echo "https://secret.exemple"; exit 1 ;;',
      '  *casse.pdf*--appliquer*) echo "getaddrinfo https://secret.exemple"; exit 1 ;;',
      "esac",
      'if [ "$#" = 1 ]; then',
      '  echo "flyer-a5             documents-apporteurs/audit-fond.pdf          absent"',
      '  echo "catalogue-2027       documents-apporteurs/catalogue-2027-apporteur-fond.pdf  déposé (1.00 Mo)"',
      '  echo "livret               documents-apporteurs/livret-apporteur.pdf    absent"',
      "fi",
    ].join("\n"),
  );
  chmodSync(faux, 0o755);

  const lancer = (args: string[], manifeste = "") => {
    writeFileSync(appels, "");
    writeFileSync(path.join(dir, "manifeste.txt"), manifeste);
    const r = spawnSync("sh", ["scripts/apporteurs/depot-fonds-conteneur.sh", ...args], {
      encoding: "utf8",
      env: { ...process.env, TSX: faux },
    });
    return {
      code: r.status,
      sortie: r.stdout,
      appels: readFileSync(appels, "utf8").trim().split("\n"),
    };
  };

  it("etat : le choix seulement, clés sans préfixe", () => {
    expect(lancer(["etat", "flyers"]).sortie).toBe("audit-fond.pdf : absent\n");
    const tout = lancer(["etat", "tout"]).sortie;
    expect(tout).toContain("catalogue-2027-apporteur-fond.pdf : déposé (1.00 Mo)");
    expect(tout).not.toContain("livret");
  });

  const manifeste = [
    "flyer-a5 audit audit-fond.pdf",
    "flyer-a5 audit audit-recto.webp --recto",
    "catalogue-2027 c.pdf --imprimeur",
    "",
  ].join("\n");

  it("essai : aucun --appliquer", () => {
    const r = lancer(["essai", dir], manifeste);
    expect(r.code).toBe(0);
    expect(r.appels).toHaveLength(3);
    expect(r.appels.join()).not.toContain("--appliquer");
  });

  it("appliquer : essai de tout, puis dépôt avec les bons arguments", () => {
    const r = lancer(["appliquer", dir], manifeste);
    expect(r.code).toBe(0);
    const s = "scripts/apporteurs/deposer-document-joint.ts";
    expect(r.appels.slice(3)).toEqual([
      `${s} flyer-a5 audit ${dir}/audit-fond.pdf --appliquer`,
      `${s} flyer-a5 audit ${dir}/audit-recto.webp --recto --appliquer`,
      `${s} catalogue-2027 ${dir}/c.pdf --imprimeur --appliquer`,
    ]);
  });

  it("un refus à l'essai : rien n'est déposé, et la sortie brute n'est pas recopiée", () => {
    const r = lancer(["appliquer", dir], `${manifeste}catalogue-2027 refuse.pdf\n`);
    expect(r.code).toBe(1);
    expect(r.appels.join()).not.toContain("--appliquer");
    expect(r.sortie).toContain("refuse.pdf : ÉCHEC\nRefusé : format");
    expect(r.sortie).not.toContain("secret.exemple");
  });

  it("un échec au dépôt : dit fichier par fichier, les suivants passent", () => {
    const r = lancer(["appliquer", dir], `catalogue-2027 casse.pdf\n${manifeste}`);
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("casse.pdf : ÉCHEC");
    expect(r.sortie.split("--- Dépôt")[1]).toContain("c.pdf : OK");
    expect(r.sortie).not.toContain("secret.exemple");
  });
});
