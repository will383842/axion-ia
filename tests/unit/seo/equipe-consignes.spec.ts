// @vitest-environment node
/**
 * Lot 13 du plan « équipe SEO/GEO » : les consignes de l'équipe.
 *
 * - les onze rôles existent et déclarent chacun leur `model:` ;
 * - le chef (R0) et le relecteur (R8) sont Opus ;
 * - aucun rôle Haiku n'a d'outil qui écrit du code ;
 * - aucune consigne ne contient le nom de la ville du siège ;
 * - les exigences du dirigeant sont écrites noir sur blanc dans CONSIGNE.md et GARDE-FOUS.md.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const racine = process.cwd();
const DOSSIER_AGENTS = join(racine, ".claude/agents");
const CONSIGNE = "docs/equipe-seo-geo/CONSIGNE.md";
const GARDE_FOUS = "docs/equipe-seo-geo/GARDE-FOUS.md";

const ROLES: Record<string, "opus" | "sonnet" | "haiku"> = {
  "seo-chef": "opus",
  "seo-performances": "sonnet",
  "seo-indexation": "sonnet",
  "seo-donnees-structurees": "sonnet",
  "seo-signaux-web": "sonnet",
  "seo-liens": "sonnet",
  "seo-geo": "sonnet",
  "seo-contenus": "sonnet",
  "seo-relecteur": "opus",
  "seo-greffier": "haiku",
  "seo-vigie": "haiku",
};

const OUTILS_QUI_ECRIVENT = ["Edit", "Write", "MultiEdit", "NotebookEdit"];

const lire = (rel: string) => readFileSync(join(racine, rel), "utf8");

function enTete(contenu: string): Record<string, string> {
  const bloc = /^---\n([\s\S]*?)\n---\n/.exec(contenu);
  if (!bloc) return {};
  const champs: Record<string, string> = {};
  for (const ligne of (bloc[1] ?? "").split("\n")) {
    const m = /^([a-zA-Z_-]+):\s*(.*)$/.exec(ligne);
    const [, cle, valeur] = m ?? [];
    if (cle && valeur !== undefined) champs[cle] = valeur.trim();
  }
  return champs;
}

const fichiersAgentsSeo = () =>
  readdirSync(DOSSIER_AGENTS)
    .filter((f) => f.startsWith("seo-") && f.endsWith(".md"))
    .map((f) => `.claude/agents/${f}`);

const toutesLesConsignes = () => [...fichiersAgentsSeo(), CONSIGNE, GARDE_FOUS];

describe("équipe SEO/GEO : définitions des rôles", () => {
  it("les onze rôles existent, et rien de plus", () => {
    const presents = fichiersAgentsSeo()
      .map((f) => f.replace(".claude/agents/", "").replace(/\.md$/, ""))
      .sort();
    expect(presents).toEqual(Object.keys(ROLES).sort());
  });

  for (const [nom, modele] of Object.entries(ROLES)) {
    it(`${nom} déclare name, description, tools et model: ${modele}`, () => {
      const champs = enTete(lire(`.claude/agents/${nom}.md`));
      expect(champs.name).toBe(nom);
      expect(champs.description?.length ?? 0).toBeGreaterThan(20);
      expect(champs.tools?.length ?? 0).toBeGreaterThan(0);
      expect(champs.model).toBe(modele);
    });
  }

  it("le chef (R0) et le relecteur (R8) sont Opus", () => {
    expect(enTete(lire(".claude/agents/seo-chef.md")).model).toBe("opus");
    expect(enTete(lire(".claude/agents/seo-relecteur.md")).model).toBe("opus");
  });

  it("aucun rôle Haiku n'écrit de code (aucun outil d'écriture)", () => {
    for (const f of fichiersAgentsSeo()) {
      const champs = enTete(lire(f));
      if (champs.model !== "haiku") continue;
      const outils = (champs.tools ?? "").split(",").map((o) => o.trim());
      for (const interdit of OUTILS_QUI_ECRIVENT) {
        expect(outils, `${f} ne doit pas avoir ${interdit}`).not.toContain(interdit);
      }
    }
  });

  it("chaque rôle renvoie à CONSIGNE.md et GARDE-FOUS.md", () => {
    for (const f of fichiersAgentsSeo()) {
      const texte = lire(f);
      expect(texte, f).toContain(CONSIGNE);
      expect(texte, f).toContain(GARDE_FOUS);
    }
  });
});

describe("équipe SEO/GEO : consignes communes", () => {
  it("CONSIGNE.md et GARDE-FOUS.md existent", () => {
    expect(existsSync(join(racine, CONSIGNE))).toBe(true);
    expect(existsSync(join(racine, GARDE_FOUS))).toBe(true);
  });

  it("aucune consigne ne contient le nom de la ville du siège", () => {
    for (const f of toutesLesConsignes()) {
      expect(lire(f), f).not.toMatch(/grenoble/i);
    }
  });

  for (const doc of [CONSIGNE, GARDE_FOUS]) {
    it(`${doc} écrit les exigences du dirigeant`, () => {
      const t = lire(doc);
      // (a) deux modes, un seul jeu de consignes
      expect(t).toMatch(/un seul jeu de consignes/i);
      expect(t).toMatch(/forfait Max/);
      expect(t).toMatch(/lundi/i);
      expect(t).toMatch(/crédits API/);
      expect(t).toMatch(/mardi/i);
      // (b) clés vérifiées avant de dépenser, bascule, alerte, jamais d'échec silencieux
      expect(t).toMatch(/compte A/);
      expect(t).toMatch(/compte B/);
      expect(t).toMatch(/3e compte/);
      expect(t).toMatch(/credit balance/);
      expect(t).toMatch(/Telegram/);
      expect(t).toContain("toutes les clés API sont vides");
      expect(t).toMatch(/`echoue`/);
      expect(t).toMatch(/jamais d'échec silencieux/i);
      // (c) aucune fusion
      expect(t).toMatch(/aucune fusion par l'équipe/i);
      // (f) partout en France
      expect(t).toContain("partout en France");
    });
  }

  it("GARDE-FOUS.md interdit les fichiers sensibles et tient le budget Web Vitals", () => {
    const t = lire(GARDE_FOUS);
    for (const interdit of [
      ".github",
      "Dockerfile",
      "package.json",
      "pnpm-lock.yaml",
      ".env",
      "stub.invalid",
    ]) {
      expect(t).toContain(interdit);
    }
    expect(t).toMatch(/requête de recherche/);
    expect(t).toMatch(/chiffre de trafic/);
    expect(t).toMatch(/AGENTS\.md/);
    expect(t).toMatch(/Tout recul = arrêt et question au dirigeant/);
  });

  it("CONSIGNE.md décrit le déroulé complet d'un passage", () => {
    const t = lire(CONSIGNE);
    for (const etape of [
      "Prise du verrou de semaine",
      "Lecture du dossier de passage",
      "Analyses",
      "Les PR",
      "Relecture après CI verte",
      "Rapport privé",
      "Libération du verrou",
    ]) {
      expect(t).toContain(etape);
    }
  });
});
