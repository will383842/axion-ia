// Lot 1 du solde SEO (25/12/2026) : lire l'état réel des réglages SEO et poser leurs clés sans passer
// par Coolify. Dépôt PUBLIC : on exécute le vrai shell et le vrai filtre jq des workflows sur de
// fausses réponses, et aucune valeur de clé, même partielle, même en erreur, ne doit ressortir.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const lire = (nom: string) => readFileSync(`.github/workflows/${nom}.yml`, "utf8");
const lecteur = lire("coolify-lire-drapeaux");
const poser = lire("coolify-poser-variable");
const drapeau = lire("coolify-drapeau");

const lisibles = JSON.parse(lecteur.match(/cles='(\[[^\n]*\])'/)![1]!) as string[];
const secrets = JSON.parse(lecteur.match(/(\[[^\n]*\]) as \$secrets/)![1]!) as string[];
const drapeauxPosables = [...drapeau.matchAll(/^ {10}- "([A-Z][A-Z0-9_]+)"$/gm)].map((m) => m[1]!);
const clesPosables = [...poser.matchAll(/^ {10}- ([A-Z][A-Z0-9_]+)$/gm)].map((m) => m[1]!);

// Familles posables qui ne relèvent PAS du SEO. Un nouveau nom hors de ces familles doit être lisible.
const HORS_SEO =
  /^(RESERVATION_|EN_LOCALE_|DOSSIER_|ENREGISTREMENT_VISIO_|QUESTIONNAIRE_|RAPPORT_AVANT_AUDIT_|TELEGRAM_|CRM_|REPONSES_|OPPOSITIONS_|GUIDES_|PAGE_GUIDE_|CONFIRMATIONS_|CAS_|CONTENT_(EQUIPE|PLAN|GEN|CHAINE)_|CONTENT_PLAN_365$|CONTACTS_|EMAILS_NON_RANGES_|SONDE_LIVRAISON_)/;
const CLES_SEO =
  /^(CLOUDFLARE_|GSC_|INDEXING_|PANEL_GEO_|PLAUSIBLE_|CLARITY_|SENTRY_|SEO_|GOOGLE_|BING_)/;

const SECRETS_LUS = [
  "PLAUSIBLE_API_KEY",
  "PLAUSIBLE_SITE_ID",
  "PLAUSIBLE_GOALS",
  "SENTRY_READ_TOKEN",
  "CLARITY_EXPORT_TOKEN",
  "GSC_SA_JSON",
  "GOOGLE_PSI_API_KEY",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_ZONE_ID",
  "CLOUDFLARE_ANALYTICS_TOKEN",
];
const WORKER_SEULEMENT = [
  "PLAUSIBLE_GOALS",
  "PLAUSIBLE_GOAL_CONVERSION",
  "PLAUSIBLE_GOAL_RESERVATION",
  "PLAUSIBLE_GOAL_FORMULAIRE",
  "CLARITY_EXPORT_TOKEN",
  "CLOUDFLARE_ANALYTICS_TOKEN",
  "CLOUDFLARE_LECTURE_TOKEN",
  "GSC_BOITE_ZOHO_CLIENT_ID",
  "GSC_BOITE_ZOHO_CLIENT_SECRET",
  "GSC_BOITE_ZOHO_REFRESH_TOKEN",
  "GSC_BOITE_ZOHO_ACCOUNT_ID",
];
// Lues par la console (visites venues des IA) et par le worker (sources du site).
// SENTRY_READ_TOKEN et SENTRY_ORG_SLUG : la console et la tâche `sources-site` du worker le lisent (`sources-site/sentry.ts`).
const SITE_ET_WORKER = [
  "PLAUSIBLE_API_KEY",
  "PLAUSIBLE_SITE_ID",
  "SENTRY_READ_TOKEN",
  "SENTRY_ORG_SLUG",
];
const NOUVELLES_CLES = [...WORKER_SEULEMENT, ...SITE_ET_WORKER];

function script(source: string, etape: string): string {
  const debut = source.indexOf(`- name: ${etape}`);
  expect(debut, etape).toBeGreaterThan(-1);
  const run = source.indexOf("        run: |\n", debut);
  const lignes = source.slice(run).split("\n").slice(1);
  const fin = lignes.findIndex((l) => l !== "" && !l.startsWith("          "));
  return lignes
    .slice(0, fin === -1 ? undefined : fin)
    .map((l) => l.slice(10))
    .join("\n");
}

let dossier = "";
beforeAll(() => {
  dossier = mkdtempSync(join(tmpdir(), "reglages-seo-"));
  // Faux curl : note la méthode, l'adresse et le corps, et rend la réponse préparée.
  writeFileSync(
    join(dossier, "curl"),
    `#!/usr/bin/env bash
methode=GET; format=""
while [ $# -gt 0 ]; do
  case "$1" in
    -X) methode="$2"; shift ;;
    -w) format="$2"; shift ;;
    -o) shift ;;
    --data) cp "\${2#@}" "$BAC/corps-envoye.json"; shift ;;
    http*) url="$1" ;;
  esac
  shift
done
echo "$methode $url" >> "$BAC/appels"
if [ "$format" = '%{http_code}' ]; then printf '200'; exit 0; fi
cat "$BAC/reponse.json"
if [ -n "$format" ]; then printf '\\n200'; fi
`,
    { mode: 0o755 },
  );
});
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

function executer(code: string, reponse: string, env: Record<string, string> = {}) {
  writeFileSync(join(dossier, "reponse.json"), reponse);
  writeFileSync(join(dossier, "envs.json"), "[]");
  writeFileSync(join(dossier, "appels"), "");
  writeFileSync(join(dossier, "corps-envoye.json"), "null");
  const r = spawnSync("bash", ["-c", code.replaceAll("/tmp/", `${dossier}/`)], {
    env: {
      PATH: `${dossier}:${process.env["PATH"]}`,
      BAC: dossier,
      COOLIFY_API_TOKEN: "SENTINELLE-JETON",
      COOLIFY_URL: "https://coolify.test",
      COOLIFY_APP_UUID: "site-uuid",
      COOLIFY_WORKER_APP_UUID: "worker-uuid",
      ...env,
    } as never,
    encoding: "utf8",
  });
  return {
    code: r.status,
    sortie: r.stdout + r.stderr,
    appels: readFileSync(join(dossier, "appels"), "utf8"),
    corps: JSON.parse(readFileSync(join(dossier, "corps-envoye.json"), "utf8")) as {
      key: string;
      value: string;
    } | null,
  };
}

describe("lecture : aucune valeur de clé ne sort", () => {
  const code = script(lecteur, "Lire les drapeaux");

  it("les clés demandées sont lues, et traitées comme des secrets", () => {
    for (const k of [...SECRETS_LUS, ...NOUVELLES_CLES]) {
      expect(lisibles, k).toContain(k);
      expect(secrets, k).toContain(k);
    }
  });

  it("aucun doublon, et tout secret du filtre est dans la liste lue", () => {
    expect(new Set(lisibles).size).toBe(lisibles.length);
    expect(secrets.filter((k) => !lisibles.includes(k))).toEqual([]);
  });

  it("toute clé posée par coolify-poser-variable.yml et lue ici est un secret du filtre", () => {
    expect(lisibles.filter((k) => clesPosables.includes(k) && !secrets.includes(k))).toEqual([]);
  });

  it.each(["SENTINELLE-1234", "true", "false", "2026-12-25T00:00:00Z"])(
    "🔴 valeur « %s » : présent / absent seulement, pour tous les secrets",
    (value) => {
      const r = executer(
        code,
        JSON.stringify(secrets.map((key) => ({ key, value, is_preview: false }))),
      );
      expect(r.code).toBe(0);
      for (const k of secrets) {
        const lignes = r.sortie.split("\n").filter((l) => l.startsWith(`${k} = `));
        expect(lignes).toEqual(Array(2).fill(`${k} = présent (valeur non lisible)`));
      }
      expect(r.sortie).not.toContain(value === "true" || value === "false" ? `= ${value}` : value);
    },
  );

  it("un interrupteur n'est jamais rangé parmi les secrets (il serait masqué à tort)", () => {
    expect(secrets.filter((k) => drapeauxPosables.includes(k))).toEqual([]);
  });

  it("seule la valeur de production est lue, jamais celle des aperçus", () => {
    const cle = "BING_RELEVE_ENABLED";
    const preview = { key: cle, value: "false", is_preview: true };
    const production = { key: cle, value: "true", is_preview: false };
    const lignes = (envs: unknown[]) =>
      executer(code, JSON.stringify(envs))
        .sortie.split("\n")
        .filter((l) => l.startsWith(`${cle} = `));
    expect(lignes([preview, production])).toEqual(Array(2).fill(`${cle} = true`));
    expect(lignes([preview])).toEqual(Array(2).fill(`${cle} = absent`));
  });

  it("🔴 aucun nom de la liste ne laisse sortir une valeur libre", () => {
    const r = executer(
      code,
      JSON.stringify(
        lisibles.map((key) => ({ key, value: "SENTINELLE,SENTINELLE", is_preview: false })),
      ),
    );
    expect(r.code).toBe(0);
    expect(r.sortie).not.toContain("SENTINELLE");
  });

  it.each([
    ["pas du JSON", "SENTINELLE{"],
    ["un texte", '"SENTINELLE"'],
    ["un objet d'erreur", '{"message":"SENTINELLE"}'],
    ["une liste de textes", '["SENTINELLE"]'],
    ["vide", ""],
  ])("🔴 réponse illisible (%s) : « réponse illisible », rien d'autre", (_cas, reponse) => {
    const r = executer(code, reponse);
    expect(r.code).toBe(0);
    expect(r.sortie).not.toContain("SENTINELLE");
    expect(r.sortie).not.toContain("jq:");
    expect(r.sortie.match(/\(réponse illisible\)/g)?.length).toBe(2);
  });

  it("n'appelle Coolify qu'en lecture", () => {
    const { appels } = executer(code, "[]");
    expect(appels.trim().split("\n")).toEqual([
      "GET https://coolify.test/api/v1/applications/site-uuid/envs",
      "GET https://coolify.test/api/v1/applications/worker-uuid/envs",
    ]);
  });
});

describe("ce qui se pose se relit", () => {
  it("les listes sont bien lues (garde contre un format qui changerait)", () => {
    expect(drapeauxPosables.length).toBeGreaterThan(150);
    expect(clesPosables.length).toBeGreaterThan(30);
  });
  it("tout interrupteur SEO posable est lisible", () => {
    const attendus = drapeauxPosables.filter((k) => !HORS_SEO.test(k));
    expect(attendus.length).toBeGreaterThan(100);
    expect(attendus.filter((k) => !lisibles.includes(k))).toEqual([]);
  });
  it("toute clé SEO posable est lisible (présent / absent)", () => {
    const attendues = clesPosables.filter((k) => CLES_SEO.test(k));
    expect(attendues.length).toBeGreaterThan(20);
    expect(attendues.filter((k) => !lisibles.includes(k))).toEqual([]);
  });
  it("tout nom lu existe dans le code", () => {
    const r = spawnSync(
      "git",
      ["grep", "-hoE", "\\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\\b", "--", "src", "prisma", "scripts"],
      {
        encoding: "utf8",
        maxBuffer: 256 * 1024 * 1024,
      },
    );
    expect(r.status).toBe(0);
    const connus = new Set(r.stdout.split("\n"));
    expect(lisibles.filter((k) => !connus.has(k))).toEqual([]);
  });
});

// Secret GitHub qui porte la clé : celui du même nom, sauf le jeton Sentry (repli sur le jeton existant).
const secretDe = (cle: string): string =>
  cle === "SENTRY_READ_TOKEN"
    ? "secrets.SENTRY_READ_TOKEN || secrets.SENTRY_AUTH_TOKEN"
    : `secrets.${cle}`;

describe("pose des clés SEO", () => {
  const web = script(poser, "Poser la variable");
  const verifier = script(poser, "Vérifier que la variable est bien là (par son NOM)");
  const worker = script(poser, "Poser sur le worker (si la variable y existe)");
  const VALEUR = "SENTINELLE-abcdef";

  it.each(NOUVELLES_CLES)("%s : liste fermée, une seule fois, secret GitHub prévu", (cle) => {
    expect(clesPosables.filter((k) => k === cle)).toHaveLength(1);
    const attendu = `          ${cle}: \${{ ${secretDe(cle)} }}\n`;
    // Clé réservée au worker : l'étape de contrôle (sans accès à Coolify) et celle du worker, jamais le site.
    expect(poser.split(attendu).length - 1).toBe(2);
    const site = poser.slice(poser.indexOf("- name: Poser la variable"));
    expect(site.slice(0, site.indexOf("- name: Vérifier que")).includes(attendu)).toBe(
      !WORKER_SEULEMENT.includes(cle),
    );
  });

  it.each(WORKER_SEULEMENT)(
    "%s : rien vers le site, créée sur le worker, rien d'affiché",
    (cle) => {
      const env = { CIBLE: cle, CONFIRMER: "OUI", [cle]: VALEUR };
      for (const etape of [web, verifier]) {
        const r = executer(etape, "[]", env);
        expect(r.code).toBe(0);
        expect(r.appels).toBe("");
      }
      const r = executer(worker, "[]", env);
      expect(r.code).toBe(0);
      expect(r.appels).toContain("POST https://coolify.test/api/v1/applications/worker-uuid/envs");
      expect(r.corps).toMatchObject({ key: cle, value: VALEUR });
      expect(r.sortie).not.toMatch(/SENTINELLE|caractères/);
    },
  );

  it.each(SITE_ET_WORKER)("%s : créée sur le site ET sur le worker, rien d'affiché", (cle) => {
    const env = { CIBLE: cle, CONFIRMER: "OUI", [cle]: VALEUR };
    for (const [etape, uuid] of [
      [web, "site-uuid"],
      [worker, "worker-uuid"],
    ] as const) {
      const r = executer(etape, "[]", env);
      expect(r.code).toBe(0);
      expect(r.appels).toContain(`POST https://coolify.test/api/v1/applications/${uuid}/envs`);
      expect(r.corps).toMatchObject({ key: cle, value: VALEUR });
      expect(r.sortie).not.toMatch(/SENTINELLE|caractères/);
    }
  });

  it("la confirmation reste exigée : sans OUI, rien n'est écrit", () => {
    const r = executer(web, "[]", {
      CIBLE: "PLAUSIBLE_API_KEY",
      CONFIRMER: "non",
      PLAUSIBLE_API_KEY: VALEUR,
    });
    expect(r.code).toBe(0);
    expect(r.appels).toBe("");
    expect(r.sortie).toContain("SIMULATION");
    expect(poser.split("inputs.confirmer == 'OUI' }}").length - 1).toBe(2);
  });

  it("secret GitHub absent : refus, aucune écriture", () => {
    for (const cle of NOUVELLES_CLES) {
      const r = executer(worker, "[]", { CIBLE: cle, CONFIRMER: "OUI" });
      expect(r.code, cle).not.toBe(0);
      expect(r.appels).not.toMatch(/POST|PATCH/);
    }
  });
});

describe("garde-fous conservés", () => {
  it("EXTERNAL_LINKS_MONITOR_ENABLED : posable une fois, sur le worker seulement, et lisible", () => {
    const cle = "EXTERNAL_LINKS_MONITOR_ENABLED";
    expect(drapeauxPosables.filter((k) => k === cle)).toHaveLength(1);
    expect(lisibles).toContain(cle);
    const valider = script(drapeau, "Valider la valeur");
    const evenement = join(dossier, "evenement.json");
    const essayer = (cible: string, valeur: string) => {
      writeFileSync(evenement, JSON.stringify({ inputs: { cle, valeur } }));
      return executer(valider, "[]", { CLE: cle, CIBLE: cible, GITHUB_EVENT_PATH: evenement }).code;
    };
    expect(essayer("worker", "true")).toBe(0);
    expect(essayer("worker", "false")).toBe(0);
    expect(essayer("worker", "oui")).not.toBe(0);
    expect(essayer("site", "true")).not.toBe(0);
    expect(essayer("les-deux", "true")).not.toBe(0);
  });

  it("CONTENT_QUALITY_GATE_ENABLED ne devient pas posable par ces workflows", () => {
    expect([...drapeauxPosables, ...clesPosables]).not.toContain("CONTENT_QUALITY_GATE_ENABLED");
  });

  it.each([
    ["lecture", lecteur],
    ["clés", poser],
    ["interrupteurs", drapeau],
  ])("%s : manuel seulement, dépôt en lecture, aucune entrée dans un script", (_nom, source) => {
    expect(source).toMatch(/\non:\n {2}workflow_dispatch:/);
    expect(source).not.toMatch(/^ {2}(schedule|push|pull_request|pull_request_target):/m);
    expect(source).toMatch(/\npermissions:\n {2}contents: read\n\njobs:/);
    expect(source.match(/^\s*permissions:/gm)).toHaveLength(1);
    for (const l of source.split("\n")) {
      if (!/\$\{\{[^}]*(inputs|github\.event)/.test(l)) continue;
      expect(l).toMatch(/^ {8}if: |^ {10}[A-Z_]+: \$\{\{ inputs\.\w+ \}\}$/);
    }
  });
});
