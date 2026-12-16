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
  poser("www-2", 200);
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
    expect(lancer().status).toBe(0);
    expect(messages()).toEqual(["/robots.txt 200"]);
  });

  it("un seul 503 = pas d'alerte ; deux de suite = une alerte (chemin + code)", () => {
    poser("faq", 503);
    expect(lancer().status).toBe(0);
    expect(messages()).toEqual([]);
    expect(lancer().status).toBe(0);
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

  it("http://www en deux sauts vers la bonne destination = OK", () => {
    poser("www", 301);
    writeFileSync(join(fix, "www.location"), "https://www.axion-ia.com/fr");
    poser("www-2", 301);
    writeFileSync(join(fix, "www-2.location"), "https://axion-ia.com/fr");
    poser("www-3", 200);
    lancer();
    expect(lancer().status).toBe(0);
    expect(messages()).toEqual([]);
  });

  it("http://www en trois sauts, ou mauvaise destination = échec", () => {
    poser("www-2", 301);
    writeFileSync(join(fix, "www-2.location"), "https://axion-ia.com/fr");
    poser("www-3", 301);
    writeFileSync(join(fix, "www-3.location"), "https://axion-ia.com/fr");
    lancer();
    lancer();
    expect(messages()).toEqual(["http://www/fr 301"]);
    rmSync(etat, { recursive: true, force: true });
    toutVert();
    writeFileSync(join(fix, "www.location"), "https://autre.example/fr");
    lancer();
    lancer();
    expect(messages()).toEqual(["http://www/fr 301", "http://www/fr 200"]);
  });

  it("sortie 0 même en échec, avec une annotation ::error::", () => {
    poser("faq", 503);
    lancer();
    const r = lancer();
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("::error::/fr/faq/agent-ia-definition 503");
  });

  it("envoi en échec : pas d'indicateur, renvoi au passage suivant, puis plus de répétition", () => {
    writeFileSync(
      join(dir, "envoi.sh"),
      `#!/usr/bin/env bash\necho "$1" >> "${journal}"\n[ -f "${dir}/panne" ] && exit 1\nexit 0\n`,
    );
    writeFileSync(join(dir, "panne"), "");
    poser("faq", 503);
    lancer();
    lancer();
    expect(existsSync(join(etat, "faq.alerte"))).toBe(false);
    lancer(); // renvoi, encore en échec
    expect(messages()).toHaveLength(2);
    rmSync(join(dir, "panne"));
    lancer(); // renvoi réussi
    expect(messages()).toHaveLength(3);
    expect(existsSync(join(etat, "faq.alerte"))).toBe(true);
    lancer();
    expect(messages()).toHaveLength(3);
  });

  it("rétablissement : « <chemin> OK » une seule fois, indicateur effacé", () => {
    poser("faq", 503);
    lancer();
    lancer();
    toutVert();
    lancer();
    lancer();
    expect(messages()).toEqual([
      "/fr/faq/agent-ia-definition 503",
      "/fr/faq/agent-ia-definition OK",
    ]);
    expect(existsSync(join(etat, "faq.alerte"))).toBe(false);
  });
});
