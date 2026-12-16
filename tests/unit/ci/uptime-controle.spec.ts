import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = join(process.cwd(), "scripts/uptime/controler.sh");
const CLES = [
  "accueil",
  "connaissances",
  "faq",
  "galerie",
  "service-ville",
  "robots",
  "sitemap-index",
  "llms",
  "healthz",
];

let dir: string;
let fix: string;
let etat: string;
let journal: string;

function poser(cle: string, code: number | string, corps = "ok") {
  writeFileSync(join(fix, `${cle}.code`), String(code));
  writeFileSync(join(fix, `${cle}.body`), corps);
}
function toutVert() {
  for (const c of CLES) poser(c, 200);
  poser("robots", 200, "User-agent: *\nSitemap: https://x/sitemap-index.xml");
  poser("sitemap-index", 200, "<sitemapindex></sitemapindex>");
  poser("www", 301);
  writeFileSync(join(fix, "www.location"), "https://axion-ia.com/fr");
  poser("www-cible", 200);
}
function lancer() {
  return spawnSync("bash", [SCRIPT], {
    env: {
      ...process.env,
      UPTIME_FIXTURES: fix,
      UPTIME_ETAT: etat,
      UPTIME_ENVOI: join(dir, "envoi.sh"),
    },
    encoding: "utf8",
  });
}
const messages = () =>
  existsSync(journal) ? readFileSync(journal, "utf8").split("\n").filter(Boolean) : [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "uptime-"));
  fix = join(dir, "fix");
  etat = join(dir, "etat");
  journal = join(dir, "messages.log");
  execFileSync("mkdir", ["-p", fix]);
  writeFileSync(join(dir, "envoi.sh"), `#!/usr/bin/env bash\necho "$1" >> "${journal}"\n`);
  chmodSync(join(dir, "envoi.sh"), 0o755);
  toutVert();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("uptime externe (P-obs-10)", () => {
  it("tout vert : sortie 0, aucune alerte", () => {
    expect(lancer().status).toBe(0);
    expect(messages()).toEqual([]);
  });

  it("robots.txt en 200 sans 'Sitemap:' = échec (alerte au 2e passage)", () => {
    poser("robots", 200, "User-agent: *\nDisallow:");
    lancer();
    expect(messages()).toEqual([]);
    expect(lancer().status).toBe(1);
    expect(messages()).toEqual(["/robots.txt 200"]);
  });

  it("un seul 503 = pas d'alerte ; deux de suite = une alerte (chemin + code)", () => {
    poser("faq", 503);
    expect(lancer().status).toBe(0);
    expect(messages()).toEqual([]);
    expect(lancer().status).toBe(1);
    expect(messages()).toEqual(["/fr/faq/agent-ia-definition 503"]);
    lancer(); // pas de répétition
    expect(messages()).toHaveLength(1);
  });

  it("un 503 isolé suivi d'un retour au vert remet le compteur à zéro", () => {
    poser("faq", 503);
    lancer();
    toutVert();
    lancer();
    poser("faq", 503);
    lancer();
    expect(messages()).toEqual([]);
  });

  it("robots.txt en 5xx = échec", () => {
    poser("robots", 502, "Sitemap: x");
    lancer();
    lancer();
    expect(messages()).toEqual(["/robots.txt 502"]);
  });

  it("llms.txt vide = échec ; sitemap sans <sitemapindex = échec", () => {
    poser("llms", 200, "");
    poser("sitemap-index", 200, "<urlset/>");
    lancer();
    lancer();
    expect(messages().sort()).toEqual(["/llms.txt 200", "/sitemap-index.xml 200"]);
  });

  it("http://www qui redirige en deux sauts = échec", () => {
    poser("www-cible", 301);
    lancer();
    lancer();
    expect(messages()).toEqual(["http://www/fr 301"]);
  });
});
