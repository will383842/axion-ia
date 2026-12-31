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
  "EXPLORATION_HORAIRE_ENABLED",
  "EXPLORATION_SONDEUR_ROBOTS_ENABLED",
  "GSC_APPARENCES_ALERTE_ENABLED",
  "GSC_APPARENCES_ALERTE_FRAICHE_ENABLED",
  "GSC_HORAIRE_ENABLED",
  "INSPECTION_FAMILLES_ENABLED",
  "SEO_MESURE_PR_ENABLED",
  "BING_VOLUMES_ENABLED",
  "OFFRES_FIN_NOTIFIER_ENABLED",
  "SEO_ENRICHIS_SERIE_ENABLED",
  "SEO_INSPECTION_HORS_LISTE_ENABLED",
  "SEO_MOTIFS_ALERTE_ENABLED",
  "SEO_MOTIFS_JOUR_ENABLED",
  "SEO_PLANS_DU_SITE_ENABLED",
  "SEO_PROPOSITIONS_MOTIFS_ENABLED",
  "SEO_ECART_PLAN_ENABLED",
  "ENTITE_SONDE_ENABLED",
  "SEO_RAPPORT_MENSUEL_ENABLED",
  "BING_MEDECIN_ENABLED",
  "HOTE_SOUS_DOMAINES_ENABLED",
  "SEO_GSC_QUOTA_ENABLED",
  "SEO_VEILLE_GOOGLE_ENABLED",
  "CLOUDFLARE_DERIVE_ENABLED",
  "PSI_BUREAU_ENABLED",
  "BING_RELEVE_ELARGI_ENABLED",
  "ACTUALITES_PART_PROPRE_ENABLED",
  "SEO_PAGES_TEMOINS_ENABLED",
  "SEO_GSC_IA_GENERATIVE_ENABLED",
  "SEO_EMAILS_GSC_ENABLED",
  "SEO_SERIES_DATEES_ENABLED",
  "SEO_CONSERVATION_PURGE_ENABLED",
  "SEO_CONSERVATION_A_BLANC_ENABLED",
  "IMAGES_DOUBLONS_ENABLED",
];
// Lu par la console du site seulement.
const DRAPEAUX_SITE = [
  "GSC_SITEMAPS_LECTURE_ENABLED",
  "SEO_IMPORT_GSC_ENABLED",
  "KB_FACT_REDIRECTIONS_ESSAI",
  "SEO_404_FAMILLES_ENABLED",
  "SEO_AMELIORATIONS_ENABLED",
  "SEO_CONTROLES_CI",
  "SEO_JOURNAL_DEPLOIEMENTS_ENABLED",
  "PROSPECTS_VALEUR_ENABLED",
  "SEO_VALIDER_CORRECTION_ENABLED",
  "SEO_REDIRECTIONS_ENABLED",
  "SEO_EXPLOREES_ENABLED",
  "SEO_FICHE_EQUIPE4_ENABLED",
  "SEO_PLANS_DECOUPAGE_ENABLED",
  "OG_ARTICLE_CARTE_ENABLED",
  "SEO_DOSSIER_BING_IA_ENABLED",
];
// Lus par le site ET par le worker.
const DRAPEAUX_LES_DEUX = [
  "GSC_APPARENCES_ARCHIVE_ENABLED",
  "JSONLD_VALIDATEUR_ENABLED",
  "SEO_IMAGES_VIDEOS_ENABLED",
  "SEO_GSC_MULTIPROPRIETE_ENABLED",
  "SEO_GOOGLE_COMPTE_SERVICE_ENABLED",
  "SOURCES_TRAFIC_ENABLED",
  "GOOGLE_INDEXING_API_ENABLED",
  "SEO_PLANS_CORRECTION_AUTO_ENABLED",
  "ROBOTS_NOINDEX_LISIBLE_ENABLED",
  "BING_QUOTA_GARDE_ENABLED",
  "SEO_CORRECTIONS_AUTO_ENABLED",
  "SUJETS_MOTCLE_PAR_TYPE_ENABLED",
  "SUJETS_MOTS_CLES_PROBLEMES_ENABLED",
  "SUJETS_VILLES_ORGANISATIONS_ENABLED",
  "CLARITY_LECTURE_ENABLED",
  "PANEL_GEO_V2_ENABLED",
];
const lecteur = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
// Lisibles par coolify-lire-drapeaux.yml (les interrupteurs plus anciens n'y sont pas tous).
const LISIBLES = [
  ...DRAPEAUX_WORKER.slice(DRAPEAUX_WORKER.indexOf("EXPLORATION_HORAIRE_ENABLED")),
  ...DRAPEAUX_SITE.slice(DRAPEAUX_SITE.indexOf("KB_FACT_REDIRECTIONS_ESSAI")),
  ...DRAPEAUX_LES_DEUX,
];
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

describe("archive des résultats enrichis (P-mesure-3)", () => {
  const cle = "SEO_ENRICHIS_ARCHIVE_ENABLED";
  const lecture = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
  it("posable une seule fois, sur « les-deux », lisible et au runbook R37", () => {
    expect(drapeau.match(new RegExp(`^\\s+- "${cle}"$`, "gm"))?.length).toBe(1);
    expect(drapeau).toContain(`[ "$CLE" = "${cle}" ] && [ "$CIBLE" != "les-deux" ]`);
    expect(lecture).toContain(cle);
    expect(runbook).toContain(`\`${cle}\``);
  });
});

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
  it.each([...DRAPEAUX_WORKER, ...DRAPEAUX_SITE, ...DRAPEAUX_LES_DEUX])(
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
  it.each(DRAPEAUX_LES_DEUX)("%s ne se pose que sur « les-deux »", (cle) => {
    const motif = drapeau.match(
      /\^\((GSC_APPARENCES_ARCHIVE_ENABLED[^)]*)\)\$ \]\] && \[ "\$CIBLE" != "les-deux" \]/,
    );
    expect(motif, "garde les-deux").not.toBeNull();
    expect((motif as RegExpMatchArray)[1]!.split("|")).toContain(cle);
  });
  it.each(LISIBLES)("%s est lisible, une seule fois, par coolify-lire-drapeaux.yml", (cle) => {
    expect(lecteur.split(`"${cle}"`).length - 1).toBe(1);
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
  it.each([...DRAPEAUX_WORKER, ...DRAPEAUX_SITE, ...DRAPEAUX_LES_DEUX])(
    "%s n'a aucune branche de validation propre (true/false seulement)",
    (cle) => {
      // Les seules occurrences hors liste fermée sont les gardes de cible.
      const lignes = drapeau
        .split("\n")
        // Écartés : commentaires, options du formulaire, et la même liste fermée répétée dans le script.
        .filter((l) => l.includes(cle) && !/^\s*(#|- "|RESERVATION_DIRECTE_ACTIVE\|)/.test(l));
      for (const l of lignes) expect(l).toMatch(/CIBLE/);
    },
  );
  it.each([...DRAPEAUX_WORKER, ...DRAPEAUX_SITE, ...DRAPEAUX_LES_DEUX])(
    "%s figure au runbook R37",
    (cle) => {
      expect(runbook).toContain(`\`${cle}\``);
    },
  );
});

// Secret GitHub qui porte la clé : celui du même nom, sauf le jeton Sentry (repli sur le jeton existant).
const secretDe = (cle: string): string =>
  cle === "SENTRY_READ_TOKEN"
    ? "secrets.SENTRY_READ_TOKEN || secrets.SENTRY_AUTH_TOKEN"
    : `secrets.${cle}`;

describe("variables du pilotage SEO dans coolify-poser-variable.yml", () => {
  it.each(VARIABLES)("%s est dans la liste fermée, une seule fois", (cle) => {
    expect(variable.match(new RegExp(`^\\s+- ${cle}$`, "gm"))?.length).toBe(1);
  });
  it.each(VARIABLES)("%s est lue depuis le secret GitHub prévu", (cle) => {
    expect(variable).toContain(`${cle}: \${{ ${secretDe(cle)} }}`);
  });
  it.each(VARIABLES_WORKER)("%s est transmise au worker", (cle) => {
    const worker = variable.slice(variable.indexOf("- name: Poser sur le worker"));
    expect(worker).toContain(`${cle}: \${{ ${secretDe(cle)} }}`);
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
    expect(worker).toContain(`${cle}: \${{ ${secretDe(cle)} }}`);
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
    // Depuis la relecture 521, la règle vaut pour toutes les clés (journal joué dans pose-des-cles-stricte).
    expect(poser).toContain('echo "Valeur trouvée pour $CIBLE (rien n\'est affiché)."');
    expect(poser).not.toMatch(/\$\{#valeur\}|bornes non/);
  });
  it("aucune valeur n'est imprimée", () => {
    expect(variable).not.toMatch(/echo[^\n]*\$\{?valeur\}?(?!:)/);
  });
});
