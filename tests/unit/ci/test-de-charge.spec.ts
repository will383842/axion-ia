// Test de charge « pic télé » : il ne doit JAMAIS pouvoir viser un site en ligne, ni porter un secret,
// ni se déclencher tout seul (le serveur de production héberge aussi le staging).
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  lignesParPalier,
  lireReleves,
  rapport,
} from "../../../scripts/ci/rapport-test-de-charge.mjs";
import {
  choisirPage,
  construirePlan,
  lireDuree,
  lireMode,
  lirePaliers,
  PAGES,
  pagesDuMode,
  verifierCible,
} from "../../../scripts/load-test-pic-tele-plan.js";

const lire = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
const sansCommentaires = (yml: string) =>
  yml
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

describe("garde d'adresse du script k6", () => {
  it.each([
    ["http://localhost", "http://localhost"],
    ["http://localhost:3000/", "http://localhost:3000"],
    ["http://127.0.0.1:3000", "http://127.0.0.1:3000"],
    ["https://127.0.0.1", "https://127.0.0.1"],
  ])("accepte %s", (entree, attendu) => {
    expect(verifierCible(entree)).toBe(attendu);
  });

  it.each([
    "https://axion-ia.com",
    "https://staging.axion-ia.com",
    "http://localhost.axion-ia.com",
    "http://127.0.0.1.nip.io",
    "http://localhost@axion-ia.com",
    "http://localhost:3000@axion-ia.com",
    "http://axion-ia.com/localhost",
    "http://axion-ia.com?h=127.0.0.1",
    "http://127.0.0.2",
    "http://0.0.0.0:3000",
    "http://localhost:99999",
    "http://localhost:3000/fr",
    "localhost:3000",
    "",
  ])("refuse %j", (entree) => {
    expect(() => verifierCible(entree)).toThrow(/Cible refusée/);
  });

  it("le script passe la cible par la garde et ne suit aucune redirection", () => {
    const script = lire("scripts/load-test-pic-tele.js");
    expect(script).toContain("const CIBLE = verifierCible(__ENV.CIBLE");
    expect(script.match(/__ENV\.CIBLE/g)).toHaveLength(1);
    expect(script).toMatch(/maxRedirects: 0,/);
    expect(script).not.toMatch(/redirects:\s*[1-9]/);
    expect(script.match(/\bhttp\.(get|post|request|batch)\(/g)).toEqual(["http.get("]);
    expect(script).toContain("http.get(`${CIBLE}${chemin}`");
    expect(script).not.toMatch(/https?:\/\/(?!127\.0\.0\.1)/);
  });
});

describe("plan des paliers", () => {
  it("les pages demandées et leurs parts", () => {
    expect(PAGES.map((p) => p.chemin)).toEqual([
      "/",
      "/fr",
      "/fr/tarifs",
      "/fr/contact",
      "/fr/appel",
      "/fr?fbclid=",
    ]);
    expect(PAGES.reduce((s, p) => s + p.part, 0)).toBe(100);
    expect(pagesDuMode("appel-et-uniques").map((p) => p.cle)).toEqual(["appel", "unique"]);
    expect(choisirPage(PAGES, 0).cle).toBe("racine");
    expect(choisirPage(PAGES, 0.9999).cle).toBe("unique");
  });

  it("refuse des réglages absurdes", () => {
    expect(() => lirePaliers("10,5")).toThrow();
    expect(() => lirePaliers("10,abc")).toThrow();
    expect(() => lireDuree("10")).toThrow();
    // Chaque valeur est permise seule, mais l'ensemble dépasserait le délai du workflow.
    const long = { mode: "tout-serveur", paliers: [10, 25, 50, 100, 200, 400] };
    expect(() => construirePlan({ ...long, dureeS: 600 })).toThrow(/trop long/);
    expect(() => construirePlan({ ...long, dureeS: 60 })).not.toThrow();
    expect(() => lireMode("autre")).toThrow();
  });

  it("chaque palier a ses seuils d'arrêt (p95 2 s, erreurs 1 %) après le précédent", () => {
    const plan = construirePlan({ mode: "tout-serveur", paliers: [10, 50], dureeS: 60 });
    const seuils = plan.thresholds as Record<string, unknown>;
    expect(Object.keys(plan.scenarios)).toEqual(["palier1", "palier2"]);
    expect(seuils["http_req_duration{scenario:palier2}"]).toEqual([
      { threshold: "p(95)<=2000", abortOnFail: true, delayAbortEval: "90s" },
    ]);
    expect(seuils["http_req_failed{scenario:palier1}"]).toEqual([
      { threshold: "rate<=0.01", abortOnFail: true, delayAbortEval: "20s" },
    ]);
  });

  it("en mode « appel-et-uniques », seule la part non cachée des visites arrive au serveur", () => {
    const { scenarios } = construirePlan({ mode: "appel-et-uniques", paliers: [100], dureeS: 60 });
    const palier = (scenarios as Record<string, { timeUnit: string; stages: { target: number }[] }>)
      .palier1!;
    expect(palier.timeUnit).toBe("100s");
    expect(palier.stages[0]!.target).toBe(100 * 35);
  });
});

describe("rapport", () => {
  const metriques = (nom: string, p95: number) => ({
    [`http_reqs{scenario:${nom}}`]: { values: { count: 600 } },
    [`http_req_duration{scenario:${nom}}`]: { values: { med: 50, "p(95)": p95, "p(99)": p95 } },
    [`http_req_failed{scenario:${nom}}`]: { values: { rate: 0 } },
  });
  const resume = {
    mode: "tout-serveur",
    debutMs: 1000,
    dureeTestMs: 95_000,
    fenetres: [10, 25, 50].map((visites, i) => ({
      nom: `palier${i + 1}`,
      visites,
      debutS: i * 70,
      dureeS: 60,
    })),
    metriques: { ...metriques("palier1", 300), ...metriques("palier2", 2500) },
  };
  const releves = lireReleves("2000;150.5%;512MiB / 15GiB\n72000;390%;1.5GiB / 15GiB\nillisible\n");

  it("dit le palier tenu, le palier rompu et ceux qui n'ont pas été joués", () => {
    const lignes = lignesParPalier(resume, releves);
    expect(lignes.map((l: { verdict: string }) => l.verdict)).toEqual([
      "tenu",
      "ROMPU",
      "non joué",
    ]);
    expect(lignes[0]).toMatchObject({ demandesParSeconde: 10, cpuMax: 150.5, memMax: 512 });
    expect(lignes[1]).toMatchObject({ cpuMax: 390, memMax: 1536 });
  });

  it("écrit les limites de la mesure", () => {
    const texte = rapport(resume, releves);
    expect(texte).toContain("Dernier palier tenu : **10 visites/s**");
    expect(texte).toContain("ORDRE DE GRANDEUR");
    expect(texte).toContain("Ni Cloudflare");
  });
});

describe("workflow test-de-charge.yml", () => {
  const yml = sansCommentaires(lire(".github/workflows/test-de-charge.yml"));
  const declencheurs = yml.slice(yml.indexOf("\non:"), yml.indexOf("\npermissions:"));

  it("ne se lance qu'à la main", () => {
    expect(declencheurs.match(/^ {2}\w+:/gm)).toEqual(["  workflow_dispatch:"]);
  });

  it("droits minimaux, bornes et aucun secret", () => {
    expect(yml).toMatch(/^permissions:\n {2}contents: read\n\n/m);
    expect(yml.match(/permissions:/g)).toHaveLength(1);
    expect(yml).toMatch(/timeout-minutes: \d+/);
    expect(yml).toMatch(/^concurrency:/m);
    expect(yml).not.toMatch(/secrets[.[)]|\$\{\{\s*vars\./i);
  });

  it("réseau sans sortie, cible locale, k6 figé par son empreinte", () => {
    expect(yml).toContain("docker network create --internal charge");
    expect(yml.match(/--network \S+/g)).not.toContain("--network host");
    expect(yml).toContain("-e CIBLE=http://127.0.0.1:3000");
    expect(yml).toMatch(/K6_IMAGE: \S+grafana\/k6:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}\n/);
    expect(yml).not.toContain("axion-ia.com");
  });

  it("aucune entrée n'est recopiée dans un script shell", () => {
    for (const ligne of yml.split("\n").filter((l) => l.includes("${{ inputs."))) {
      expect(ligne).toMatch(/^\s+(TAG|PALIERS|DUREE_S|mode): /);
    }
  });
});

describe("dépôt public : aucune mesure en clair", () => {
  const yml = sansCommentaires(lire(".github/workflows/test-de-charge.yml"));

  it("ne joint au run que le rapport chiffré", () => {
    expect(yml.match(/^\s+path: .*$/gm)?.map((l) => l.trim())).toEqual([
      "path: rapport-charge.cms",
    ]);
    expect(yml).toContain("openssl cms -encrypt");
  });

  it("n'écrit ni le rapport ni la sortie de k6 dans le journal ou le résumé", () => {
    const resume = yml.split("\n").filter((l) => l.includes("GITHUB_STEP_SUMMARY"));
    expect(resume).toHaveLength(1);
    expect(resume[0]).toContain('echo "Rapport chiffré');
    expect(yml).toContain("> resultats/k6.txt 2>&1");
  });

  it("ni la durée, ni l'échec, ni la taille du rapport ne disent le palier rompu", () => {
    const etape = yml.slice(
      yml.indexOf("name: Jouer les paliers"),
      yml.indexOf("name: Rapport chiffré"),
    );
    const attente = etape.indexOf('sleep "${reste}"');
    expect(etape).toContain("fin=$(( SECONDS + duree_plan + 60 ))");
    expect(attente).toBeGreaterThan(etape.indexOf("|| code=$?"));
    expect(etape.indexOf("exit 1", attente)).toBeGreaterThan(attente);
    expect(yml).not.toMatch(/tail [^\n]*k6\.txt(?! > rapport-complet\.md)/);
    expect(etape).not.toMatch(/echo[^\n]*\$\{code\}/);
    expect(yml.match(/truncate -s 262144 rapport-complet\.md/g)).toHaveLength(2);
    expect(yml.match(/openssl cms -encrypt/g)).toHaveLength(2);
  });

  it("le certificat du dépôt ne contient aucune clé privée", () => {
    const pem = lire("scripts/ci/test-de-charge-certificat.crt");
    expect(pem).toContain("BEGIN CERTIFICATE");
    expect(pem).not.toContain("PRIVATE KEY");
  });
});
