import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage-corrections-indexation", () => ({
  validerCorrectionIndexation: vi.fn(),
  ecarterCorrectionIndexation: vi.fn(),
}));
vi.mock("@/server/actions/content-gen/marquer-alerte-seo", () => ({
  marquerAlerteSeoAction: async () => ({ ok: true, fausses: 0 }),
}));
vi.mock("@/server/actions/content-gen/pilotage-explorees", () => ({
  arreterEssaiExplorees: vi.fn(),
  demarrerEssaiExplorees: vi.fn(),
  ecarterExploree: vi.fn(),
  fusionnerExploree: vi.fn(),
  marquerExploreeEnrichie: vi.fn(),
  reecrireExploree: vi.fn(),
}));
vi.mock("@/server/actions/content-gen/pilotage-decider", () => ({
  validerPropositionSeo: async () => {},
  refuserPropositionSeo: async () => {},
  annulerEnMesureSeo: async () => {},
}));
vi.mock("@/server/actions/content-gen/pilotage-concurrents", () => ({
  enregistrerConcurrentsSeo: async () => {},
}));
vi.mock("@/server/actions/content-gen/pilotage-ia-generative", () => ({
  deposerIaGenerative: async () => {},
}));
vi.mock("@/server/actions/content-gen/pilotage-lecture-mensuelle", () => ({
  deposerLectureMensuelleSeo: async () => {},
}));

vi.mock("@/server/actions/content-gen/pilotage-maj-articles", () => ({
  validerMajArticle: async () => {},
  refuserMajArticle: async () => {},
}));

vi.mock("@/server/actions/content-gen/indexnow-ping", () => ({
  pingIndexNowAction: async () => ({ ok: true, status: 200, message: "", urlsPinged: 0 }),
}));
// Composants asynchrones (lecture base/Redis) : remplacés par des coquilles pour le rendu statique.
vi.mock("../_v2/EquipeSeo", () => ({ EquipeSeo: () => <p>rapports-equipe</p> }));
vi.mock("../_v2/ImportGsc", () => ({ ImportGsc: () => <p>import-gsc</p> }));
vi.mock("../_v2/MoteursIa", () => ({ MoteursIa: () => <p>note-de-citabilite</p> }));
vi.mock("../_v2/VisitesIA", () => ({ VisitesIA: () => <p>visites-ia</p> }));

import type { ModeleActif } from "@/server/seo-pilotage/ecran/modele";
import type { VueRobots404 } from "@/server/seo-pilotage/lecture-unique/robots-404";
import { PilotageV2 } from "../_v2/PilotageV2";

const base: ModeleActif = {
  etat: "actif",
  mode: "observation",
  source: {
    etat: "disponible",
    donneesJusquAu: "2026-11-25",
    explication: "Les données arrivent.",
  },
  donneesJusquAu: "2026-11-25",
  fenetreCouranteComplete: true,
  comparaisonPossible: true,
  vue: [
    {
      typePage: "article",
      clics: 12,
      impressions: 400,
      position: 8,
      ctr: 0.03,
      variationClics: 20,
      variationImpressions: -20,
      positionPrecedente: 10,
    },
  ],
  pages: [{ chemin: "/fr/blog/x", typePage: "article", clics: 12, impressions: 400, position: 8 }],
  requetes: [
    {
      requete: "formation ia lyon",
      intention: "locale",
      impressions: 140,
      clics: 6,
      position: 7.7,
      pageProprietaire: "/fr/a",
      nbPages: 2,
      cannibalisation: true,
    },
  ],
  opportunites: [
    {
      id: "o1",
      detecteur: "a",
      cible: "/fr/blog/x",
      typePage: "article",
      priorite: 42,
      motif: "Page proche de la première page",
      signalement: false,
    },
    {
      id: "o2",
      detecteur: "d",
      cible: "/fr/blog/y",
      typePage: "article",
      priorite: 10,
      motif: "Deux pages se disputent la requête",
      signalement: true,
    },
  ],
  imports: [
    {
      jour: "2026-11-25",
      statut: "reussi",
      nbLignesPage: 80,
      nbLignesRequete: 300,
      tentatives: 1,
      erreurCode: null,
    },
  ],
};

const rendre = (modele: Parameters<typeof PilotageV2>[0]["modele"], onglet?: string) =>
  renderToStaticMarkup(<PilotageV2 modele={modele} adminPrefix="admin" onglet={onglet} />);

describe("PilotageV2", () => {
  it("liste coupée : l'écran dit combien de lignes ne sont pas montrées, sinon rien", () => {
    const coupe = rendre(
      { ...base, opportunitesTotal: { pistes: 743, signalements: 1 } },
      "equipe",
    );
    expect(coupe).toContain("Lignes montrées : 1 sur 743");
    expect(coupe.match(/Lignes montrées/g)).toHaveLength(1);
    expect(rendre(base, "equipe")).not.toContain("Lignes montrées");
  });

  it("404 par robot : dans la section où mène la carte « Exploration » de la Santé ; rien sans accès", () => {
    const exploration = (robots404: VueRobots404 | undefined) =>
      renderToStaticMarkup(
        <PilotageV2 modele={base} adminPrefix="admin" onglet="exploration" robots404={robots404} />,
      );
    const vue: VueRobots404 = {
      mesureLe: "2026-12-25T06:37:00.000Z",
      perime: false,
      jours: ["2026-12-24"],
      joursIncomplets: 0,
      robots: [{ robot: "GPTBot", total: 5, gabarits: [{ gabarit: "/fr/blog/*", nombre: 5 }] }],
    };
    const section = exploration(vue).split(' id="expl-releves"')[1] ?? "";
    expect(section.split("Contrôles automatiques et accessibilité")[0]).toContain("GPTBot");
    expect(exploration(undefined)).not.toContain("expl-robots-404");
  });

  it("plus rien d'ouvert : ne prétend pas que le calcul n'a rien trouvé", () => {
    const html = rendre({ ...base, opportunites: [] }, "equipe");
    expect(html).toContain("Aucune piste ouverte au dernier calcul");
    expect(html).not.toContain("rien enregistré");
  });

  it("pilotage éteint : les blocs Google disent « Suivi éteint », sans chiffres", () => {
    const google = rendre({ etat: "eteint" }, "google");
    expect(google).toContain("Suivi éteint");
    expect(google).toContain("Visibilité");
    expect(google).not.toContain("Vue d&#x27;ensemble");
    expect(rendre({ etat: "eteint" }, "equipe")).toContain("Suivi éteint");
    expect(rendre({ etat: "eteint" }, "sante")).toContain("Suivi éteint");
  });

  it("pilotage éteint : « IA et Bing » et « Prospects » restent affichés", () => {
    const ia = rendre({ etat: "eteint" }, "ia-bing");
    expect(ia).not.toContain("Suivi éteint");
    expect(ia).toContain("Note de citabilité");
    const prospects = renderToStaticMarkup(
      <PilotageV2
        modele={{ etat: "eteint" }}
        adminPrefix="admin"
        onglet="prospects"
        audience={{
          lienPartage: undefined,
          domaine: "axion-ia.com",
          adresseOutil: "https://p.example",
        }}
      />,
    );
    expect(prospects).not.toContain("Suivi éteint");
  });

  it("onglet Google : l'estimation requête → prospect est réservée aux administrateurs", () => {
    const sans = rendre(base, "google");
    expect(sans).toContain("Réservé aux administrateurs");
  });

  it("vue d'ensemble : date des données, types de page, évolution en mots simples", () => {
    const html = rendre(base, "google");
    expect(html).toContain("Données jusqu&#x27;au 25/11");
    expect(html).toContain("Articles");
    expect(html).toContain("+20");
    expect(html).toContain("Mode observation");
  });

  it("source ou section indisponible : « indisponible », jamais 0", () => {
    const html = rendre({
      ...base,
      source: { etat: "indisponible", donneesJusquAu: null, explication: "Aucun import." },
      donneesJusquAu: null,
      vue: null,
      pages: null,
      requetes: null,
      opportunites: null,
      imports: null,
    });
    expect(html).toContain("indisponible");
    expect(html).not.toContain("Données jusqu");
    expect(html).not.toMatch(/>0</);
    for (const onglet of ["google", "equipe", "sante"]) {
      const h = rendre(
        { ...base, vue: null, pages: null, requetes: null, opportunites: null, imports: null },
        onglet,
      );
      expect(h).toContain("indisponible");
      expect(h).not.toMatch(/>0</);
    }
  });

  it("liste des pages : vraie note « citable par une IA », « pas encore mesurée » si elle manque", () => {
    const html = (notesIa: Parameters<typeof PilotageV2>[0]["notesIa"]) =>
      renderToStaticMarkup(
        <PilotageV2 modele={base} adminPrefix="admin" onglet="google" notesIa={notesIa} />,
      );
    const avec = html({ calculeLe: "2026-12-21", notes: new Map([["/fr/blog/x", 65]]) });
    expect(avec).toContain("65 sur 100");
    expect(avec).toContain("calcul du 21/12/2026");
    expect(avec).not.toContain("pas encore mesurée");
    // Note réelle de 0 : affichée, jamais prise pour une absence.
    expect(html({ calculeLe: null, notes: new Map([["/fr/blog/x", 0]]) })).toContain("0 sur 100");
    // Cette page n'a pas de note, ou aucun calcul n'a eu lieu.
    expect(html({ calculeLe: "2026-12-21", notes: new Map() })).toContain("pas encore mesurée");
    expect(html(null)).toContain("pas encore mesurée");
    // Panne de lecture : dite, pas confondue avec « pas encore mesurée ».
    expect(html("illisible")).not.toContain("pas encore mesurée");
  });

  it("requêtes : intention en français et cannibalisation signalée", () => {
    const html = rendre(base, "google");
    expect(html).toContain("formation ia lyon");
    expect(html).toContain("Locale");
    expect(html).toContain("Plusieurs pages");
  });

  it("opportunités : les signalements sont à part", () => {
    const html = rendre(base, "equipe");
    expect(html).toContain("Page proche de la première page");
    expect(html).toContain("À décider par une personne");
    expect(html.indexOf("Page proche")).toBeLessThan(html.indexOf("À décider par une personne"));
    expect(html.indexOf("À décider par une personne")).toBeLessThan(
      html.indexOf("Deux pages se disputent"),
    );
  });

  it("santé : derniers imports et erreurs", () => {
    const html = rendre(
      {
        ...base,
        imports: [
          { ...base.imports![0]!, statut: "echec", erreurCode: "quota", jour: "2026-11-24" },
        ],
      },
      "sante",
    );
    expect(html).toContain("Fiabilité des chiffres");
    expect(html).toContain("24/11/2026");
    expect(html).toContain("quota");
  });

  it("onglet inconnu : retombe sur « Santé », l'onglet ouvert par défaut", () => {
    expect(rendre(base, "n-importe-quoi")).toContain('aria-current="page"');
    expect(rendre(base, "n-importe-quoi")).toContain("Le résumé du jour");
    expect(rendre(base, "n-importe-quoi")).toBe(rendre(base, "sante"));
  });

  it("aucun « Grenoble » dans l'écran", () => {
    expect(rendre(base).toLowerCase()).not.toContain("grenoble");
  });

  it("fenêtre incomplète : l'écran le dit", () => {
    const html = rendre(
      { ...base, fenetreCouranteComplete: false, comparaisonPossible: false },
      "google",
    );
    expect(html).toContain("Les chiffres sont partiels");
    expect(html).toContain("Évolution indisponible");
  });

  it("filtre de pages : tous les types restent proposés", () => {
    const html = rendre(base, "google");
    expect(html).toContain("Pages de villes");
    expect(html).toContain("Galerie");
  });
});

describe("PilotageV2 : écran « Visibilité » à 7 onglets", () => {
  const CLES = ["sante", "prospects", "google", "exploration", "ia-bing", "equipe", "depenses"];
  const LIBELLES = [
    "Santé",
    "Prospects",
    "Google",
    "Exploration",
    "IA et Bing",
    "Équipe",
    "Dépenses",
  ];

  it("titre « Visibilité », fil d'Ariane Console › Visibilité, 7 onglets ?onglet=", () => {
    const html = rendre(base, "sante");
    expect(html).toContain("<h1");
    expect(html).toMatch(/<h1[^>]*>Visibilité<\/h1>/);
    expect(html).toMatch(/Console<\/a>/);
    for (const [i, cle] of CLES.entries()) {
      expect(html).toContain(`?onglet=${cle}`);
      expect(html).toContain(LIBELLES[i]);
    }
    expect(html).not.toContain("Pilotage SEO");
  });

  it("chaque onglet marque son propre lien comme actif, et lui seul", () => {
    for (const cle of CLES) {
      const liens = rendre(base, cle).match(/<a [^>]*\?onglet=[a-z-]+"[^>]*>/g) ?? [];
      const actifs = liens.filter((a) => a.includes('aria-current="page"'));
      expect(actifs, cle).toHaveLength(1);
      expect(actifs[0], cle).toContain(`?onglet=${cle}"`);
    }
  });

  it("répartition sans perte : chaque ancien contenu est dans son nouvel onglet", () => {
    const attendu: Record<string, string[]> = {
      sante: ["Le résumé du jour", "Fiabilité des chiffres", "Site réclamé chez"],
      google: [
        "Résultats par type de page",
        "Pages du site",
        "Recherches des internautes",
        "Pages présentes dans Google",
      ],
      "ia-bing": ["Note de citabilité", "visites-ia", "Prévenir Bing"],
      equipe: [
        "Pistes d&#x27;amélioration",
        "À valider",
        "Changements publiés",
        "Rapports de l&#x27;équipe",
      ],
    };
    for (const [cle, textes] of Object.entries(attendu)) {
      const html = rendre(base, cle);
      for (const t of textes) expect(html, `${cle} : ${t}`).toContain(t);
    }
  });

  it("Exploration : sans inventaire lu, « indisponible » (jamais « Bientôt disponible », jamais 0)", () => {
    const h = rendre(base, "exploration");
    expect(h).toContain("Inventaire indisponible");
    expect(h).not.toContain("Bientôt disponible");
  });

  it("l'audience (cadre Plausible) est dans Prospects", () => {
    const html = renderToStaticMarkup(
      <PilotageV2
        modele={base}
        adminPrefix="admin"
        onglet="prospects"
        audience={{
          lienPartage: "https://plausible.example/share/x",
          domaine: "axion-ia.com",
          adresseOutil: "https://plausible.example",
        }}
      />,
    );
    expect(html).toContain("<iframe");
    expect(html).toContain("Audience du site");
  });

  it("vocabulaire à l'écran : jamais GSC, GEO, HCU, Analytics", () => {
    for (const cle of CLES) {
      const texte = rendre(base, cle).replace(/<[^>]*>/g, " ");
      expect(texte, cle).not.toMatch(/\b(GSC|GEO|HCU|Analytics)\b/);
    }
  });
});

describe("P-mesure-2 : résultats enrichis", () => {
  const avec = (apparences: Parameters<typeof PilotageV2>[0]["apparences"]) =>
    renderToStaticMarkup(
      <PilotageV2 modele={base} adminPrefix="admin" onglet="google" apparences={apparences} />,
    );
  it("section absente sans l'interrupteur", () => {
    expect(avec(undefined)).not.toContain("sec-enrichis");
  });
  it("jours provisoires tracés à part, seulement s'il y en a", () => {
    const jour = (j: string, provisoire: boolean) => ({
      jour: j,
      type: "FAQ",
      clics: 1,
      impressions: provisoire ? 3 : 40,
      provisoire,
    });
    const vue = (jours: ReturnType<typeof jour>[]) => ({
      dernierJour: "2026-11-24",
      types: [
        { type: "FAQ", clics28: 2, impressions28: 80, moyenne3: 40, reference28: null, jours },
      ],
    });
    const definitifs = [jour("2026-11-23", false), jour("2026-11-24", false)];
    expect(avec(vue(definitifs))).not.toContain("Provisoire");
    const html = avec(vue([...definitifs, jour("2026-11-25", true)]));
    expect(html).toContain("Provisoire");
    // La variation lue à voix haute ne descend pas jusqu'au point provisoire.
    expect(html).toContain("Affichages : dernière valeur 40, stable");
  });
});

describe("RELECTURE-407 (3) : « Valider » suit le mode du pilotage", () => {
  const decisions = {
    propositions: [
      {
        id: "p1",
        page: "/fr/blog/x",
        champ: "metaTitle",
        ancien: "Ancien",
        propose: "Proposé",
        raison: "Peu de clics",
        proposeeLe: "2026-12-01",
      },
    ],
    enMesure: [],
  };
  const equipe = (mode: "observation" | "proposition") =>
    renderToStaticMarkup(
      <PilotageV2
        modele={{ ...base, mode }}
        adminPrefix="admin"
        onglet="equipe"
        decisions={decisions as never}
      />,
    );
  it("observation : bouton inactif", () => {
    expect(equipe("observation")).toMatch(/<button[^>]*disabled=""[^>]*>Valider<\/button>/);
  });
  it("proposition : la confirmation de publication est proposée", () => {
    expect(equipe("proposition")).toContain("Oui, publier sur le site");
  });
});

describe("P-mesure-3 : résultats enrichis lus à l'inspection", () => {
  const avec = (enrichisInspection: Parameters<typeof PilotageV2>[0]["enrichisInspection"]) =>
    renderToStaticMarkup(
      <PilotageV2
        modele={base}
        adminPrefix="admin"
        onglet="google"
        enrichisInspection={enrichisInspection}
      />,
    );
  it("section absente sans interrupteur ; affichée sans l'archive des apparences", () => {
    expect(avec(undefined)).not.toContain("sec-enrichis");
    const html = avec({
      jours: [
        {
          jour: "2026-12-02",
          chemins: 7,
          types: { FAQ: { pages: 3, elements: 5, valides: 4, erreurs: 1, avertissements: 0 } },
        },
      ],
    });
    expect(html).toContain("sec-enrichis");
    expect(html).toContain("FAQ");
    expect(html).toContain("7 pages");
    expect(html).toContain("02/12/2026");
  });
  it("illisible : « Indisponible », pas un zéro ; série vide : état vide", () => {
    expect(avec(null)).toContain("Indisponible");
    expect(avec({ jours: [] })).toContain("Pas encore de relevé");
  });
  it("un type tombé à 0 reste affiché à 0, en tête", () => {
    const t = (pages: number) => ({
      pages,
      elements: pages,
      valides: pages,
      erreurs: 0,
      avertissements: 0,
    });
    const html = avec({
      jours: [
        { jour: "2026-12-01", chemins: 7, types: { FAQ: t(2), Offres: t(5) } },
        { jour: "2026-12-02", chemins: 7, types: { FAQ: t(2) } },
      ],
    });
    expect(html).toContain("Offres : éléments valides");
    expect(html.indexOf("Offres")).toBeLessThan(html.indexOf("FAQ"));
  });
});
