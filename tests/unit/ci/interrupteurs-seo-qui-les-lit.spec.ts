// Carte « Interrupteurs » de la console : « sans objet » veut dire « ce côté ne lit pas cet interrupteur ».
// Le registre le déclare, ce test le vérifie dans le code : imports et appels suivis depuis le site d'un
// côté, depuis le worker de l'autre. Un rouge se corrige dans le registre (`lu`), pas ici.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  estLuPar,
  INTERRUPTEURS_SEO,
} from "../../../src/server/seo-pilotage/interrupteurs/registre";
import { analyse } from "./_qui-lit-un-interrupteur";

const RACINE = process.cwd();
const REGISTRE = "src/server/seo-pilotage/interrupteurs/registre.ts";
const PAGE = "src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/page.tsx";
const NOMS = new Set(INTERRUPTEURS_SEO.map((i) => i.nom));

/** Tout ce que Next.js lance de lui-même : le reste de `src/app` n'est lu que s'il est importé. */
const ENTREES_SITE = execFileSync("git", ["ls-files", "src"], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
})
  .split("\n")
  .filter((f) =>
    /^src\/(proxy|instrumentation|instrumentation-client|i18n\/request)\.ts$|^src\/app\/(.*\/)?(page|layout|template|route|default|loading|error|not-found|global-error|global-not-found|forbidden|unauthorized|sitemap|robots|manifest|opengraph-image|twitter-image|icon|apple-icon)\d*\.tsx?$/.test(
      f,
    ),
  );
/** Le second est lancé dans le conteneur du worker après chaque mise en ligne (`content-gen-seed.yml`). */
const ENTREES_WORKER = ["src/server/queue/worker.ts", "prisma/seeds/content-gen/index.ts"];

describe("qui lit chaque interrupteur SEO", () => {
  it("le registre dit vrai, côté site et côté worker", { timeout: 180_000 }, () => {
    expect(ENTREES_SITE.length).toBeGreaterThan(500);
    const code = analyse(RACINE, NOMS, [REGISTRE]);
    const lus = { site: code.lecteurs(ENTREES_SITE), worker: code.lecteurs(ENTREES_WORKER) };
    const ecarts: string[] = [];
    for (const i of INTERRUPTEURS_SEO) {
      for (const cote of ["site", "worker"] as const) {
        const chemin = lus[cote].get(i.nom);
        if (estLuPar(i, cote) === (chemin !== undefined)) continue;
        ecarts.push(
          chemin === undefined
            ? `${i.nom} : dit lu par le ${cote}, aucun lecteur trouvé`
            : `${i.nom} : dit « sans objet » pour le ${cote}, lu par ${chemin}`,
        );
      }
    }
    expect(ecarts).toEqual([]);
  });

  it("`lu` n'est écrit que s'il diffère de l'endroit où l'interrupteur se pose", () => {
    expect(INTERRUPTEURS_SEO.filter((i) => i.lu === i.cible).map((i) => i.nom)).toEqual([]);
  });

  it("sabotage : HOTE_ENABLED lu par la page du site est vu", { timeout: 120_000 }, () => {
    const source = readFileSync(PAGE, "utf8");
    const sabotee = source.replace(
      "await chargerInterrupteurs()",
      '(process.env["HOTE_ENABLED"] === "true" ? undefined : await chargerInterrupteurs())',
    );
    expect(sabotee).not.toBe(source);
    const cherche = new Set(["HOTE_ENABLED"]);
    expect(analyse(RACINE, cherche, [REGISTRE]).lecteurs([PAGE]).size).toBe(0);
    const vu = analyse(RACINE, cherche, [REGISTRE], { [PAGE]: sabotee }).lecteurs([PAGE]);
    expect(vu.get("HOTE_ENABLED")).toBe(PAGE);
  });
});

describe("le suiveur d'imports", () => {
  const lit = (sources: Record<string, string>) => [
    ...analyse(RACINE, new Set(["DRAPEAU_ESSAI"]), [], sources)
      .lecteurs(["src/essai/entree.ts"])
      .values(),
  ];
  const lecteur = `
    export function lire(env = process.env) { return env["DRAPEAU_ESSAI"] === "true"; }
    export const autre = 1;`;

  it.each([
    ["import direct", `import { lire } from "./lecteur"; export const x = lire();`],
    ["import renommé", `import { lire as l } from "@/essai/lecteur"; export const x = () => l();`],
    ["espace de noms", `import * as L from "./lecteur"; export const x = () => L.lire();`],
    ["import dynamique", `export const x = async () => (await import("./lecteur")).lire();`],
    [
      "dynamique déstructuré",
      `async function f() { const { lire: l } = await import("./lecteur"); }`,
    ],
    ["import().then", `export const x = () => import("./lecteur").then((m) => m.lire());`],
    ["ré-export en étoile", `import { lire } from "./relais"; export const x = lire;`],
    ["ré-export nommé", `import { relu } from "./relais"; export const x = relu;`],
    ["lecture au chargement", `import "./effet";`],
    ["lecture directe", `const { DRAPEAU_ESSAI } = process.env;`],
  ])("voit la lecture : %s", (_, entree) => {
    expect(
      lit({
        "src/essai/entree.ts": entree,
        "src/essai/lecteur.ts": lecteur,
        "src/essai/relais.ts": `export * from "./lecteur"; export { lire as relu } from "./lecteur";`,
        "src/essai/effet.ts": `if (process.env.DRAPEAU_ESSAI === "true") console.log(1);`,
      }),
    ).toHaveLength(1);
  });

  it.each([
    ["fichier importé pour une autre fonction", `import { autre } from "./lecteur"; autre;`],
    ["espace de noms, autre fonction", `import * as L from "./lecteur"; L.autre;`],
    [
      "dynamique, autre fonction",
      `async function f() { const { autre } = await import("./lecteur"); }`,
    ],
    ["type seul", `import type { lire } from "./lecteur"; export type T = typeof lire;`],
    ["commentaire", `// DRAPEAU_ESSAI\nexport const x = 1;`],
  ])("ne compte pas : %s", (_, entree) => {
    expect(lit({ "src/essai/entree.ts": entree, "src/essai/lecteur.ts": lecteur })).toEqual([]);
  });
});
