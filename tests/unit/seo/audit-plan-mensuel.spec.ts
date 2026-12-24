// @vitest-environment node
// O11-r : auditeur mensuel du plan. Entrées et sorties dans le dépôt PRIVÉ ; fixtures inventées ici.
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = join(process.cwd(), "scripts/seo-equipe/audit-plan.mjs");
let prive = "";
const poser = (rel: string, texte: string) => {
  mkdirSync(dirname(join(prive, rel)), { recursive: true });
  writeFileSync(join(prive, rel), texte);
};
const env = (actif: boolean) => ({
  ...process.env,
  SEO_AUDIT_PLAN_ENABLED: actif ? "true" : "",
});
const args = (date = "2027-02-01") => [SCRIPT, "--prive", prive, "--date", date];
const sortie = () => join(prive, "seo-outil/audits-plan/2027-02-01-ce-qui-manque.md");
const lancer = (date?: string) => execFileSync("node", args(date), { env: env(true) }).toString();

beforeEach(() => {
  prive = mkdtempSync(join(tmpdir(), "audit-plan-"));
  poser(
    "seo-outil/avancement/fiches.json",
    JSON.stringify({
      fiches: [
        { id: "A-1", titre: "Titre secret un", statut: "fait" },
        {
          id: "A-2",
          titre: "Titre secret deux",
          statut: "a_faire",
          dep: "A-1",
          date_prevue: "2027-01-10",
        },
        { id: "A-3", titre: "Titre secret trois", statut: "a_faire", dep: "A-2" },
      ],
    }),
  );
  poser(
    "seo-outil/O-couverture-totale.md",
    "| Pages · exemple | détecteur | médecin | oui |\n| Sitemaps | d | m | non couvert |\n",
  );
});
afterEach(() => rmSync(prive, { recursive: true, force: true }));

describe("O11-r : ce qui manque au plan", () => {
  it("interrupteur éteint : rien n'est écrit", () => {
    const r = spawnSync("node", args(), { env: env(false) });
    expect(r.status).toBe(0);
    expect(existsSync(sortie())).toBe(false);
  });

  it("écrit dans le dépôt privé les fiches en retard, les rapports absents et les non couverts", () => {
    lancer();
    const t = readFileSync(sortie(), "utf8");
    expect(t).toMatch(/en retard[\s\S]*A-2/);
    expect(t).toMatch(/Prêtes à lancer[\s\S]*A-2/);
    expect(t).not.toContain("A-3");
    expect(t).toMatch(/Rapports Search Console absents[\s\S]*Actions manuelles/);
    expect(t).toMatch(/non couvert[\s\S]*Sitemaps/i);
  });

  it("sans fichier d'incidents : « indisponible », jamais « aucun incident »", () => {
    lancer();
    expect(readFileSync(sortie(), "utf8")).toMatch(/## Incidents du mois\n\nindisponible/);
  });

  it("entrée illisible : « indisponible », pas zéro", () => {
    poser("seo-outil/avancement/fiches.json", "{cassé");
    lancer();
    const t = readFileSync(sortie(), "utf8");
    expect(t).toMatch(/## Fiches en retard\n\nindisponible/);
  });

  it("calendrier Google vérifié depuis plus de 30 jours : signalé", () => {
    lancer();
    expect(readFileSync(sortie(), "utf8")).toMatch(/Calendrier Google[\s\S]*à relire/);
  });

  it("la sortie standard (journal) ne porte ni titre, ni identifiant, ni chemin privé", () => {
    const journal = lancer();
    expect(journal).not.toMatch(/secret|A-2|Sitemaps|audit-plan-/);
  });

  it("refuse d'écrire dans le dépôt public", () => {
    const r = spawnSync("node", [SCRIPT, "--prive", process.cwd()], { env: env(true) });
    expect(r.status).not.toBe(0);
    expect(existsSync(join(process.cwd(), "seo-outil"))).toBe(false);
  });

  it("chemin relatif menant au dépôt public : refusé", () => {
    const r = spawnSync("node", [SCRIPT, "--prive", "tests/.."], { env: env(true) });
    expect(r.status).not.toBe(0);
    expect(existsSync(join(process.cwd(), "seo-outil"))).toBe(false);
  });

  it.each(["seo-outil", "seo-outil/audits-plan", "fichier"])(
    "lien symbolique vers le dépôt public (%s) : rien n'est écrit",
    (cas) => {
      const cible = mkdtempSync(join(process.cwd(), ".audit-cible-"));
      try {
        if (cas === "seo-outil") {
          rmSync(join(prive, "seo-outil"), { recursive: true, force: true });
          symlinkSync(cible, join(prive, "seo-outil"));
        } else if (cas === "seo-outil/audits-plan") {
          symlinkSync(cible, join(prive, "seo-outil/audits-plan"));
        } else {
          mkdirSync(dirname(sortie()), { recursive: true });
          // Cible absente : un lien pendant créerait le fichier dans le dépôt public.
          symlinkSync(join(cible, "fuite.md"), sortie());
        }
        const r = spawnSync("node", args(), { env: env(true) });
        expect(r.status).not.toBe(0);
        expect(readdirSync(cible)).toEqual([]);
      } finally {
        rmSync(cible, { recursive: true, force: true });
      }
    },
  );

  it("le chef (qui a Bash) lance ce script chaque mois ; R12 rend son jugement sans commande", () => {
    const chef = readFileSync(".claude/agents/seo-chef.md", "utf8");
    expect(chef).toContain("scripts/seo-equipe/audit-plan.mjs");
    expect(chef).toContain("SEO_AUDIT_PLAN_ENABLED");
    const auditeur = readFileSync(".claude/agents/seo-auditeur.md", "utf8");
    expect(auditeur).not.toContain("node scripts/");
    expect(auditeur).toMatch(/Jugement de l'auditeur/);
  });
});
