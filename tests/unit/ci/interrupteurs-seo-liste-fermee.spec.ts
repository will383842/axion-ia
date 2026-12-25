// Carte « Interrupteurs » de la console (Visibilité, onglet Santé) : la liste fermée du code est égale à
// ce que coolify-drapeau.yml sait poser pour le SEO, elle ne porte ni clé, ni jeton, ni adresse, ni
// plafond, et « allumé » y veut dire la même chose que dans le code qui lit l'interrupteur.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  interrupteurAllume,
  INTERRUPTEURS_SEO,
} from "../../../src/server/seo-pilotage/interrupteurs/registre";
import { INTRODUCTIONS, themeAFusionner } from "../../../prisma/seeds/content-gen/fusion-kb-theme";

const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lecteur = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const poser = readFileSync(".github/workflows/coolify-poser-variable.yml", "utf8");

const posables = [...drapeau.matchAll(/^ {10}- "([A-Z][A-Z0-9_]+)"$/gm)].map((m) => m[1]!);
const secretsLus = JSON.parse(lecteur.match(/(\[[^\n]*\]) as \$secrets/)![1]!) as string[];
const clesPosables = [...poser.matchAll(/^ {10}- ([A-Z][A-Z0-9_]+)$/gm)].map((m) => m[1]!);
const noms = INTERRUPTEURS_SEO.map((i) => i.nom);

// Tout ce que le workflow pose SANS relever du SEO. Un nom nouveau hors de ces familles rougit ici :
// l'ajouter au registre, ou à cette liste s'il n'a rien à voir avec le SEO.
const HORS_SEO =
  /^(RESERVATION_|EN_LOCALE_|DOSSIER_|ENREGISTREMENT_VISIO_|QUESTIONNAIRE_|RAPPORT_AVANT_AUDIT_|TELEGRAM_|CRM_|REPONSES_|OPPOSITIONS_|GUIDES_|PAGE_GUIDE_|CONFIRMATIONS_|CAS_|CONTENT_(EQUIPE|PLAN|GEN|CHAINE)_|CONTENT_PLAN_365$|CONTACTS_|SONDE_LIVRAISON_|SYNCHRO_|ORIGINES_|APPORTEUR_|MAINTENANCE_SITE$|CONTENU_|BLOG_GABARITS_)/;
// Un nombre d'articles par jour, pas un interrupteur.
const PAS_UN_INTERRUPTEUR = ["MAJ_ARTICLES_PAR_JOUR"];

/** Cible imposée par les gardes du workflow ; aucune garde = les deux. */
function cibleImposee(nom: string): string {
  const re =
    /if \[\[? "\$CLE" (?:=~ \^\(?([^$]*?)\)?\$|= "([A-Z0-9_]+)") \]\]? && \[ "\$CIBLE" != "([a-z-]+)" \]/g;
  for (const m of drapeau.matchAll(re)) {
    if ((m[1] ?? m[2] ?? "").split("|").includes(nom)) return m[3]!;
  }
  return "les-deux";
}

describe("liste fermée des interrupteurs SEO", () => {
  it("égale à ce que coolify-drapeau.yml sait poser pour le SEO, sans doublon", () => {
    const attendus = posables.filter((k) => !HORS_SEO.test(k) && !PAS_UN_INTERRUPTEUR.includes(k));
    expect(attendus.length).toBeGreaterThan(100);
    expect([...noms].sort()).toEqual([...attendus].sort());
    expect(new Set(noms).size).toBe(noms.length);
  });

  it("chaque interrupteur annonce la cible que le workflow impose", () => {
    for (const i of INTERRUPTEURS_SEO) expect(i.cible, i.nom).toBe(cibleImposee(i.nom));
  });

  it("jamais une clé, un jeton, une adresse ni un plafond", () => {
    const interdit =
      /(^|_)(KEY|TOKEN|SECRET|PASSWORD|DSN|URL|URI|UUID|ID|KID|JSON|EMAIL|ADRESSES?|PLAFOND|USD|EUR|BUDGET|PAR_JOUR|MAX|LIMITE|SLUG|CHAT|DEPUIS|CSV|LOG)(_|$)/;
    expect(noms.filter((n) => interdit.test(n))).toEqual([]);
    expect(noms.filter((n) => secretsLus.includes(n) || clesPosables.includes(n))).toEqual([]);
  });

  it("libellés en français simple, tous différents, sans nom technique", () => {
    const libelles = INTERRUPTEURS_SEO.map((i) => i.libelle);
    expect(new Set(libelles).size).toBe(libelles.length);
    for (const l of libelles) {
      expect(l.length, l).toBeLessThanOrEqual(70);
      expect(l, l).toMatch(/^[A-ZÉÀ]/);
      expect(l, l).not.toMatch(
        /_|(?<!\p{L})(worker|PR|JSON|CI|API|noindex|canonique|sitemap)(?!\p{L})/u,
      );
    }
  });
});

describe("« allumé » suit la règle de lecture du code", () => {
  it("seul « true » exact allume", () => {
    for (const { nom } of INTERRUPTEURS_SEO) {
      if (nom === "KB_FACT_FUSION_THEMES") continue;
      expect(interrupteurAllume(nom, { [nom]: "true" }), nom).toBe(true);
      for (const v of ["TRUE", " true", "true ", "1", "false", "", undefined]) {
        expect(interrupteurAllume(nom, { [nom]: v }), `${nom}=${String(v)}`).toBe(false);
      }
    }
  });

  it("le code compare bien chacun à « true » exact, sans autre lecture", () => {
    const r = spawnSync(
      "git",
      ["grep", "-hE", "[A-Z0-9]+_[A-Z0-9_]+", "--", "src/**/*.ts", "src/**/*.tsx", ":!*.spec.*"],
      { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
    );
    const code = r.stdout.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
    for (const { nom } of INTERRUPTEURS_SEO) {
      if (nom === "KB_FACT_FUSION_THEMES") continue;
      const lignes = code.filter((l) => new RegExp(`\\b${nom}\\b`).test(l));
      expect(
        lignes.some((l) => new RegExp(`${nom}"?\\]?\\s*[!=]==\\s*"true"`).test(l)),
        `${nom} : aucune comparaison à "true" exact`,
      ).toBe(true);
      const autres = lignes.filter((l) =>
        new RegExp(
          `${nom}"?\\]?\\s*(\\?\\.|\\.|\\?\\?|\\|\\||[!=]==?(?![\\s=]*"true"|true\\b))|(Boolean|Number)\\([^)]*${nom}`,
        ).test(l),
      );
      expect(autres, nom).toEqual([]);
    }
  });

  it("regroupement d'un thème : même verdict que le code qui le lit", () => {
    const cas = [
      ...Object.keys(INTRODUCTIONS),
      " ai-act ",
      "ai-act,",
      "ai-act,web",
      "true",
      "",
      "x",
    ];
    for (const v of [...cas, undefined]) {
      const env = { KB_FACT_FUSION_THEMES: v };
      expect(interrupteurAllume("KB_FACT_FUSION_THEMES", env), String(v)).toBe(
        themeAFusionner(env) !== null,
      );
    }
  });
});
