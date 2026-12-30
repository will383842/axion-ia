/**
 * `essais-postgres.yml` joue chaque nuit les essais sur vrai Postgres que `ci.yml` ne joue pas.
 * La liste est calculée : un essai neuf est pris sans rien éditer, et un essai ignoré n'est pas vert.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  AVEC_REDIS,
  BASES_PROPRES,
  VARIABLES_DE_BASE,
  environnementDe,
  fichiersHorsCi,
  filtresDeLaCi,
  refusDeBase,
  resumer,
  tousLesEssais,
  verdict,
} from "../../../scripts/ci/essais-postgres.mjs";

const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const workflow = readFileSync(".github/workflows/essais-postgres.yml", "utf8");

describe("liste des essais de la nuit", () => {
  it("retire ce que ci.yml joue, par dossier comme par fichier, et ignore les commentaires", () => {
    const yaml = [
      "        run: pnpm test:integration tests/integration/devis",
      "          REDIS_URL=x pnpm test:integration tests/integration/a/un.spec.ts",
      "      # run: pnpm test:integration tests/integration/oublie",
      "          pnpm test:integration \\",
      "            tests/integration/b/deux.spec.ts \\",
      "            tests/integration/b/trois.spec.ts",
    ].join("\n");
    expect(
      fichiersHorsCi(
        [
          "tests/integration/oublie/x.spec.ts",
          "tests/integration/devis/envoi.spec.ts",
          "tests/integration/a/un.spec.ts",
          "tests/integration/a/neuf.spec.ts",
          "tests/integration/b/deux.spec.ts",
          "tests/integration/b/trois.spec.ts",
        ],
        yaml,
      ),
    ).toEqual(["tests/integration/a/neuf.spec.ts", "tests/integration/oublie/x.spec.ts"]);
  });

  it("sur le dépôt : chaque essai est joué par ci.yml ou la nuit, jamais oublié", () => {
    const tous = tousLesEssais();
    const nuit = fichiersHorsCi(tous, ci);
    const filtres = filtresDeLaCi(ci);
    expect(nuit.length).toBeGreaterThan(0);
    for (const f of tous) {
      expect(nuit.includes(f) || filtres.some((x) => f.includes(x)), f).toBe(true);
    }
    // Les cinq essais d'argent ajoutés à Gate D ne sont pas rejoués la nuit.
    expect(nuit).not.toContain("tests/integration/apporteurs/versement-du-mois-postgres.spec.ts");
    expect(nuit).not.toContain("tests/integration/apporteurs/solde-avoir-postgres.spec.ts");
  });

  it("les exceptions nommées désignent des fichiers qui existent", () => {
    for (const f of [...AVEC_REDIS, ...Object.keys(BASES_PROPRES)])
      expect(existsSync(f), f).toBe(true);
  });

  it("toute variable de base lue par un essai est fournie", () => {
    const lues = new Set(
      tousLesEssais().flatMap((f) =>
        [...readFileSync(f, "utf8").matchAll(/[A-Z_]+_TEST_DATABASE_URL/g)].map((m) => m[0]),
      ),
    );
    expect([...lues].filter((v) => !VARIABLES_DE_BASE.includes(v))).toEqual([]);
  });
});

describe("environnement et verdict", () => {
  const env = {
    DATABASE_URL: "postgresql://u:p@localhost:5432/axion_ia_ci?schema=public",
    ESSAIS_REDIS_URL: "redis://localhost:6379",
  };

  it("Redis factice partout, sauf pour les essais de file", () => {
    const simple = environnementDe("tests/integration/equipe/a.spec.ts", env);
    expect(simple.REDIS_URL).toBe("redis://stub.invalid:6379");
    const file = environnementDe("tests/integration/arret-campagnes/arret-durable.spec.ts", env);
    expect(file.REDIS_URL).toBe("redis://localhost:6379");
    expect(file.INSPECTION_TEST_REDIS_URL).toBe("redis://localhost:6379/1");
  });

  it("le réseau extérieur est coupé, la machine locale reste joignable", () => {
    const { NODE_OPTIONS } = environnementDe("tests/integration/equipe/a.spec.ts", env);
    const code = `
      const { createServer } = await import("node:http");
      const s = createServer((_, r) => r.end("ok")).listen(0, "127.0.0.1", async () => {
        const local = await (await fetch("http://127.0.0.1:" + s.address().port)).text();
        const dehors = await fetch("https://exemple.invalid/x").catch((e) => e.message);
        console.log(local + " | " + dehors);
        s.close();
      });`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
      env: { ...process.env, NODE_OPTIONS },
      encoding: "utf8",
    });
    expect(r.stdout.trim()).toBe(
      "ok | Réseau extérieur coupé pendant les essais : exemple.invalid",
    );
  });

  it("le jeu d'essai des challenges a sa base « bac »", () => {
    const bac = environnementDe(Object.keys(BASES_PROPRES)[0]!, env);
    expect(new URL(bac.DATABASE_URL!).pathname).toBe("/axion_ia_bac");
    expect(bac.DIRECT_URL).toBe(bac.DATABASE_URL);
  });

  it("aucun essai ne part ailleurs que sur une base jetable locale, avec son modèle", () => {
    const f = "tests/integration/equipe/a.spec.ts";
    const bon = { ...env, ESSAIS_BASE_MODELE: "axion_ia_ci_modele" };
    const avec = (url: string) => refusDeBase(f, { ...bon, DATABASE_URL: url });
    expect(refusDeBase(f, bon)).toBeNull();
    expect(refusDeBase(Object.keys(BASES_PROPRES)[0]!, bon)).toBeNull();
    expect(refusDeBase(f, env)).toContain("ESSAIS_BASE_MODELE");
    expect(refusDeBase(f, { ...bon, DATABASE_URL: undefined })).toContain("DATABASE_URL");
    expect(avec("postgresql://u:p@base.example:5432/axion_ia_ci")).toContain("jetables");
    expect(avec("postgresql://u:p@localhost:5432/axionia")).toContain("jetables");
    expect(avec("postgresql://u:p@localhost:5432/axion_ia_ci?host=base.example")).toContain(
      "jetables",
    );
  });

  it("aucun essai joué = ignoré, jamais vert ; un échec ou un plantage = rouge", () => {
    expect(verdict(0, { numPassedTests: 3, numFailedTests: 0 })).toBe("vert");
    expect(verdict(0, { numPassedTests: 0, numFailedTests: 0 })).toBe("ignoré");
    expect(verdict(1, { numPassedTests: 3, numFailedTests: 1 })).toBe("rouge");
    expect(verdict(1, { numPassedTests: 0, numFailedTests: 0 })).toBe("rouge");
    expect(verdict(0, null)).toBe("rouge");
  });

  it("le résumé nomme les fichiers en défaut", () => {
    const r = { secondes: 1, passes: 0, echecs: 0, sautes: 2 };
    expect(resumer([{ ...r, fichier: "tests/integration/x.spec.ts", etat: "ignoré" }])).toContain(
      "**IGNORÉ** `tests/integration/x.spec.ts`",
    );
  });
});

describe("workflow de la nuit", () => {
  it("lecture seule, sans secret, borné, et lancé sur ses seuls fichiers en PR", () => {
    expect(workflow).toContain("contents: read");
    expect(workflow).not.toContain("secrets.");
    expect(workflow).not.toContain("continue-on-error");
    expect(workflow).toContain("timeout-minutes:");
    expect(workflow).toContain('cron: "40 2 * * *"');
    expect(workflow).toContain("REDIS_URL: redis://stub.invalid:6379");
    expect(workflow).toContain("node scripts/ci/essais-postgres.mjs");
  });
});
