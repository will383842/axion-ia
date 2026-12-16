// Les drapeaux et variables du pilotage SEO doivent pouvoir être posés par les workflows prévus
// (listes fermées), sans qu'aucune valeur n'apparaisse dans un journal.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const variable = readFileSync(".github/workflows/coolify-poser-variable.yml", "utf8");

const DRAPEAUX = ["CITABILITE_ENABLED", "BING_RELEVE_ENABLED", "MAJ_ARTICLES_OPPORTUNITES"];
// Interrupteurs propres des tâches du worker (lus par le worker seulement) : cible « worker ».
const DRAPEAUX_WORKER = [
  "CONTENT_PILOTAGE_ALERTES",
  "CONTROLE_IMAGES_ENABLED",
  "CONTROLE_PUBLICATION_ENABLED",
  "EXPLORATION_DOSSIERS_ENABLED",
  "EXPLORATION_MAISON_ENABLED",
  "EXPLORATION_STATS_GSC_ENABLED",
  "GSC_APPARENCES_ENABLED",
  "GSC_TYPES_ENABLED",
  "HOTE_ENABLED",
  "INDEXATION_CANONIQUE_ALERT_ENABLED",
  "LIENS_PILOTAGE_ENABLED",
  "PROSPECTS_OBJECTIFS_ENABLED",
  "SEO_BATTEMENT_ENABLED",
  "SEO_COHERENCE_PLAN_ENABLED",
  "SEO_EMPREINTES_ENABLED",
  "SEO_INVENTAIRE_ENABLED",
  "SEO_SONDES_ENABLED",
  "SOURCES_SITE_ENABLED",
  "SOURCES_SITE_INDEXNOW_ENABLED",
  "TENDANCES_INDEXATION_ENABLED",
  "SEO_INSPECTION_HORS_LISTE_ENABLED",
  "EXPLORATION_SONDEUR_ROBOTS_ENABLED",
];
// Lu par la console du site seulement.
const DRAPEAUX_SITE = ["GSC_SITEMAPS_LECTURE_ENABLED", "SEO_IMPORT_GSC_ENABLED"];
const runbook = readFileSync("docs/runbooks/R37-pilotage-seo-interrupteurs.md", "utf8");
const VARIABLES = [
  "CLOUDFLARE_ZONE_ID",
  "CLOUDFLARE_ANALYTICS_TOKEN",
  "PANEL_GEO_OPENAI_API_KEY",
  "PANEL_GEO_PERPLEXITY_API_KEY",
  "PANEL_GEO_GEMINI_API_KEY",
  "SEO_EQUIPE_JETON",
];
const VARIABLES_WORKER = VARIABLES.filter((k) => k !== "SEO_EQUIPE_JETON");
// Clés lues par le worker seulement : jamais écrites sur l'application web.
const CLES_WORKER_SEULEMENT = VARIABLES.filter((k) => k.startsWith("PANEL_GEO_"));

/** Corps (sans les commentaires de tête) d'une étape du workflow, de « - name: <debut> » à la suivante. */
function etape(debut: string): string {
  const i = variable.indexOf(`- name: ${debut}`);
  expect(i, debut).toBeGreaterThan(-1);
  const j = variable.indexOf("\n      - name:", i + 1);
  const k = variable.indexOf("\n      # ", i + 1);
  const fin = [j, k].filter((x) => x > -1);
  return variable.slice(i, fin.length ? Math.min(...fin) : undefined);
}

describe("drapeaux du pilotage SEO dans coolify-drapeau.yml", () => {
  it.each(DRAPEAUX)("%s est dans la liste fermée, une seule fois", (cle) => {
    expect(drapeau.match(new RegExp(`^\\s+- "${cle}"$`, "gm"))?.length).toBe(1);
  });
  it.each(DRAPEAUX)("%s ne se pose que sur « les-deux »", (cle) => {
    expect(drapeau).toMatch(/CITABILITE_ENABLED\|BING_RELEVE_ENABLED\|MAJ_ARTICLES_OPPORTUNITES/);
    expect(drapeau).toContain(cle);
    expect(drapeau).toContain(
      '(CITABILITE_ENABLED|BING_RELEVE_ENABLED|MAJ_ARTICLES_OPPORTUNITES)$ ]] && [ "$CIBLE" != "les-deux" ]',
    );
  });
  it("la validation reste true/false pour ces clés (aucune branche libre)", () => {
    expect(drapeau).toContain(
      '[[ "$VALEUR" =~ ^(true|false)$ ]] || { echo "::error::true ou false"',
    );
  });
});

describe("interrupteurs des tâches du pilotage SEO dans coolify-drapeau.yml", () => {
  it.each([...DRAPEAUX_WORKER, ...DRAPEAUX_SITE])(
    "%s est dans la liste fermée, une seule fois",
    (cle) => {
      expect(drapeau.match(new RegExp(`^\\s+- "${cle}"$`, "gm"))?.length).toBe(1);
    },
  );
  it.each(DRAPEAUX_WORKER)("%s ne se pose que sur « worker »", (cle) => {
    const motif = drapeau.match(
      /\[\[ "\$CLE" =~ \^\((CONTENT_PILOTAGE_ALERTES\|[^)]*)\)\$ \]\] && \[ "\$CIBLE" != "worker" \]/,
    );
    expect(motif, "garde worker").not.toBeNull();
    expect((motif as RegExpMatchArray)[1]!.split("|")).toContain(cle);
  });
  it("la garde worker liste exactement les interrupteurs worker", () => {
    const motif = drapeau.match(
      /\^\((CONTENT_PILOTAGE_ALERTES\|[^)]*)\)\$ \]\] && \[ "\$CIBLE" != "worker" \]/,
    );
    expect((motif as RegExpMatchArray)[1]!.split("|").sort()).toEqual([...DRAPEAUX_WORKER].sort());
  });
  it.each(DRAPEAUX_SITE)("%s ne se pose que sur « site »", (cle) => {
    expect(drapeau).toContain(`[ "$CLE" = "${cle}" ] && [ "$CIBLE" != "site" ]`);
  });
  it.each([...DRAPEAUX_WORKER, ...DRAPEAUX_SITE])(
    "%s n'a aucune branche de validation propre (true/false seulement)",
    (cle) => {
      // Les seules occurrences hors liste fermée sont les gardes de cible.
      const lignes = drapeau.split("\n").filter((l) => l.includes(cle) && !/^\s*(#|- ")/.test(l));
      for (const l of lignes) expect(l).toMatch(/CIBLE/);
    },
  );
  it.each([...DRAPEAUX_WORKER, ...DRAPEAUX_SITE])("%s figure au runbook R37", (cle) => {
    expect(runbook).toContain(`\`${cle}\``);
  });
});

describe("CLOUDFLARE_ANALYTICS_TOKEN (jeton de lecture, sans repli)", () => {
  it("est déclaré dans .env.example et dans src/env.ts (schéma et lecture)", () => {
    expect(readFileSync(".env.example", "utf8")).toMatch(/^CLOUDFLARE_ANALYTICS_TOKEN=$/m);
    const env = readFileSync("src/env.ts", "utf8");
    expect(env).toContain("CLOUDFLARE_ANALYTICS_TOKEN: z.string().optional()");
    expect(env).toContain("CLOUDFLARE_ANALYTICS_TOKEN: process.env.CLOUDFLARE_ANALYTICS_TOKEN");
  });
  it("le runbook R37 le nomme, et n'attribue plus à CLOUDFLARE_API_TOKEN la lecture des statistiques", () => {
    expect(runbook).toContain("CLOUDFLARE_ANALYTICS_TOKEN");
    const lignes = runbook
      .split("\n")
      .filter((l) => /EXPLORATION_(MAISON|DOSSIERS)_ENABLED/.test(l));
    for (const l of lignes) expect(l).not.toContain("CLOUDFLARE_API_TOKEN");
  });
});

describe("variables du pilotage SEO dans coolify-poser-variable.yml", () => {
  it.each(VARIABLES)("%s est dans la liste fermée, une seule fois", (cle) => {
    expect(variable.match(new RegExp(`^\\s+- ${cle}$`, "gm"))?.length).toBe(1);
  });
  it.each(VARIABLES)("%s est lue depuis le secret GitHub du même nom", (cle) => {
    expect(variable).toContain(`${cle}: \${{ secrets.${cle} }}`);
  });
  it.each(VARIABLES_WORKER)("%s est transmise au worker", (cle) => {
    const worker = variable.slice(variable.indexOf("- name: Poser sur le worker"));
    expect(worker).toContain(`${cle}: \${{ secrets.${cle} }}`);
  });
  it.each(CLES_WORKER_SEULEMENT)("%s n'est jamais écrite sur l'application web", (cle) => {
    const poser = etape("Poser la variable");
    const verifier = etape("Vérifier que la variable est bien là");
    // Le secret n'entre même pas dans l'environnement de l'étape web.
    expect(poser).not.toContain(`${cle}: `);
    // Et une garde sort avant toute écriture, dans les deux étapes web.
    for (const corps of [poser, verifier]) {
      expect(corps).toContain("Clé réservée au worker");
      expect(corps.indexOf(cle)).toBeGreaterThan(-1);
      expect(corps.indexOf("Clé réservée au worker")).toBeLessThan(corps.indexOf("curl"));
    }
  });
  it.each(CLES_WORKER_SEULEMENT)("%s est CRÉÉE sur le worker si elle y est absente", (cle) => {
    const worker = etape("Poser sur le worker");
    expect(worker).toContain(`${cle}: \${{ secrets.${cle} }}`);
    expect(worker).toMatch(new RegExp(`${cle}[^\\n]*\\) methode=POST`));
    expect(worker).toContain('-X "$methode"');
    // Le POST est réservé à la liste fermée : les autres clés restent « rien à faire ».
    expect(worker).toContain("Absente du worker : rien à faire.");
  });
  it("SEO_EQUIPE_JETON reste côté site seulement", () => {
    const worker = variable.slice(variable.indexOf("- name: Poser sur le worker"));
    expect(worker).not.toContain("SEO_EQUIPE_JETON");
  });
  it("aucune valeur n'est imprimée", () => {
    expect(variable).not.toMatch(/echo[^\n]*\$\{?valeur\}?(?!:)/);
  });
});
