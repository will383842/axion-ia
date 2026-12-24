// @vitest-environment node
/**
 * Lot 13 du plan « équipe SEO/GEO » : les consignes de l'équipe.
 *
 * - les douze rôles (G11 : fusions, R11 prospects, R12 auditeur, R13 extracteur) existent et déclarent chacun leur `model:` ;
 * - P-autonomie-4 : les lecteurs de contenu non fiable (R6, R11, R12, R13) n'ont ni Bash, ni Edit, ni Write ;
 * - le chef (R0) et le relecteur (R8) sont Opus ;
 * - aucun rôle Haiku n'a d'outil qui écrit du code ;
 * - aucune consigne ne contient le nom de la ville du siège ;
 * - les exigences du dirigeant sont écrites noir sur blanc dans CONSIGNE.md et GARDE-FOUS.md.
 */
import { spawnSync } from "node:child_process";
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
  "seo-technique-page": "sonnet",
  "seo-liens": "sonnet",
  "seo-geo": "sonnet",
  "seo-contenus": "sonnet",
  "seo-relecteur": "opus",
  "seo-greffier-vigie": "haiku",
  "seo-prospects": "sonnet",
  "seo-auditeur": "opus",
  "seo-extracteur": "haiku",
};

/** P-autonomie-4 : rôles qui lisent du contenu de tiers. Ni Bash, ni écriture. */
const LECTEURS_NON_FIABLES = ["seo-geo", "seo-prospects", "seo-auditeur", "seo-extracteur"];
const OUTILS_INTERDITS_AUX_LECTEURS = ["Bash", "Edit", "Write", "MultiEdit", "NotebookEdit"];

/** Rôles supprimés par la fusion G11 : leur nom ne doit plus apparaître dans docs/ ni .github/. */
const ROLES_SUPPRIMES = [
  "seo-vigie",
  "seo-signaux-web",
  "seo-donnees-structurees",
  /seo-greffier(?!-vigie)/,
];

const OUTILS_QUI_ECRIVENT = ["Edit", "Write", "MultiEdit", "NotebookEdit"];

const lire = (rel: string) => readFileSync(join(racine, rel), "utf8");

function fichiersDe(dossier: string): string[] {
  const sortie: string[] = [];
  for (const e of readdirSync(join(racine, dossier), { withFileTypes: true })) {
    const rel = `${dossier}/${e.name}`;
    if (e.isDirectory()) sortie.push(...fichiersDe(rel));
    else sortie.push(rel);
  }
  return sortie;
}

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
  it("les douze rôles existent, et rien de plus", () => {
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

  it("l'auditeur (R12) n'a ni Edit ni Write, parle de forfait et n'est jamais lancé en secours", () => {
    const texte = lire(".claude/agents/seo-auditeur.md");
    const outils = (enTete(texte).tools ?? "").split(",").map((o) => o.trim());
    for (const interdit of OUTILS_QUI_ECRIVENT) expect(outils).not.toContain(interdit);
    expect(texte).toMatch(/forfait/);
    expect(texte).toMatch(/jamais en secours/);
    expect(enTete(texte).model).toBe("opus");
  });

  it("le prospects (R11) cite le budget Web Vitals d'AGENTS.md et exclut les données personnelles", () => {
    const texte = lire(".claude/agents/seo-prospects.md");
    expect(texte).toContain("AGENTS.md");
    expect(texte).toMatch(/LCP ≤ 1 800 ms/);
    expect(texte).toMatch(/INP ≤ 100 ms/);
    expect(texte).toMatch(/Aucune donnée personnelle/);
  });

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

describe("équipe SEO/GEO : aucune consigne ne promet un champ qui n'existe pas encore", () => {
  it("l'onglet Prospects du dossier et le budget du verrou sont marqués « à venir » (L9, L6)", () => {
    expect(lire(".claude/agents/seo-prospects.md")).toMatch(
      /onglet Prospects[^\n]*à venir avec L9/,
    );
    expect(lire(".claude/agents/seo-chef.md")).toMatch(/budget restant[^\n]*à venir avec L6/);
  });
  it("les plafonds jour et semaine sont dits non appliqués tant que L6/L7 ne sont pas en ligne", () => {
    const c = lire("docs/equipe-seo-geo/CONSIGNE.md");
    expect(c).toMatch(/écrits, pas appliqués par le code/);
    expect(c).toMatch(/Coût par jour[^\n]*à venir avec L6\/L7/);
    expect(c).toMatch(/Coût par semaine[^\n]*à venir avec L6\/L7/);
  });
  it("« aucun fichier écrit par Bash » est présenté comme une consigne, pas comme une garde", () => {
    for (const r of ["seo-greffier-vigie"]) {
      expect(lire(`.claude/agents/${r}.md`)).toMatch(/consigne, pas une garde technique/);
    }
  });
});

describe("équipe SEO/GEO : contenu non fiable (P-autonomie-4)", () => {
  const outilsDe = (nom: string) =>
    (enTete(lire(`.claude/agents/${nom}.md`)).tools ?? "").split(",").map((o) => o.trim());

  for (const nom of LECTEURS_NON_FIABLES) {
    it(`${nom} n'a ni Bash, ni Edit, ni Write`, () => {
      const outils = outilsDe(nom);
      for (const interdit of OUTILS_INTERDITS_AUX_LECTEURS) {
        expect(outils, `${nom} ne doit pas avoir ${interdit}`).not.toContain(interdit);
      }
    });
  }

  it("l'extracteur n'a que Read, et interdit explicitement Bash, Edit, Write et Agent", () => {
    const champs = enTete(lire(".claude/agents/seo-extracteur.md"));
    expect(outilsDe("seo-extracteur")).toEqual(["Read"]);
    const interdits = (champs.disallowedTools ?? "").split(",").map((o) => o.trim());
    for (const o of ["Bash", "Edit", "Write", "Agent", "WebFetch"]) expect(interdits).toContain(o);
    expect(lire(".claude/agents/seo-extracteur.md")).toContain("extraction-non-fiable/v1");
  });

  it("chaque rôle seo-*.md est suivi par git (aucun n'est avalé par .gitignore)", () => {
    // Le rôle R13 a d'abord été livré ignoré par `.claude/*` : présent sur la machine de son auteur,
    // absent du dépôt. Les noms de ROLES doivent donc passer la règle d'ignorance du dépôt.
    for (const nom of Object.keys(ROLES)) {
      const r = spawnSync("git", ["check-ignore", "-q", "--no-index", `.claude/agents/${nom}.md`], {
        cwd: racine,
      });
      expect(r.status, `${nom}.md est ignoré par .gitignore`).toBe(1);
    }
  });

  it("GARDE-FOUS.md garde la section « Contenu non fiable »", () => {
    const t = lire(GARDE_FOUS);
    expect(t).toMatch(/## 4 bis\. Contenu non fiable/);
    expect(t).toMatch(/injection/);
    expect(t).toMatch(/jamais une instruction/);
    expect(t).toContain("seo-extracteur");
    expect(t).toContain("contenu-non-fiable.ts");
  });

  it("le chef fait passer le contenu de tiers par l'extracteur et le validateur", () => {
    const t = lire(".claude/agents/seo-chef.md");
    expect(t).toContain("seo-extracteur");
    expect(t).toContain("scripts/seo-equipe/valider-extraction.ts");
  });
});

describe("équipe SEO/GEO : correcteur et auditeur branchés (O5-r, O11-r)", () => {
  /** Une commande entre accents graves, ou « par `Bash` » : impossible sans l'outil Bash. */
  const DEMANDE_UNE_COMMANDE = /`(?:node|pnpm|npx|npm|git|gh|curl|bash|sh|tsx) [^`]*`|par `Bash`/;

  it("aucun rôle sans Bash n'a une consigne qui demande une commande", () => {
    for (const f of fichiersAgentsSeo()) {
      const texte = lire(f);
      const outils = (enTete(texte).tools ?? "").split(",").map((o) => o.trim());
      if (outils.includes("Bash")) continue;
      expect(texte, f).not.toMatch(DEMANDE_UNE_COMMANDE);
    }
  });

  it("l'auditeur garde Read, Grep, Glob, et aucun rôle ne gagne un outil", () => {
    expect(enTete(lire(".claude/agents/seo-auditeur.md")).tools).toBe("Read, Grep, Glob");
    expect(enTete(lire(".claude/agents/seo-chef.md")).tools).toBe("Read, Grep, Glob, Bash, Agent");
    expect(enTete(lire(".claude/agents/seo-indexation.md")).tools).toBe(
      "Read, Grep, Glob, Bash, Edit, Write",
    );
  });

  it("le chef lance l'auditeur du plan et transmet le texte à R12", () => {
    const t = lire(".claude/agents/seo-chef.md");
    expect(t).toContain("node scripts/seo-equipe/audit-plan.mjs --prive");
    expect(t).toContain("SEO_AUDIT_PLAN_ENABLED");
    expect(t).toMatch(/Jugement de l'auditeur/);
    expect(t).toMatch(/dépôt \*\*privé\*\*/);
  });

  it("le chef ne confie que les corrections de `correcteur.pr` et cite la recette", () => {
    const t = lire(".claude/agents/seo-chef.md");
    expect(t).toContain("correcteur.pr");
    expect(t).toContain("recette:<cause>");
    expect(t).toContain("scripts/ci/seo-correcteur-chemins.ts");
    expect(lire(".claude/agents/seo-indexation.md")).toContain(
      "scripts/ci/seo-correcteur-chemins.ts",
    );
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
      // Un plafond de dépense arrête, il ne fait jamais passer à un compte qui peut être payé.
      expect(t).toMatch(/\*\*plafond de dépense\*\*[^\n]*\*\*arrêt\*\*[^\n]*jamais de bascule/i);
      expect(t).not.toMatch(/limite de dépense atteinte/);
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

  it("CONSIGNE.md ne parle plus des semaines ISO paires, et R6 passe chaque semaine", () => {
    expect(lire(CONSIGNE)).not.toMatch(/semaines? ISO paires?/i);
    expect(lire(".claude/agents/seo-geo.md")).not.toMatch(/semaines? ISO paires?/i);
    expect(lire(CONSIGNE)).toMatch(/R6 \(GEO\) tourne \*\*chaque semaine\*\*/);
  });

  it("CONSIGNE.md : R12 le 1er lundi du mois au forfait seulement, R3 sur alerte", () => {
    const t = lire(CONSIGNE);
    expect(t).toMatch(/R12 \(auditeur\) tourne le \*\*premier lundi du mois\*\*/);
    expect(t).toMatch(/jamais en secours/);
    expect(t).toMatch(/R3 \(technique de page\) tourne \*\*sur alerte\*\*/);
  });

  it("CONSIGNE.md cite chaque rôle existant, et seulement des rôles existants (deux sens)", () => {
    const cites = [...lire(CONSIGNE).matchAll(/\.claude\/agents\/(seo-[a-z-]+)\.md/g)].map(
      (m) => m[1] as string,
    );
    expect([...new Set(cites)].sort()).toEqual(Object.keys(ROLES).sort());
    for (const nom of new Set(cites)) {
      expect(existsSync(join(racine, `.claude/agents/${nom}.md`)), nom).toBe(true);
    }
  });

  it("aucun nom de rôle supprimé n'apparaît dans docs/ ni .github/", () => {
    const fichiers = [
      ...fichiersDe("docs").filter((f) => /\.(md|ya?ml)$/.test(f)),
      ...fichiersDe(".github"),
    ];
    for (const f of fichiers) {
      const texte = lire(f);
      for (const nom of ROLES_SUPPRIMES) {
        const touche = typeof nom === "string" ? texte.includes(nom) : nom.test(texte);
        expect(touche, `${f} cite encore ${String(nom)}`).toBe(false);
      }
    }
  });

  it("GARDE-FOUS.md : R11 et R12 sans donnée personnelle, sans nom de concurrent", () => {
    const t = lire(GARDE_FOUS);
    expect(t).toMatch(/R11 \(prospects\) et R12 \(auditeur\)/);
    expect(t).toMatch(/Aucun nom de concurrent dans le dépôt/);
    // Dépôt public : aucun montant de plafond, seulement la liste des périodes.
    expect(t).toMatch(/Plafonds : par passage .*, par jour, par semaine et par mois/);
    expect(t).not.toMatch(/\d\s*\$/);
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
