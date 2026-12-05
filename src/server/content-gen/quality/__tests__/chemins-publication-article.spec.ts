/**
 * Décision de Will (2026-12-05) : aucun article n'est publié sans validation humaine explicite.
 *
 * Ce test ÉNUMÈRE tous les endroits du code qui écrivent un Article (Prisma `article.*`, création
 * imbriquée, alias, SQL brut) et toutes les fiches de relecture (`reviewQueue.*`). Il échoue si un
 * fichier non classé en écrit un : l'ajouter à `CHEMINS_PUBLICATION_ARTICLE` (avec sa garde) ou à
 * `ECRITURES_ARTICLE_SANS_STATUT` (preuve qu'il ne touche jamais au statut). La détection est
 * volontairement LARGE (tout appel d'écriture, charge opaque comprise) : un faux positif se classe,
 * un faux négatif publierait sans valideur.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import { autoPublicationBlogActive, autoPublicationNewsActive } from "../relecture-obligatoire";
import {
  CHEMINS_PUBLICATION_ARTICLE,
  ECRITURES_ARTICLE_SANS_STATUT,
  ValidationHumaineAbsenteError,
  exigerValidateurHumain,
  validateurHumainReel,
} from "../validation-humaine";

const RACINE = process.cwd();
const DOSSIERS = ["src", "scripts", "prisma"];
const IGNORES = /(^|\/)(node_modules|\.next|migrations|generated)(\/|$)/;
const EST_TEST = /(__tests__|\.spec\.|\.test\.|\.fixtures?[.-])/;
const REGISTRE = "src/server/content-gen/quality/validation-humaine.ts";

function lister(dossier: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    const p = join(dossier, nom);
    const rel = relative(RACINE, p).replaceAll("\\", "/");
    if (IGNORES.test(rel)) continue;
    const st = statSync(p);
    if (st.isDirectory()) lister(p, sortie);
    else if (/\.(ts|tsx|mjs|js)$/.test(nom) && !EST_TEST.test(rel) && rel !== REGISTRE)
      sortie.push(rel);
  }
  return sortie;
}

const FICHIERS = DOSSIERS.flatMap((d) => lister(join(RACINE, d)));
const lire = (f: string) => readFileSync(join(RACINE, f), "utf8");

/** Arguments (parenthèses équilibrées) de chaque appel qui correspond à `debut`. */
function appels(src: string, debut: RegExp): string[] {
  const sorties: string[] = [];
  const re = new RegExp(debut.source, "g");
  while (re.exec(src) !== null) {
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

// Tout appel d'écriture sur le modèle Article, sous n'importe quel client (prisma, tx, db…).
const ECRITURE_ARTICLE =
  /\barticle\.(?:create|createMany|createManyAndReturn|update|updateMany|upsert)\s*\(/;
// Alias du délégué (`const a = prisma.article;`, `{ article } = tx`), création imbriquée.
const ALIAS_ARTICLE =
  /=\s*(?:prisma|tx|db|client|this\.prisma)\.article\s*[;,)\n]|\{\s*article\s*\}\s*=\s*(?:prisma|tx|db|client)\b|\barticle:\s*\{\s*(?:create|connectOrCreate|upsert|update)\b/;
// SQL brut qui écrit la table articles (jusqu'au point-virgule, à la fin du gabarit ou à la requête suivante).
const SQL_ARTICLE = /\b(?:UPDATE\s+"?articles"?|INSERT\s+INTO\s+"?articles"?)\b[^;`]*/gi;

function ecritArticle(src: string): boolean {
  return (
    ECRITURE_ARTICLE.test(src) ||
    ALIAS_ARTICLE.test(src) ||
    new RegExp(SQL_ARTICLE.source, "i").test(src)
  );
}

const ECRIVAINS_ARTICLE = FICHIERS.filter((f) => ecritArticle(lire(f))).sort();
const INVENTORIES = CHEMINS_PUBLICATION_ARTICLE.map((c) => c.fichier);
const SANS_STATUT = [...ECRITURES_ARTICLE_SANS_STATUT];

describe("énumération des écritures d'Article", () => {
  it("le scanner voit le worker de publication (il lit bien le code)", () => {
    expect(ECRIVAINS_ARTICLE).toContain("src/server/queue/workers/content-publish-worker.ts");
  });

  it("tout fichier qui écrit un Article est classé : publiant (avec garde) ou sans statut", () => {
    const classes = [...INVENTORIES, ...SANS_STATUT];
    const hors = ECRIVAINS_ARTICLE.filter((f) => !classes.includes(f));
    expect(
      hors,
      `Écriture(s) d'Article non classée(s) : ${hors.join(", ")}. Les classer dans validation-humaine.ts ` +
        "(CHEMINS_PUBLICATION_ARTICLE avec sa garde, ou ECRITURES_ARTICLE_SANS_STATUT).",
    ).toEqual([]);
  });

  it("aucune entrée périmée : chaque fichier classé écrit encore un Article", () => {
    const fantomes = [...INVENTORIES, ...SANS_STATUT].filter((f) => !ECRIVAINS_ARTICLE.includes(f));
    expect(fantomes).toEqual([]);
  });

  it("un fichier n'est classé qu'une fois (publiant OU sans statut)", () => {
    expect(INVENTORIES.filter((f) => SANS_STATUT.includes(f))).toEqual([]);
  });

  it.each(CHEMINS_PUBLICATION_ARTICLE.map((c) => [c.fichier, c] as const))(
    "%s porte sa garde (%s)",
    (_f, c) => {
      expect(lire(c.fichier)).toContain(c.marqueur);
    },
  );

  it.each(SANS_STATUT)("%s n'écrit jamais « published » ni le statut d'un Article", (f) => {
    const src = lire(f);
    for (const a of appels(src, ECRITURE_ARTICLE)) {
      expect(a, `${f} : appel Article`).not.toMatch(/published|PublishStatus/);
    }
    for (const m of src.match(SQL_ARTICLE) ?? []) {
      expect(m, `${f} : SQL articles`).not.toMatch(/\bstatus\b|published/i);
    }
    expect(src).not.toMatch(/as\s+PublishStatus/);
  });

  it("le worker de publication exige le valideur AVANT toute écriture d'Article", () => {
    const src = lire("src/server/queue/workers/content-publish-worker.ts");
    const garde = src.indexOf("validateurHumainReel(review.reviewedBy)");
    const creation = src.indexOf("tx.article.create");
    expect(garde).toBeGreaterThan(-1);
    expect(creation).toBeGreaterThan(garde);
    expect(src).toContain("exigerValidateurHumain");
  });

  it("le worker de publication ne lit plus aucun des deux contournements", () => {
    const src = lire("src/server/queue/workers/content-publish-worker.ts");
    expect(src).not.toMatch(/autoPlan365\b/);
    expect(src).not.toMatch(/doubleConditionPlan365Verifiee/);
    expect(src).not.toMatch(/publicationSansRelectureAutorisee/);
    expect(src).not.toMatch(/readContentGenConfig<PolitiquesRelecture>/);
  });

  it("aucune tâche ne passe un article planifié en publié (pas d'état « planifié »)", () => {
    const schema = lire("prisma/schema.prisma");
    const bloc = /enum PublishStatus \{([^}]*)\}/.exec(schema)?.[1] ?? "";
    expect(bloc.split(/\s+/).filter(Boolean)).toEqual(["draft", "published", "archived"]);
  });
});

describe("fiches de relecture : qui peut les écrire", () => {
  const ECRITURE_FICHE = /\breviewQueue\.(?:create|createMany|update|updateMany|upsert)\s*\(/;
  const ecrivains = FICHIERS.filter(
    (f) => ECRITURE_FICHE.test(lire(f)) || /review_queue/i.test(lire(f)),
  ).sort();

  // Posent « approved » avec un compte humain (clic de la console, commande d'approbation).
  const HUMAINS = [
    "src/server/actions/content-gen/review.ts",
    "src/server/content-gen/depot/approbation-io.ts",
  ];
  // Chemins d'auto-approbation (juge, RSS, full-auto) : inatteignables (interrupteurs sans effet) ET
  // inoffensifs, le worker de publication refusant toute fiche sans valideur réel et à jour.
  const AUTOMATIQUES_INERTES = [
    "src/server/queue/workers/content-gen-worker.ts",
    "src/server/queue/workers/content-quality-improver-worker.ts",
  ];
  // N'écrivent jamais « approved » ni « promoted_t1 » (vérifié ci-dessous).
  const SANS_APPROBATION = [
    "src/server/content-gen/chaine/branchement/execution-io.ts",
    "src/server/content-gen/chaine/branchement/relecture-depot-io.ts",
    "src/server/content-gen/chaine/branchement/repli-depot-io.ts",
    "src/server/content-gen/depot/depot-io.ts",
    "src/server/queue/workers/content-publish-worker.ts",
  ];

  it("seuls ces fichiers écrivent une fiche de relecture (un nouveau échoue ici)", () => {
    expect(ecrivains).toEqual([...HUMAINS, ...AUTOMATIQUES_INERTES, ...SANS_APPROBATION].sort());
  });

  it.each(SANS_APPROBATION)("%s n'approuve jamais une fiche", (f) => {
    const src = lire(f);
    for (const a of appels(src, ECRITURE_FICHE)) {
      expect(a, f).not.toMatch(/approved|promoted_t1|ReviewStatus\./);
    }
    expect(src).not.toMatch(/review_queue[^;`]*approved/i);
  });

  it.each(HUMAINS)("%s pose reviewedBy avec un compte, pas un texte", (f) => {
    expect(lire(f)).toMatch(/reviewedBy:\s*(session\.userId|validateurId)/);
  });

  it("les chemins automatiques ne peuvent plus être atteints : aucun réglage ne les ouvre", () => {
    const tous = {
      publicationSansRelectureAutorisee: true,
      factoryAutoPublishAllBlogTypes: true,
      newsAutoPublish: true,
    };
    expect(autoPublicationBlogActive(tous)).toBe(false);
    expect(autoPublicationNewsActive(tous)).toBe(false);
  });

  it("le worker de publication refuse une fiche sans valideur réel, ou antérieure à la version", () => {
    const src = lire("src/server/queue/workers/content-publish-worker.ts");
    expect(src).toMatch(/validateurHumainReel\(review\.reviewedBy\)/);
    expect(src).toContain("approbationPosterieure");
    expect(src).toContain("validation_humaine_absente");
  });
});

describe("console : aucun libellé ne promet une publication automatique", () => {
  const B = "src/app/[locale]/(admin)/[adminPrefix]/content-gen/";
  const PAGES = [
    "settings/policies/_v2/PoliciesV2.tsx",
    "news/_v2/NewsControlV2.tsx",
    "rss/_v2/RssListV2.tsx",
    "rss/[id]/_v2/RssDetailV2.tsx",
    "settings/_v2/SettingsIndexV2.tsx",
    "publications-status/_v2/PublicationsStatusV2.tsx",
  ];
  it.each(PAGES)("%s", (p) => {
    const src = lire(B + p);
    expect(src).not.toMatch(/Publication automatique/);
    expect(src).not.toMatch(/Publier automatiquement/i);
    expect(src).not.toMatch(/Auto-publish si score/);
    expect(src).not.toMatch(/Approuver en masse/);
    expect(src).not.toMatch(/Autoriser la publication SANS relecture/);
    expect(src).not.toMatch(/name="(publicationSansRelectureAutorisee|newsAutoPublish)"/);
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

describe("le scanner détecte vraiment les formes d'écriture contournantes", () => {
  const ECR = ECRITURE_ARTICLE;
  const cas: Array<[string, string]> = [
    ["statut en variable", "await tx.article.update({ where: { id }, data: { status: statut } })"],
    ["data en raccourci", "await prisma.article.create({ data })"],
    ["spread", "await prisma.article.updateMany({ data: { ...x } })"],
    ["createManyAndReturn", "await prisma.article.createManyAndReturn({ data: rows })"],
  ];
  it.each(cas)("écriture Prisma : %s", (_n, code) => {
    expect(ecritArticle(code)).toBe(true);
    expect(ECR.test(code)).toBe(true);
  });
  it("SQL brut INSERT / UPDATE", () => {
    expect(ecritArticle("await prisma.$executeRaw`INSERT INTO articles (id) VALUES (1)`")).toBe(
      true,
    );
    expect(ecritArticle("await prisma.$executeRaw`UPDATE articles SET status = ${s}`")).toBe(true);
    expect(ecritArticle('await prisma.$executeRaw`UPDATE "articles"\n SET status = 1`')).toBe(true);
  });
  it("création imbriquée et alias", () => {
    expect(ecritArticle("await prisma.author.update({ data: { article: { create: {} } } })")).toBe(
      true,
    );
    expect(ecritArticle("const a = prisma.article;")).toBe(true);
    expect(ecritArticle("const { article } = tx;")).toBe(true);
  });
  it("une simple lecture n'est pas une écriture", () => {
    expect(ecritArticle("await prisma.article.findMany({ where: { status: 'published' } })")).toBe(
      false,
    );
  });
});
