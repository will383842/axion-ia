import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { RECETTES } from "../../diagnostic/recettes";
import {
  analyserDiff,
  CONTEXTES_EXIGES,
  estRecetteFusion,
  jugerCi,
  jugerPr,
  lireRelecture,
  pageAPublier,
  RECETTES_FUSION,
  recetteEprouvee,
  verifierBloc,
  type ControleLu,
  type PrLue,
} from "../regles";

const SHA = "a".repeat(40);
const plan = (patch: string, o: object = {}) => {
  const l = patch.split("\n");
  return [
    {
      filename: "src/app/sitemap.ts",
      status: "modified",
      additions: l.filter((x) => x.startsWith("+")).length,
      deletions: l.filter((x) => x.startsWith("-")).length,
      patch,
      ...o,
    },
  ];
};

describe("liste fermée", () => {
  it("une seule recette, un seul fichier, classe A seulement (D3)", () => {
    expect(Object.keys(RECETTES_FUSION)).toEqual(["absente_du_plan"]);
    for (const [r, regle] of Object.entries(RECETTES_FUSION)) {
      expect(regle.fichier).toBe("src/app/sitemap.ts");
      expect(RECETTES[r as keyof typeof RECETTES].classe).toBe("A");
    }
    for (const [r, { classe }] of Object.entries(RECETTES))
      if (classe !== "A") expect(estRecetteFusion(r)).toBe(false);
    for (const r of ["redirection", "toString", "__proto__", 3])
      expect(estRecetteFusion(r)).toBe(false);
  });

  it.each([
    "src/content/articles/x.ts",
    "messages/fr.json",
    "src/app/[locale]/page.tsx",
    ".github/workflows/ci.yml",
    "prisma/migrations/1/migration.sql",
    "package.json",
    "pnpm-lock.yaml",
    ".env",
    "src/lib/pricing.ts",
    "src/app/__tests__/sitemap.spec.ts",
    "src/server/seo-pilotage/registre-recettes/registre.json",
    "src/server/seo-pilotage/fusion-auto/regles.ts",
    "scripts/ci/garde-argent.sh",
    "src/app/sitemap.tsx",
  ])("refuse %s, seul ou avec le fichier permis", (filename) => {
    const bon = plan('-  "/a",');
    const mauvais = { ...bon[0]!, filename };
    expect(analyserDiff([mauvais], "absente_du_plan")).toEqual({ motif: "chemin" });
    expect(analyserDiff([...bon, mauvais], "absente_du_plan")).toEqual({ motif: "chemin" });
  });
});

describe("forme du diff", () => {
  it("retrait de lignes et de leurs commentaires", () => {
    expect(
      analyserDiff(
        plan('@@ -1 +1 @@\n  x\n-  // pourquoi\n-  "/b/c",\n-  "/a",'),
        "absente_du_plan",
      ),
    ).toEqual({ chemins: ["/fr/a", "/fr/b/c"] });
  });

  it.each([
    ["code", "-  fetch(process.env.X),"],
    ["code sur la même ligne", '-  "/a", evil(),'],
    ["gabarit", "-  `/a`,"],
    ["majuscule ou accent", '-  "/É",'],
    ["ajout (classe B)", '+  "/a",'],
    ["les deux sens", '+  "/a",\n-  "/b",'],
    ["doublon", '-  "/a",\n-  "/a",'],
    ["retour chariot", '-  "/a",\r'],
    ["fin de fichier", '-  "/a",\n\\ No newline at end of file'],
    ["rien d'utile", "@@ -1 +1 @@"],
  ])("refuse : %s", (_nom, patch) => {
    expect(analyserDiff(plan(patch), "absente_du_plan")).toEqual({ motif: "forme" });
  });

  it("refuse une suppression de code sous couvert de retrait", () => {
    expect(analyserDiff(plan("-  if (garde) return;"), "absente_du_plan")).toEqual({
      motif: "forme",
    });
  });

  it("refuse un diff coupé, absent, renommé ou trop gros", () => {
    const p = '-  "/a",';
    expect(analyserDiff([], "absente_du_plan")).toEqual({ motif: "diff_illisible" });
    expect(analyserDiff(plan(p, { deletions: 2 }), "absente_du_plan")).toEqual({
      motif: "diff_illisible",
    });
    expect(analyserDiff(plan(p, { patch: undefined }), "absente_du_plan")).toEqual({
      motif: "diff_illisible",
    });
    expect(analyserDiff(plan(p, { status: "renamed" }), "absente_du_plan")).toEqual({
      motif: "chemin",
    });
    const n = (k: number, s: string) =>
      Array.from({ length: k }, (_, i) => `${s}  "/p${i}",`).join("\n");
    expect(analyserDiff(plan(n(61, "-")), "absente_du_plan")).toEqual({ motif: "taille" });
    expect(analyserDiff(plan(n(21, "-")), "absente_du_plan")).toEqual({ motif: "taille" });
    expect(analyserDiff(plan(n(20, "-")), "absente_du_plan")).toHaveProperty("chemins");
  });

  it("la forme lue est bien celle de sitemap.ts", () => {
    expect(readFileSync("src/app/sitemap.ts", "utf8")).toMatch(/^ {2}"\/desabonnement",$/m);
  });
});

describe("PR", () => {
  const depot = "o/d";
  const pr: PrLue = {
    number: 1,
    state: "open",
    draft: false,
    head: { ref: "seo-equipe/2026-S52-plan", sha: SHA, repo: { full_name: depot } },
    base: { ref: "main", repo: { full_name: depot } },
  };
  it("admet la bonne, refuse les autres", () => {
    expect(jugerPr(pr, depot)).toBeNull();
    expect(jugerPr({ ...pr, head: { ...pr.head, repo: { full_name: "x/d" } } }, depot)).toBe(
      "fork",
    );
    expect(jugerPr({ ...pr, head: { ...pr.head, ref: "seo-equipe/x" } }, depot)).toBe("branche");
    expect(jugerPr({ ...pr, base: { ...pr.base, ref: "autre" } }, depot)).toBe("base");
    expect(jugerPr({ ...pr, state: "closed" }, depot)).toBe("base");
    const { draft: _d, ...sansEtat } = pr;
    expect(jugerPr(sansEtat, depot)).toBe("brouillon");
  });
});

describe("relecture", () => {
  const LE = "2026-12-24T10:00:00Z";
  const c = (body: string, login = "will", type = "User", updated_at: string | undefined = LE) => ({
    body,
    user: { login, type },
    created_at: LE,
    updated_at,
  });
  const AUTRE = "b".repeat(40);
  const bon = `VERDICT-FUSION BON ${SHA} absente_du_plan`;
  const lire = (...l: Parameters<typeof lireRelecture>[0]) => lireRelecture(l, "will", SHA);
  const REFUS = { motif: "relecture_refus" };

  it("commentaire réduit à la ligne, écrit par le propriétaire, sur ce commit", () => {
    expect(lire(c(bon))).toEqual({ recette: "absente_du_plan" });
    expect(lire(c("Relu, rien à dire."), c(bon))).toEqual({ recette: "absente_du_plan" });
    expect(lire(c(bon, "pirate"))).toEqual({ motif: "sans_relecture" });
    expect(lire(c(bon, "will", "Bot"))).toEqual({ motif: "sans_relecture" });
    expect(lire(c(bon.replace(SHA, AUTRE)))).toEqual({ motif: "sans_relecture" });
    expect(lire(c(bon.replace("absente_du_plan", "titre_absent")))).toEqual({ motif: "recette" });
    // Un refus écrit par un tiers ne bloque rien : seul le propriétaire parle.
    expect(lire(c(bon), c(`VERDICT-FUSION REFUS ${SHA}`, "pirate"))).toEqual({
      recette: "absente_du_plan",
    });
  });

  it.each([
    `VERDICT-FUSION REFUS ${SHA}`,
    `VERDICT-FUSION REFUS ${SHA} : page noindex`,
    `VERDICT-FUSION REFUS ${SHA}.`,
    `VERDICT-FUSION REFUS ${SHA} `,
    `**VERDICT-FUSION REFUS ${SHA}**`,
    `- VERDICT-FUSION REFUS ${SHA}`,
    `VERDICT-FUSION REFUS ${SHA.slice(0, 9)}`,
    `VERDICT-FUSION A-CORRIGER ${SHA}`,
    "VERDICT-FUSION REFUS",
    "verdict-fusion refus",
    "Verdict fusion : refus",
    "VERDICT\u2011FUSION REFUS",
    "VERDICT-**FUSION** REFUS",
    `Relu.\r\nVERDICT-FUSION REFUS ${SHA}\r\nVoir plus haut.`,
    `VERDICT-FUSION REFUS ${SHA}, et non ${AUTRE}`,
  ])("un refus, même mal écrit, l'emporte avant ou après : %s", (texte) => {
    expect(lire(c(bon), c(texte))).toEqual(REFUS);
    expect(lire(c(texte), c(bon))).toEqual(REFUS);
  });

  it("le refus d'un AUTRE commit, cité en entier, ne bloque pas celui-ci", () => {
    expect(lire(c(`VERDICT-FUSION REFUS ${AUTRE} : corrigé depuis`), c(bon))).toEqual({
      recette: "absente_du_plan",
    });
  });

  it.each([
    `<!-- ${bon} -->`,
    `<!--\n${bon}\n-->`,
    `\`\`\`\n${bon}\n\`\`\``,
    `<details>\n\n${bon}\n\n</details>`,
    `> ${bon}`,
    `Relu.\n${bon}`,
    `${bon} `,
    ` ${bon}`,
  ])("un BON caché, cité ou entouré d'autre chose ne vaut jamais accord : %s", (texte) => {
    expect(lire(c(texte))).toEqual(REFUS);
  });

  it("un BON modifié après coup, ou sans dates, ne vaut jamais accord", () => {
    expect(lire(c(bon, "will", "User", "2026-12-24T10:00:01Z"))).toEqual(REFUS);
    expect(lire({ body: bon, user: { login: "will", type: "User" } })).toEqual(REFUS);
  });
});

describe("bloc des pages exclues", () => {
  const fichier = (exclues: string, autre = '  "/implantations",\n', tete = "// tête\n") =>
    `${tete}export const EXCLUDED_FROM_INDEX: ReadonlyArray<PathnameKey> = [\n${exclues}];\n\nconst AUTRE = new Set([\n${autre}]);\n`;
  const avant = fichier('  // pourquoi\n  "/a",\n  "/b",\n  "/c",\n');

  it("accepte un retrait dans ce bloc, et lui seul", () => {
    expect(verifierBloc(avant, fichier('  "/b",\n  "/c",\n'), ["/fr/a"])).toBe(true);
    expect(verifierBloc(avant, fichier('  // pourquoi\n  "/b",\n'), ["/fr/a", "/fr/c"])).toBe(true);
  });

  it.each<[string, string, string[]]>([
    ["l'autre liste du fichier", avant.replace('  "/implantations",\n', ""), ["/fr/implantations"]],
    ["un commentaire d'une autre partie", fichier('  "/b",\n  "/c",\n', undefined, ""), ["/fr/a"]],
    ["des pages qui ne sont pas celles du diff", fichier('  "/b",\n  "/c",\n'), ["/fr/b"]],
    ["un ordre changé", fichier('  "/c",\n  "/b",\n'), ["/fr/a"]],
    ["une ligne ajoutée", fichier('  "/b",\n  "/c",\n  "/d",\n'), ["/fr/a"]],
    ["rien", avant, []],
    ["un commentaire seul", fichier('  "/a",\n  "/b",\n  "/c",\n'), []],
    ["bloc absent", "x", ["/fr/a"]],
  ])("refuse : %s", (_nom, apres, chemins) => {
    expect(verifierBloc(avant, apres, chemins)).toBe(false);
  });

  it("refuse un fichier où le bloc est absent ou écrit deux fois", () => {
    expect(verifierBloc("x", "x", ["/fr/a"])).toBe(false);
    expect(verifierBloc(avant + avant, avant + avant, ["/fr/a"])).toBe(false);
  });

  it("le vrai fichier est lisible : retirer une page y est reconnu, y compris la dernière", () => {
    const vrai = readFileSync("src/app/sitemap.ts", "utf8");
    for (const p of ["/simulateur", "/completer-ma-candidature"])
      expect(verifierBloc(vrai, vrai.replace(`  "${p}",\n`, ""), [`/fr${p}`])).toBe(true);
    const autre = vrai.replace('  "/implantations",\n', "");
    expect(autre).not.toBe(vrai);
    expect(verifierBloc(vrai, autre, ["/fr/implantations"])).toBe(false);
  });
});

describe("page relue en ligne", () => {
  const URL_PAGE = "https://site.test/fr/simulateur";
  const html = (o: { robots?: string; canonique?: string; plus?: string } = {}) =>
    `<html><head><meta name="robots" content="${o.robots ?? "index, follow"}"/>` +
    `<link rel="canonical" href="${o.canonique ?? URL_PAGE}"/>${o.plus ?? ""}</head><body></body></html>`;
  const lue = (o: { status?: number; entetes?: Record<string, string>; html?: string } = {}) =>
    pageAPublier(
      { status: o.status ?? 200, entetes: new Headers(o.entetes), html: o.html ?? html() },
      URL_PAGE,
    );

  it("admet une page 200, indexable, canonique d'elle-même", () => {
    expect(lue()).toBe(true);
    expect(lue({ entetes: { link: '<https://site.test/fr/x>; rel="alternate"' } })).toBe(true);
    expect(lue({ html: `<html><link href='${URL_PAGE}' rel='canonical'></html>\n` })).toBe(true);
  });

  it("une page ordinaire n'est pas refusée pour un mot voisin", () => {
    const plus =
      '<style>.a:before{content:none}</style><!--$--><script>x("display","none")</script>' +
      "<p>Aucune, none, index, robots de cuisine</p>";
    expect(lue({ html: html({ plus }) })).toBe(true);
  });

  it.each<[string, Parameters<typeof lue>[0]]>([
    ["redirection", { status: 308 }],
    ["404", { status: 404 }],
    ["noindex dans la page (/simulateur)", { html: html({ robots: "noindex, follow" }) }],
    ["none", { html: html({ robots: "none" }) }],
    ["googlebot", { html: html({ plus: "<META content='NOINDEX' name='googlebot'>" }) }],
    [
      "balise posée plus tard par le script",
      {
        html: html({ plus: '<script>x("name\\":\\"robots\\",\\"content\\":\\"noindex")</script>' }),
      },
    ],
    ["en-tête", { entetes: { "x-robots-tag": "googlebot: noindex" } }],
    ["canonique ailleurs", { html: html({ canonique: "https://site.test/fr/roi" }) }],
    ["canonique en en-tête", { entetes: { link: '<https://site.test/fr/roi>; rel="canonical"' } }],
    ["sans canonique", { html: "<html></html>" }],
    ["deux canoniques", { html: html() + html() }],
    [
      "redirection dans la page",
      { html: html({ plus: '<meta http-equiv="refresh" content="0">' }) },
    ],
    ["noindex avant robots", { html: html({ plus: `<script>x("noindex","robots")</script>` }) }],
    ["googlebot par script", { html: html({ plus: `<script>x("googlebot","noindex")</script>` }) }],
    ["noindex loin de tout", { html: html({ plus: "<p>NoIndex</p>" }) }],
    ["noindex en commentaire", { html: html({ plus: "<!-- noindex -->" }) }],
    ["entités décimales", { html: html({ robots: "&#110;oindex" }) }],
    ["entités hexadécimales, sans point-virgule", { html: html({ robots: "no&#X0069ndex" }) }],
    ["échappement unicode", { html: html({ plus: '<script>x("\\u006eoindex")</script>' }) }],
    ["échappement hexadécimal", { html: html({ plus: '<script>x("\\x6eoindex")</script>' }) }],
    [
      "none par script",
      { html: html({ plus: '<script>x({"content":"none","name":"robots"})</script>' }) },
    ],
    [
      "none par script, guillemets échappés",
      {
        html: html({ plus: '<script>x("name\\":\\"googlebot\\",\\"content\\":\\"none")</script>' }),
      },
    ],
    [
      "redirection par script",
      { html: html({ plus: '<script>location.replace("/fr/roi")</script>' }) },
    ],
    [
      "none dans une balise coupée par une entité",
      { html: html({ plus: '<meta name="googlebot" title="&#62;" content=none>' }) },
    ],
    [
      "seconde canonique coupée par une entité",
      { html: html({ plus: '<link title="&#62;" rel="canonical" href="/fr/roi">' }) },
    ],
    ["page coupée", { html: html().replace("</html>", "") }],
    [
      "page coupée, fin citée plus haut",
      { html: html().replace("</html>", "<!-- </html> --><p>") },
    ],
    ["page vide", { html: "" }],
    [
      "canonique en commentaire seulement",
      { html: `<html><!-- <link rel="canonical" href="${URL_PAGE}"/> --></html>` },
    ],
    [
      "canonique dans un commentaire jamais fermé",
      { html: `<html><!-- <link rel="canonical" href="${URL_PAGE}"/></html>` },
    ],
    [
      "canonique dans un script seulement",
      { html: `<html><script>'<link rel="canonical" href="${URL_PAGE}"/>'</script></html>` },
    ],
    [
      "seconde canonique en entités",
      { html: html({ plus: '<link rel="&#99;anonical" href="https://site.test/fr/roi">' }) },
    ],
  ])("refuse : %s", (_nom, o) => {
    expect(lue(o)).toBe(false);
  });
});

describe("CI", () => {
  const ctl = (id: number, name: string, conclusion: string | null, app = 15368): ControleLu => ({
    id,
    name,
    status: conclusion ? "completed" : "in_progress",
    conclusion,
    app: { id: app },
  });
  const vert = CONTEXTES_EXIGES.map((n, i) => ctl(10 + i, n, "success"));

  it("verte seulement si tout est fini, réussi et complet", () => {
    expect(jugerCi(vert)).toBeNull();
    expect(jugerCi([...vert, ctl(30, "autre", "skipped")])).toBeNull();
    expect(jugerCi([...vert, ctl(30, "autre", null)])).toBe("ci_incomplete");
    expect(jugerCi([...vert, ctl(30, "autre", "cancelled")])).toBe("ci_rouge");
    expect(jugerCi([])).toBe("ci_incomplete");
  });

  it("un contexte exigé sauté, ou rendu par une autre App, ne compte pas", () => {
    const [premier, ...reste] = CONTEXTES_EXIGES;
    const autres = reste.map((n, i) => ctl(10 + i, n, "success"));
    expect(jugerCi([...autres, ctl(20, premier, "skipped")])).toBe("ci_incomplete");
    expect(jugerCi([...autres, ctl(20, premier, "success", 999)])).toBe("ci_incomplete");
  });

  it("le dernier passage de chaque contrôle compte (rouge en brouillon, puis vert ; et l'inverse)", () => {
    expect(jugerCi([ctl(1, CONTEXTES_EXIGES[1], "failure"), ...vert])).toBeNull();
    expect(jugerCi([...vert, ctl(99, CONTEXTES_EXIGES[1], "failure")])).toBe("ci_rouge");
  });
});

describe("recette éprouvée", () => {
  const v = (typePage: string, verdict: string, recette = "absente_du_plan") =>
    ({ recette, typePage, verdict }) as never;
  const juge = (l: never[], chemins = ["/fr/blog/a"]) =>
    recetteEprouvee(l, "absente_du_plan", chemins);
  it("efficace pour chaque type touché, jamais nuisible ailleurs", () => {
    expect(juge([v("article", "efficace")])).toBe(true);
    expect(juge([])).toBe(false);
    expect(juge([v("article", "non_concluant")])).toBe(false);
    expect(juge([v("article", "efficace", "redirection")])).toBe(false);
    expect(juge([v("article", "efficace"), v("accueil", "nuisible")])).toBe(false);
    expect(juge([v("article", "efficace")], ["/fr/blog/a", "/fr/guides/b"])).toBe(false);
  });
});
