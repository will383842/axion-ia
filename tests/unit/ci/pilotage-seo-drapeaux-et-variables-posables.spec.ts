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
  "GSC_MARQUE_OFFICIELLE_ENABLED",
  "GSC_TYPES_ENABLED",
  "HOTE_ENABLED",
  "INDEXATION_CANONIQUE_ALERT_ENABLED",
  "LIENS_PILOTAGE_ENABLED",
  "PROSPECTS_OBJECTIFS_ENABLED",
  "SEO_ALERTES_TELEGRAM_ENABLED",
  "SEO_ALERTES_VALEUR_ENABLED",
  "SEO_BATTEMENT_ENABLED",
  "SEO_COHERENCE_PLAN_ENABLED",
  "SEO_EMPREINTES_ENABLED",
  "SEO_INVENTAIRE_ENABLED",
  "SEO_ROBOTS_DIFF_ENABLED",
  "SEO_SONDES_ENABLED",
  "SOURCES_SITE_ENABLED",
  "SOURCES_SITE_INDEXNOW_ENABLED",
  "TENDANCES_INDEXATION_ENABLED",
];
// Lu par la console du site seulement.
const DRAPEAUX_SITE = ["GSC_SITEMAPS_LECTURE_ENABLED", "SEO_IMPORT_GSC_ENABLED"];
const runbook = readFileSync("docs/runbooks/R37-pilotage-seo-interrupteurs.md", "utf8");
const VARIABLES = [
  "CLOUDFLARE_ZONE_ID",
  "PANEL_GEO_OPENAI_API_KEY",
  "PANEL_GEO_PERPLEXITY_API_KEY",
  "PANEL_GEO_GEMINI_API_KEY",
  "SEO_EQUIPE_JETON",
  "SEO_EQUIPE_PLAFOND_PASSAGE_USD",
  "SEO_EQUIPE_PLAFOND_JOUR_USD",
  "SEO_EQUIPE_PLAFOND_SEMAINE_USD",
  "SEO_EQUIPE_PLAFOND_MENSUEL_USD",
  "SENTRY_READ_TOKEN",
  "SENTRY_ORG_SLUG",
];
// Secret GitHub qui porte chaque variable (par défaut : le secret du même nom).
const SOURCE: Readonly<Record<string, string>> = {
  SENTRY_READ_TOKEN: "secrets.SENTRY_READ_TOKEN || secrets.SENTRY_AUTH_TOKEN",
};
const source = (cle: string) => `${cle}: \${{ ${SOURCE[cle] ?? `secrets.${cle}`} }}`;
// Lecture Sentry : lue par le worker (tâche `sources-site`) ET par le site (page alerts).
const VARIABLES_SENTRY = ["SENTRY_READ_TOKEN", "SENTRY_ORG_SLUG"];
// Site seulement : jamais transmises au worker (aucun code du worker ne les lit).
const VARIABLES_SITE_SEULEMENT = [
  "SEO_EQUIPE_JETON",
  "SEO_EQUIPE_PLAFOND_PASSAGE_USD",
  "SEO_EQUIPE_PLAFOND_JOUR_USD",
  "SEO_EQUIPE_PLAFOND_SEMAINE_USD",
  "SEO_EQUIPE_PLAFOND_MENSUEL_USD",
];
const PLAFONDS = VARIABLES.filter((k) => k.startsWith("SEO_EQUIPE_PLAFOND_"));
const VARIABLES_WORKER = VARIABLES.filter((k) => !VARIABLES_SITE_SEULEMENT.includes(k));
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

describe("variables du pilotage SEO dans coolify-poser-variable.yml", () => {
  it.each(VARIABLES)("%s est dans la liste fermée, une seule fois", (cle) => {
    expect(variable.match(new RegExp(`^\\s+- ${cle}$`, "gm"))?.length).toBe(1);
  });
  it.each(VARIABLES)("%s est lue depuis le secret GitHub prévu", (cle) => {
    expect(variable).toContain(source(cle));
  });
  it.each(VARIABLES_WORKER)("%s est transmise au worker", (cle) => {
    const worker = variable.slice(variable.indexOf("- name: Poser sur le worker"));
    expect(worker).toContain(source(cle));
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
  it.each(VARIABLES_SITE_SEULEMENT)("%s reste côté site seulement", (cle) => {
    const worker = variable.slice(variable.indexOf("- name: Poser sur le worker"));
    expect(worker).not.toContain(cle);
  });
  it("les plafonds n'impriment ni la valeur ni sa longueur", () => {
    expect(PLAFONDS).toHaveLength(4);
    const poser = etape("Poser la variable");
    expect(poser).toContain("SEO_EQUIPE_PLAFOND_*) echo");
    expect(poser).toMatch(/SEO_EQUIPE_PLAFOND_\*\) echo "[^"\n]*\(rien n'est affiché\)\./);
    expect(poser).toContain('[[ "$CIBLE" != SEO_EQUIPE_PLAFOND_* ]] && [[ ! "${valeur:0:1}"');
  });
  it("aucune valeur n'est imprimée", () => {
    expect(variable).not.toMatch(/echo[^\n]*\$\{?valeur\}?(?!:)/);
  });
});

describe("lecture Sentry (SENTRY_READ_TOKEN, SENTRY_ORG_SLUG) dans coolify-poser-variable.yml", () => {
  const poser = etape("Poser la variable");
  it.each(VARIABLES_SENTRY)(
    "%s est posée sur le site (aucune garde « réservée au worker »)",
    (cle) => {
      expect(poser).toContain(source(cle));
      // La garde « réservée au worker » (ligne `case` des clés du panel GEO) ne la nomme pas.
      const garde = poser.match(/^\s*PANEL_GEO_OPENAI_API_KEY\|[^\n]*\)$/m);
      expect(garde, "garde worker").not.toBeNull();
      expect((garde as RegExpMatchArray)[0]).not.toContain(cle);
    },
  );
  it.each(VARIABLES_SENTRY)("%s est CRÉÉE sur le worker si elle y est absente", (cle) => {
    const worker = etape("Poser sur le worker");
    expect(worker).toContain(source(cle));
    expect(worker).toMatch(new RegExp(`${cle}[^\\n]*\\) methode=POST`));
  });
  it.each(VARIABLES_SENTRY)("%s : ni valeur ni longueur affichées", (cle) => {
    expect(poser).toMatch(
      /SENTRY_READ_TOKEN\|SENTRY_ORG_SLUG\) echo "[^"\n]*\(rien n'est affiché\)\./,
    );
    expect(poser).toContain("SEO_EQUIPE_PLAFOND_*|SENTRY_READ_TOKEN|SENTRY_ORG_SLUG) discret=1");
    expect(poser).toContain(cle);
  });
  it("sonde le même point d'API que sentry.ts avant toute écriture, refus si pas 200", () => {
    const i = poser.indexOf("SONDE SENTRY");
    expect(i).toBeGreaterThan(-1);
    const sonde = poser.slice(i);
    expect(sonde).toContain("/api/0/organizations/${s_org_enc}/events/");
    for (const p of [
      "statsPeriod=7d",
      "dataset=errors",
      "per_page=100",
      "sort=-count()",
      "query=event.type:error",
      "field=url",
      "field=count()",
    ])
      expect(sonde).toContain(p);
    expect(sonde).toContain("-o /dev/null -w '%{http_code}'");
    expect(sonde).toContain('[ "${sonde:-000}" = "200" ] || {');
    expect(i).toBeLessThan(poser.indexOf("--data @/tmp/corps.json"));
  });
});
