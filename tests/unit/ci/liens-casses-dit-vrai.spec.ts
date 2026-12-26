/**
 * `liens-casses.yml` : les VRAIS scripts du workflow, joués par bash, sur un petit site local et sur des
 * rapports à la forme exacte de lychee 0.24.2. Une panne de l'outil ne doit jamais se lire « aucun lien
 * cassé », et le nombre écrit doit être celui que la console sait lire.
 */
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { lireCompteLiens } from "@/server/seo-pilotage/ci-releve/lecture";
import { codeYaml } from "./lire-un-workflow";

const CHEMIN = ".github/workflows/liens-casses.yml";
const YAML = codeYaml(CHEMIN);

/** Le corps d'une étape (jusqu'à la suivante). */
function etape(nom: string): string {
  const debut = YAML.indexOf(`- name: ${nom}`);
  if (debut === -1) throw new Error(`étape absente : ${nom}`);
  const fin = YAML.indexOf("\n      - name:", debut + 1);
  return YAML.slice(debut, fin === -1 ? undefined : fin);
}
/** Le script d'une étape `run: |`, tel que GitHub le donne à bash. */
function script(nom: string): string {
  const corps = readFileSync(path.join(process.cwd(), CHEMIN), "utf8");
  const debut = corps.indexOf(`- name: ${nom}`);
  const run = corps.indexOf("run: |\n", debut) + "run: |\n".length;
  const lignes = corps.slice(run).split("\n");
  const fin = lignes.findIndex((l) => l.trim() !== "" && !l.startsWith("          "));
  return (fin === -1 ? lignes : lignes.slice(0, fin)).map((l) => l.slice(10)).join("\n");
}

function jouer(
  nom: string,
  env: Record<string, string>,
  fichiers: Record<string, string> = {},
): Promise<{ code: number; sortie: string; dossier: string }> {
  const dossier = mkdtempSync(path.join(tmpdir(), "liens-casses-"));
  for (const [f, c] of Object.entries(fichiers)) writeFileSync(path.join(dossier, f), c);
  return new Promise((ok) => {
    execFile(
      "bash",
      ["-c", script(nom)],
      {
        cwd: dossier,
        env: {
          NODE_ENV: "test",
          PATH: process.env["PATH"] ?? "",
          NO_PROXY: "*",
          GITHUB_ENV: path.join(dossier, "env"),
          ...env,
        },
      },
      (e, stdout, stderr) =>
        ok({ code: e ? Number(e.code ?? 1) : 0, sortie: `${stdout}${stderr}`, dossier }),
    );
  });
}

const rapport = (n: { unique: number; reussis: number; corps?: string }) => `# Summary

| Status         | Count |
|----------------|-------|
| 🔍 Total       | 99    |
| 🔗 Unique      | ${n.unique}    |
| ✅ Successful  | ${n.reussis}    |
| ⏳ Timeouts    | 1     |
| 🚫 Errors      | 6     |

${n.corps ?? ""}`;

const FAUTES = `## Errors per input

### Errors in https://axion-ia.com/fr/a

* [404] <https://axion-ia.com/fr/x> (at 1:10) | Rejected status code: 404 Not Found
* [404] <https://axion-ia.com/fr/x> (at 1:28) | Rejected status code: 404 Not Found
* [500] <https://axion-ia.com/fr/p> (at 1:28) | Rejected status code: 500
* [403] <https://axion-ia.com/fr/refus> (at 1:28) | Rejected status code: 403
* [ERROR] <https://mort.example/> (at 1:2) | Network error
* [999] <https://www.linkedin.com/company/x> (at 1:86) | Rejected status code: 999

### Errors in https://axion-ia.com/fr/b

* [404] <https://axion-ia.com/fr/x> (at 1:10) | Error (cached)

## Timeouts per input

### Timeouts in https://axion-ia.com/fr/a

* [TIMEOUT] <https://lent.example/> (at 1:125) | Request timed out
* [429] <https://axion-ia.com/fr/trop> (at 1:125) | Rejected status code: 429
`;
const compter = (code: string, contenu: string | null, enErreur = "0") =>
  jouer(
    "Compter les liens cassés",
    { CODE_LYCHEE: code, PAGES_EN_ERREUR: enErreur, SITE: "https://axion-ia.com" },
    { "pages.txt": "a\nb\n", ...(contenu === null ? {} : { "lychee-rapport.md": contenu }) },
  );
/** Ce que GitHub range dans `message`, que la console relit. */
const annotation = (sortie: string) =>
  /^::(notice|warning) title=[^:]+::(.*)$/m.exec(sortie)?.slice(1) ?? [];

describe("liens-casses.yml : configuration", () => {
  const explorer = etape("Explorer le site public");

  it("la sortie est déclarée UNE fois (l'action refuse `--output` dans args et s'arrête sans rien lire)", () => {
    expect(explorer).toMatch(/^ {10}output: lychee-rapport\.md$/m);
    expect(explorer).not.toMatch(/--output[ =]/);
    expect(explorer).not.toMatch(/--format[ =]/);
  });

  it("les pages viennent du plan du site, et les adresses coûteuses ne sont jamais ouvertes", () => {
    expect(explorer).toContain("--files-from pages.txt");
    expect(explorer).toContain("telecharger");
    expect(explorer).toContain("reserver");
  });

  it("une limite de débit (429) n'est jamais comptée comme un lien en bon état", () => {
    expect(explorer).toMatch(/--accept [\d,]+$/m);
    expect(explorer).not.toMatch(/--accept [\d,]*429/);
  });

  it("ne rougit aucune PR : ni déclencheur de PR, ni `push`, ni échec sur un lien cassé", () => {
    expect(YAML).not.toMatch(/pull_request|merge_group|^ {2}push:/m);
    expect(YAML).toMatch(/^ {4}continue-on-error: true$/m);
    expect(explorer).toMatch(/^ {10}fail: false$/m);
  });
});

describe("liens-casses.yml : compter les liens cassés", () => {
  it("compte chaque adresse une fois ; refus d'un autre site et délais à part ; la console relit le nombre", async () => {
    const r = await compter("2", rapport({ unique: 40, reussis: 33, corps: FAUTES }), "1");
    expect(r.code, r.sortie).toBe(0);
    const [niveau, message] = annotation(r.sortie);
    expect(niveau).toBe("warning");
    // /fr/x, /fr/p, /fr/refus (NOTRE site qui refuse est une faute) et le site mort.
    expect(lireCompteLiens(message)).toEqual({
      casses: 4,
      adresses: 40,
      pages: 2,
      pagesEnErreur: 1,
      refus: 1,
      delais: 2,
    });
  });

  it("aucune faute : un vrai zéro, écrit", async () => {
    const r = await compter("0", rapport({ unique: 40, reussis: 40 }));
    expect(r.code, r.sortie).toBe(0);
    const [niveau, message] = annotation(r.sortie);
    expect(niveau).toBe("notice");
    expect(lireCompteLiens(message)).toMatchObject({ casses: 0, adresses: 40 });
  });

  it.each([
    ["lychee a planté (code 1)", "1", rapport({ unique: 40, reussis: 40 })],
    [
      "lychee a planté après un début de rapport",
      "1",
      rapport({ unique: 40, reussis: 33, corps: FAUTES }),
    ],
    ["mauvaise configuration (code 3)", "3", rapport({ unique: 40, reussis: 40 })],
    ["aucun code rendu", "", rapport({ unique: 40, reussis: 40 })],
    ["rapport absent", "0", null],
    ["rapport vide", "0", ""],
    ["rapport sans tableau", "0", "# Summary\n"],
    ["aucun lien n'a répondu", "2", rapport({ unique: 40, reussis: 0, corps: FAUTES })],
    [
      "le site limite le débit : rien n'est vérifié",
      "2",
      rapport({
        unique: 40,
        reussis: 5,
        corps: Array.from(
          { length: 30 },
          (_, i) => `* [429] <https://axion-ia.com/fr/${i}> (at 1:1) | Too Many Requests`,
        ).join("\n"),
      }),
    ],
    ["des fautes annoncées mais introuvables", "2", rapport({ unique: 40, reussis: 30 })],
  ])("%s : job rouge, aucun nombre", async (_n, code, contenu) => {
    const r = await compter(code, contenu);
    expect(r.code).not.toBe(0);
    expect(r.sortie).toContain("::error::");
    expect(r.sortie).not.toContain("liens-casses=");
  });
});

describe("liens-casses.yml : une page par famille", () => {
  let serveur: Server;
  let site = "";
  let pages: string[] = [];
  let enErreur = new Set<string>();
  let indexEnPanne = false;

  beforeAll(async () => {
    serveur = createServer((q, r) => {
      const u = q.url ?? "/";
      const xml = (l: string[]) => l.map((x) => `<loc>${site}${x}</loc>`).join("\n");
      if (u === "/sitemap-index.xml") {
        r.statusCode = indexEnPanne ? 403 : 200;
        r.end(xml(["/sitemaps/pages.xml", "/sitemaps/images-fr.xml"]));
      } else if (u === "/sitemaps/pages.xml") r.end(xml(pages));
      else {
        r.statusCode = u.startsWith("/sitemaps/") ? 500 : enErreur.has(u) ? 404 : 200;
        r.end("ok");
      }
    });
    await new Promise<void>((ok) => serveur.listen(0, "127.0.0.1", ok));
    site = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
  });
  afterAll(() => void serveur.close());

  const FAMILLES = Array.from({ length: 22 }, (_, i) => `/fr/famille${i}/a`);
  const choisir = () => jouer("Choisir une page par famille", { SITE: site });

  it("garde la première page de chaque famille, écarte et compte une page en erreur", async () => {
    pages = ["/fr", "/fr/blog", "/fr/blog/un", "/fr/blog/deux", "/fr/blog/theme/x", ...FAMILLES];
    enErreur = new Set(["/fr/famille3/a"]);
    indexEnPanne = false;
    const r = await choisir();
    expect(r.code, r.sortie).toBe(0);
    const choisies = readFileSync(path.join(r.dossier, "pages.txt"), "utf8").trim().split("\n");
    expect(choisies.map((u) => u.slice(site.length))).toEqual([
      "/fr",
      "/fr/blog",
      "/fr/blog/un",
      "/fr/blog/theme/x",
      ...FAMILLES.filter((f) => f !== "/fr/famille3/a"),
    ]);
    expect(readFileSync(path.join(r.dossier, "env"), "utf8")).toBe("PAGES_EN_ERREUR=1\n");
    expect(r.sortie).toContain("/fr/famille3/a");
  });

  it("plan refusé ou presque vide : job rouge, l'exploration ne part pas", async () => {
    indexEnPanne = true;
    expect((await choisir()).code).not.toBe(0);
    indexEnPanne = false;
    pages = ["/fr", "/fr/blog"];
    const r = await choisir();
    expect(r.code).not.toBe(0);
    expect(r.sortie).toContain("n'ont pas été contrôlés");
  });
});
