/**
 * Décision de Will (2026-12-05) : aucun article n'est publié sans validation humaine explicite.
 *
 * Ce test ÉNUMÈRE les chemins du code qui créent un Article « published » ou qui le passent à
 * « published », et échoue si un fichier non inventorié en écrit un (ajouter un chemin = l'inscrire
 * dans `CHEMINS_PUBLICATION_ARTICLE` avec sa garde). Il vérifie aussi que le worker de publication
 * — seul créateur automatique — n'a plus aucune porte dérobée (réglage console, drapeau plan 365).
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import {
  CHEMINS_PUBLICATION_ARTICLE,
  ValidationHumaineAbsenteError,
  exigerValidateurHumain,
  validateurHumainReel,
} from "../validation-humaine";

const RACINE = process.cwd();
const DOSSIERS = ["src", "scripts", "prisma"];
const IGNORES = /(^|\/)(node_modules|\.next|migrations)(\/|$)/;
const EST_TEST = /(__tests__|\.spec\.|\.test\.|\.fixtures?[.-])/;

function lister(dossier: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    const p = join(dossier, nom);
    const rel = relative(RACINE, p).replaceAll("\\", "/");
    if (IGNORES.test(rel)) continue;
    const st = statSync(p);
    if (st.isDirectory()) lister(p, sortie);
    else if (/\.(ts|tsx|mjs|js)$/.test(nom) && !EST_TEST.test(rel)) sortie.push(rel);
  }
  return sortie;
}

/** Texte des arguments de chaque appel `article.create|update|updateMany|upsert|createMany(`. */
function appelsEcritureArticle(src: string): string[] {
  const sorties: string[] = [];
  const re = /\barticle\.(create|createMany|update|updateMany|upsert)\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    let prof = 1;
    let i = re.lastIndex;
    while (i < src.length && prof > 0) {
      const c = src[i++];
      if (c === "(") prof++;
      else if (c === ")") prof--;
    }
    sorties.push(src.slice(re.lastIndex, i));
  }
  return sorties;
}

/** Écriture SQL brute qui touche le statut d'un article. */
function sqlBrutPublieUnArticle(src: string): boolean {
  return /UPDATE\s+"?articles"?\s+SET[^;`]*\bstatus\b[^;`]*published/i.test(src);
}

function fichiersQuiPublientUnArticle(): string[] {
  const trouves: string[] = [];
  for (const d of DOSSIERS) {
    for (const f of lister(join(RACINE, d))) {
      const src = readFileSync(join(RACINE, f), "utf8");
      const ecrit = appelsEcritureArticle(src).some((a) => /["']published["']|PublishStatus/.test(a));
      if (ecrit || sqlBrutPublieUnArticle(src)) trouves.push(f);
    }
  }
  return trouves.sort();
}

describe("inventaire des chemins qui publient un Article", () => {
  const publiants = fichiersQuiPublientUnArticle();
  const inventories = CHEMINS_PUBLICATION_ARTICLE.map((c) => c.fichier).sort();

  it("trouve au moins le worker de publication (le scanner voit bien le code)", () => {
    expect(publiants).toContain("src/server/queue/workers/content-publish-worker.ts");
  });

  it("aucun fichier ne publie un Article sans figurer dans l'inventaire", () => {
    const hors = publiants.filter((f) => !inventories.includes(f));
    expect(
      hors,
      `Chemin(s) qui publient un Article sans valideur inventorié : ${hors.join(", ")}. ` +
        "Inscrire le chemin dans CHEMINS_PUBLICATION_ARTICLE avec sa garde (validation-humaine.ts).",
    ).toEqual([]);
  });

  it("chaque entrée de l'inventaire existe encore et publie réellement", () => {
    const fantomes = inventories.filter((f) => !publiants.includes(f));
    expect(fantomes, `Entrées périmées : ${fantomes.join(", ")}`).toEqual([]);
  });

  it.each(CHEMINS_PUBLICATION_ARTICLE.map((c) => [c.fichier, c] as const))(
    "%s porte sa garde (%s)",
    (_f, c) => {
      const src = readFileSync(join(RACINE, c.fichier), "utf8");
      expect(src).toContain(c.marqueur);
    },
  );

  it("le worker de publication exige le valideur AVANT toute écriture d'Article", () => {
    const src = readFileSync(
      join(RACINE, "src/server/queue/workers/content-publish-worker.ts"),
      "utf8",
    );
    const garde = src.indexOf("exigerValidateurHumain");
    const creation = src.indexOf("tx.article.create");
    expect(garde).toBeGreaterThan(-1);
    expect(creation).toBeGreaterThan(garde);
  });

  it("le worker de publication ne lit plus aucun des deux contournements", () => {
    const src = readFileSync(
      join(RACINE, "src/server/queue/workers/content-publish-worker.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/autoPlan365\b/);
    expect(src).not.toMatch(/doubleConditionPlan365Verifiee/);
    expect(src).not.toMatch(/publicationSansRelectureAutorisee/);
    expect(src).not.toMatch(/readContentGenConfig<PolitiquesRelecture>/);
  });

  it("aucune tâche ne passe un article planifié en publié (PublishStatus sans état planifié)", () => {
    const schema = readFileSync(join(RACINE, "prisma/schema.prisma"), "utf8");
    const bloc = /enum PublishStatus \{([^}]*)\}/.exec(schema)?.[1] ?? "";
    expect(bloc.split(/\s+/).filter(Boolean)).toEqual(["draft", "published", "archived"]);
    const lots = ["src/server/queue/workers"].flatMap((d) => lister(join(RACINE, d)));
    for (const f of lots) {
      const src = readFileSync(join(RACINE, f), "utf8");
      if (f.endsWith("content-publish-worker.ts")) continue;
      expect(
        appelsEcritureArticle(src).some((a) => /["']published["']/.test(a)),
        `${f} publie un Article hors du worker de publication`,
      ).toBe(false);
    }
  });
});

describe("validateurHumainReel", () => {
  const uuid = "0b9f2d6e-3c4a-4f1b-9a52-7d1e8c3a4b60";
  it("accepte un identifiant de compte admin", () => {
    expect(validateurHumainReel(uuid)).toBe(true);
    expect(validateurHumainReel(`  ${uuid.toUpperCase()}  `)).toBe(true);
  });
  it.each([
    null,
    undefined,
    "",
    "   ",
    42,
    {},
    "auto",
    "system",
    "Claude Code Opus 4.7 (sprint City Quality V3 ville #34)",
    "llm-generator:landing-ville-economic-data@1.0",
    "plan365",
    "cron",
    "will@axion-ia.com",
    "[auto-pub juge]",
    "system-0b9f2d6e-3c4a-4f1b-9a52-7d1e8c3a4b60",
  ])("refuse %j", (v) => {
    expect(validateurHumainReel(v)).toBe(false);
  });
  it("exigerValidateurHumain lève sans valideur réel", () => {
    expect(() => exigerValidateurHumain("auto", "essai")).toThrow(ValidationHumaineAbsenteError);
    expect(exigerValidateurHumain(` ${uuid} `, "essai")).toBe(uuid);
  });
});
