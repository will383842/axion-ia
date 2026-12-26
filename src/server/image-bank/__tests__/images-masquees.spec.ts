/**
 * G9-10e — images cachées de Google et des IA (défauts graves) : noindex, hors du
 * plan du site d'images, hors de llms.txt. La liste est explicite et motivée.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany } } }));

import { IMAGES_MASQUEES, imageEstMasquee } from "@/content/galerie/images-masquees";
import { RENOMMAGES_SLUG } from "@/lib/galerie/redirections-g9-3";
import { SANS_IMAGES_MASQUEES } from "@/lib/galerie/sans-masquees";
import { isGalleryPageIndexable } from "@/server/image-bank/indexabilite";

const LONG = "x".repeat(100);
const HORS_VILLE = { module: null, targetCity: null, geoPlacename: null };
const MOTIFS = [
  "promesse-garantie",
  "marque-tiers",
  "image-coupee",
  "fausse-equipe",
  "hors-charte",
  "chiffres-sans-source",
];

describe("liste des images masquées", () => {
  it("chaque entrée porte un motif connu et un détail, sans doublon", () => {
    const slugs = IMAGES_MASQUEES.map((i) => i.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const i of IMAGES_MASQUEES) {
      expect(MOTIFS).toContain(i.motif);
      expect(i.detail.length).toBeGreaterThan(5);
      expect(i.slug).toMatch(/^axion-ia-[a-z0-9-]+$/);
    }
  });

  it("chaque slug désigne une image du dépôt (directement ou par son ancien nom)", () => {
    const ancien = new Map(Object.entries(RENOMMAGES_SLUG).map(([old, neu]) => [neu, old]));
    for (const { slug } of IMAGES_MASQUEES) {
      const candidats = [slug, ancien.get(slug)].filter((s): s is string => Boolean(s));
      const existe = candidats.some((s) => existsSync(path.join("public/images", `${s}.webp`)));
      expect(existe, slug).toBe(true);
    }
  });

  it("un slug renommé par G9-3 est masqué sous ses deux noms", () => {
    // Exception du 22/12/2026 : quatre anciens noms ont été remis en ligne (décision du
    // propriétaire). Leur URL redirige (301) vers le nouveau nom, qui reste masqué pour son
    // propre motif : l'ancien nom n'est plus une page indexable.
    const ANCIENS_REMIS_EN_LIGNE = new Set([
      "axion-ia-cas-concret-approvisionnements-fournisseurs-ia-zero-rupture-carre",
      "axion-ia-cas-concret-traitement-reclamations-clients-ia-rapid-resolution-carre",
      "axion-ia-cas-concret-reporting-performance-hebdomadaire-automatique-carre",
      "axion-ia-cas-concret-gestion-stocks-prevision-commandes-automatiques-carre",
    ]);
    for (const [ancien, nouveau] of Object.entries(RENOMMAGES_SLUG)) {
      if (ANCIENS_REMIS_EN_LIGNE.has(ancien)) {
        expect(imageEstMasquee(ancien), ancien).toBe(false);
        continue;
      }
      expect(imageEstMasquee(ancien), ancien).toBe(imageEstMasquee(nouveau));
    }
  });

  it("un slug général ne suffit pas : une image saine n'est pas masquée", () => {
    expect(
      imageEstMasquee("axion-ia-audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie"),
    ).toBe(false);
    expect(imageEstMasquee(null)).toBe(false);
    expect(imageEstMasquee(undefined)).toBe(false);
  });
});

describe("fiche galerie de Grenoble", () => {
  it("l'image hero de Grenoble n'est plus masquée : sa fiche est indexable", () => {
    const slug = "axion-ia-hero-ville-grenoble-consultant-ia-formation-pme";
    expect(imageEstMasquee(slug)).toBe(false);
    expect(
      isGalleryPageIndexable(
        "fr",
        { slug, description: LONG },
        { module: null, targetCity: "Grenoble", geoPlacename: null },
      ),
    ).toBe(true);
  });
});

// Décision du propriétaire du 23/12/2026 : un pourcentage sans source cache la fiche.
const POURCENTAGES_SANS_SOURCE = [
  "axion-ia-automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre",
  "axion-ia-automatisation-ia-performance-86-pourcent-gain-temps-couts-carre",
  "axion-ia-cas-concret-leads-reponse-4-minutes-conversion-carre",
  "axion-ia-cas-concret-emails-inbox-zero-tri-automatique-priorites-ia-carre",
  "axion-ia-cas-concret-emails-80-pourcent-traites-auto-carre",
  "axion-ia-cas-concret-facturation-automatique-zero-saisie-manuelle-carre",
  "axion-ia-cas-concret-impayes-relance-clients-automatique-argent-recupere-carre",
  "axion-ia-cas-concret-appel-offres-2h-au-lieu-2-semaines-carre",
  "axion-ia-cas-concret-pipeline-commercial-leads-qualifies-crm-ia-carre",
  "axion-ia-cas-concret-80-pourcent-flux-sans-intervention-carre",
  "axion-ia-cas-concret-support-client-reponses-automatiques-ia-carre",
  "axion-ia-crm-boutique-12-clients-absents-34-pourcent-retour-relance-carre",
  "axion-ia-dirigeant-1to1-ouvrir-ralentit-entreprise-12h-semaine-photo-banniere",
  "axion-ia-equipe-experts-ia-accompagnement-360-transformation-digitale-carre",
  "axion-ia-formation-equipe-ia-40-pourcent-productivite-100-mesure-carre",
  "axion-ia-gain-productivite-45-pourcent-bureau-implementation-ia-banniere",
  "axion-ia-graphique-performance-ia-kpi-20-60-pourcent-dataviz",
  "axion-ia-onboarding-rh-j-5-j90-90-pourcent-automatise-collaborateur-banniere",
  "axion-ia-paris-consultante-tour-eiffel-performance-28-pourcent-banniere",
  "axion-ia-paris-ia-reussite-entreprise-sacre-coeur-banniere",
  "axion-ia-personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere",
  "axion-ia-photo-celebration-formation-ia-reussie-equipe-satisfaite",
  "axion-ia-photo-formateur-ia-presentation-tableau-equipe-entreprise",
  "axion-ia-proposition-globe-4-services-formations-audit-implementations-carre",
  // visible depuis que le fichier montre le visuel entier (#4555)
  "axion-ia-recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere",
];
const VEILLE_MARCHES = "axion-ia-veille-marches-publics-47000-sources-opportunites-ia-banniere";
const CACHEES_LE_23_12 = [...POURCENTAGES_SANS_SOURCE, VEILLE_MARCHES];

describe("pourcentages sans source (décision du 23/12/2026)", () => {
  it("les 25 slugs (21 fiches et 4 anciens noms) sont cachés avec ce motif, et eux seuls", () => {
    expect(new Set(POURCENTAGES_SANS_SOURCE).size).toBe(25);
    const avecMotif = IMAGES_MASQUEES.filter((i) => i.motif === "chiffres-sans-source");
    expect(avecMotif.map((i) => i.slug).sort()).toEqual([...POURCENTAGES_SANS_SOURCE].sort());
  });

  it("la veille des marchés publics est cachée (acheteurs réels cités)", () => {
    expect(IMAGES_MASQUEES.find((i) => i.slug === VEILLE_MARCHES)?.motif).toBe("fausse-equipe");
  });

  it("aucune de ces fiches n'est indexable", () => {
    for (const slug of CACHEES_LE_23_12)
      expect(isGalleryPageIndexable("fr", { slug, description: LONG }, HORS_VILLE), slug).toBe(
        false,
      );
  });

  it("le hub (et llms.txt) les écarte par le filtre des images masquées", () => {
    const filtre = JSON.stringify(SANS_IMAGES_MASQUEES);
    for (const slug of CACHEES_LE_23_12) expect(filtre, slug).toContain(`"${slug}"`);
  });

  it("« 100 % de vos clients relancés » reste affichée", () => {
    expect(
      imageEstMasquee("axion-ia-relance-clients-zero-manuel-100-pourcent-automatique-carre"),
    ).toBe(false);
  });

  it("chiffres + logos de tiers : reste masquée (marque-tiers)", () => {
    for (const s of [
      "axion-ia-cas-concret-contenu-1-idee-5-posts-carre",
      "axion-ia-cas-concret-chatbot-service-client-24h-carre",
    ])
      expect(imageEstMasquee(s), s).toBe(true);
  });
});

describe("isGalleryPageIndexable", () => {
  const masque = IMAGES_MASQUEES[0]!.slug;
  it("image masquée : non indexable même enrichie, en FR", () => {
    expect(isGalleryPageIndexable("fr", { slug: masque, description: LONG }, HORS_VILLE)).toBe(
      false,
    );
  });
  it("même fiche enrichie, slug non listé : indexable", () => {
    expect(
      isGalleryPageIndexable("fr", { slug: "autre-image", description: LONG }, HORS_VILLE),
    ).toBe(true);
  });
});

describe("images-fr.xml", () => {
  beforeEach(() => {
    vi.resetModules();
    findMany.mockReset();
    delete process.env["DATABASE_URL"];
  });

  const ligne = (slug: string) => ({
    filePath: `/img/${slug}.jpg`,
    ...HORS_VILLE,
    licenseUrl: null,
    updatedAt: new Date("2026-11-01"),
    publishedAt: new Date("2026-11-01"),
    createdAt: new Date("2026-11-01"),
    translations: [
      {
        languageCode: "fr",
        slug,
        title: slug,
        alt: slug,
        caption: null,
        description: LONG,
        aiSummary: null,
      },
    ],
  });

  it("n'annonce aucune des fiches cachées le 23/12", async () => {
    findMany.mockResolvedValue([...CACHEES_LE_23_12.map(ligne), ligne("image-saine")]);
    const { GET } = await import("@/app/sitemaps/images-fr.xml/route");
    const xml = await (await GET()).text();
    for (const slug of CACHEES_LE_23_12) expect(xml, slug).not.toContain(`/galerie/${slug}`);
    expect(xml).toContain("/galerie/image-saine");
  });

  it("n'annonce pas une image masquée, annonce les autres", async () => {
    findMany.mockResolvedValue([ligne(IMAGES_MASQUEES[0]!.slug), ligne("image-saine")]);
    const { GET } = await import("@/app/sitemaps/images-fr.xml/route");
    const xml = await (await GET()).text();
    expect(xml).not.toContain(`/galerie/${IMAGES_MASQUEES[0]!.slug}`);
    expect(xml).toContain("/galerie/image-saine");
  });
});

describe("G9-11 : images ajoutées encore masquées (BILAN-235, §4.1)", () => {
  const AJOUTEES = [
    "axion-ia-audit-ia-votre-avance-concurrents-benchmark-carre",
    "axion-ia-cas-concret-classement-automatique-documents-carre",
    "axion-ia-cas-concret-veille-concurrentielle-digest-quotidien-alertes-marche-carre",
    "axion-ia-dirigeant-1to1-15h-liberees-35-efficacite-25-productivite-infographie",
    "axion-ia-equipe-ia-service-humain-12-personnes-photo-groupe",
    "axion-ia-formation-ia-benefices-premier-jour-formateur-photo-carre",
    "axion-ia-graphique-adoption-ia-72-pourcent-2024-mckinsey-dataviz",
    "axion-ia-graphique-ia-imperatif-performance-fosse-concurrentiel-dataviz",
    "axion-ia-marches-publics-score-opportunites-dossier-prepare-ia-banniere",
    "axion-ia-photo-atelier-ia-groupe-collaborateurs-ordinateurs-ecrans",
  ];
  const EXCLUES = [
    "axion-ia-audit-ia-une-journee-mois-gagnes-switch-on-carre",
    "axion-ia-cas-concret-tresorerie-previsionnelle-automatique-carre",
    "axion-ia-dirigeant-1to1-moins-stress-clarte-performance-photo-banniere",
    "axion-ia-dirigeant-1to1-reprendre-controle-journee-avant-apres-photo-banniere",
    "axion-ia-flux-facturation-ia-zero-saisie-manuelle-infographie",
    "axion-ia-relance-clients-zero-manuel-100-pourcent-automatique-carre",
    // chiffres-sans-source seul : décision laissée au propriétaire
    "axion-ia-5-heures-saisie-supprimees-gain-temps-entreprise-ia-banniere",
  ];

  it("10 slugs distincts, tous masqués, aucun motif hors liste", () => {
    expect(new Set(AJOUTEES).size).toBe(10);
    for (const s of AJOUTEES) expect(imageEstMasquee(s), s).toBe(true);
  });

  it("les deux bannières au visuel redevenu entier sont visibles", () => {
    for (const s of [
      "axion-ia-catalogue-services-ia-b2b-consulting-formation-france-banniere",
      "axion-ia-methode-intervention-sur-mesure-objectifs-mesurables-banniere",
    ]) {
      expect(imageEstMasquee(s), s).toBe(false);
    }
  });

  it("les cas douteux, modérés et « chiffres seuls » ne sont pas masqués", () => {
    for (const s of EXCLUES) expect(imageEstMasquee(s), s).toBe(false);
  });
});

describe("lot 1b : images hors charte", () => {
  const CSV = readFileSync("docs/images/inventaire-hors-charte.csv", "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((l) => l.split(",")[0]!);

  it("chaque slug de l'inventaire est masqué avec le motif hors-charte", () => {
    for (const slug of CSV) {
      expect(imageEstMasquee(slug), slug).toBe(true);
      expect(IMAGES_MASQUEES.find((i) => i.slug === slug)?.motif, slug).toBe("hors-charte");
    }
  });

  it("aucune image:loc d'un slug masqué : les plans n'incluent que les fiches indexables", () => {
    // Les deux plans (images-fr, images-en) filtrent par `isGalleryPageIndexable`.
    for (const slug of CSV) {
      expect(isGalleryPageIndexable("fr", { slug, description: LONG }, HORS_VILLE), slug).toBe(
        false,
      );
    }
  });
});

describe("remise en ligne du 22/12/2026 : 20 des 23 images (3 recachées le 23/12)", () => {
  const REMISES = [
    "axion-ia-gestion-stocks-boucherie-zero-rupture-zero-surstock-ia-carre",
    "axion-ia-cas-concret-traitement-reclamations-clients-ia-rapid-resolution-carre",
    "axion-ia-cas-concret-reporting-performance-hebdomadaire-automatique-carre",
    "axion-ia-cas-concret-approvisionnements-fournisseurs-ia-zero-rupture-carre",
    "axion-ia-audit-ia-analyse-processus-entreprise-consultant-banniere",
    "axion-ia-audit-ia-evaluation-maturite-digitale-entreprise-banniere",
    "axion-ia-architecture-groupe-international-consolidation-financiere-rh-banniere",
    "axion-ia-analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere",
    "axion-ia-cas-concret-gestion-stocks-prevision-commandes-automatiques-carre",
    "axion-ia-crm-scoring-contacts-action-automatique-bon-moment-banniere",
    "axion-ia-dispatch-interventions-carte-technicien-bon-endroit-ia-banniere",
    "axion-ia-generation-contenu-6-formats-4-minutes-brief-ia-infographie",
    "axion-ia-gestion-factures-comptabilite-capture-extraction-validation-ia-banniere",
    "axion-ia-pipeline-lead-ia-zero-intervention-humaine-7-etapes-banniere",
    "axion-ia-tableau-bord-boucherie-zero-invendu-zero-rupture-zero-calcul-carre",
    "axion-ia-tampon-validation-encre-terracotta-automatisation-documents-banniere",
    "axion-ia-veille-concurrentielle-847-sources-12-signaux-ia-banniere",
    "axion-ia-reduction-dechets-viande-300-a-47-euros-reassort-ia-carre",
    "axion-ia-relance-clients-nuit-virement-3200-euros-ia-carre",
    "axion-ia-reporting-executif-ca-1248000-euros-marge-leads-ia-banniere",
  ];
  const CSV_REMISES = readFileSync(
    "docs/images/inventaire-hors-charte-remises-en-ligne.csv",
    "utf8",
  )
    .trim()
    .split("\n")
    .slice(1)
    .map((l) => l.split(",")[0]!);

  it("20 slugs distincts, aucun masqué, tous indexables", () => {
    expect(new Set(REMISES).size).toBe(20);
    for (const slug of REMISES) {
      expect(imageEstMasquee(slug), slug).toBe(false);
      expect(isGalleryPageIndexable("fr", { slug, description: LONG }, HORS_VILLE), slug).toBe(
        true,
      );
    }
  });

  it("les deux images encore en attente restent masquées", () => {
    expect(imageEstMasquee("axion-ia-boite-mail-liberte-automatisation-emails-ia-affiche")).toBe(
      true,
    );
    expect(
      imageEstMasquee("axion-ia-marches-publics-score-opportunites-dossier-prepare-ia-banniere"),
    ).toBe(true);
  });

  it("les lignes sorties de l'inventaire hors charte ne sont plus masquées", () => {
    for (const slug of CSV_REMISES) expect(imageEstMasquee(slug), slug).toBe(false);
  });
});

describe("18 villes remises en ligne : leur nouveau visuel ne porte plus « 100 % gagnant »", () => {
  const VILLES = [
    "bordeaux",
    "cannes",
    "le-havre",
    "lille",
    "lyon",
    "marseille",
    "montpellier",
    "nantes",
    "nice",
    "paris",
    "reims",
    "rennes",
    "romans-sur-isere",
    "saint-etienne",
    "saint-marcellin",
    "strasbourg",
    "toulon",
    "villeurbanne",
  ].map((v) =>
    ["romans-sur-isere", "saint-marcellin"].includes(v)
      ? `axion-ia-hero-ville-${v}-consultant-ia-pme`
      : `axion-ia-hero-ville-${v}-consultant-ia-formation-pme`,
  );

  it("18 slugs du dépôt, aucun masqué, tous indexables", () => {
    expect(new Set(VILLES).size).toBe(18);
    for (const slug of VILLES) {
      expect(existsSync(path.join("public/images", `${slug}.webp`)), slug).toBe(true);
      expect(imageEstMasquee(slug), slug).toBe(false);
      expect(isGalleryPageIndexable("fr", { slug, description: LONG }, HORS_VILLE), slug).toBe(
        true,
      );
    }
  });
});
