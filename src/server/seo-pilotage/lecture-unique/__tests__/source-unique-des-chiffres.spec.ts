/**
 * TEST « SOURCE UNIQUE » (lot C4 du plan I, 2026-12-07).
 *
 * Un chiffre = une fonction de lecture. Ce test échoue si une agrégation de clics Google
 * (`gscPageJour.groupBy/aggregate`), de dépenses (`costLedger.groupBy/aggregate`) ou une requête
 * Plausible (`api/v2/query`) réapparaît hors des modules canoniques.
 *
 * Les fichiers de la DETTE sont les anciens calculs pas encore redirigés (lots C6 à C9) : la liste
 * ne peut que RÉTRÉCIR. Une entrée qui ne contient plus le motif fait échouer le test (« retire-la »),
 * et un nouveau fichier fautif ne peut pas y être ajouté sans que ce test le dise en revue.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const RACINE = path.resolve(__dirname, "../../../../..");

/**
 * GARDES (C9d) : fichiers qui lisent le journal des coûts pour APPLIQUER un plafond, pas pour
 * l'afficher, avec un filtre qui leur est propre (certains sous verrou, dans la transaction de la
 * réservation). Chaque entrée porte sa justification ; la liste ne peut que rétrécir (une garde qui
 * ne porte plus le motif fait échouer le test, et le nombre de gardes est figé).
 */
interface Garde {
  readonly fichier: string;
  readonly justification: string;
}

const MOTIFS: ReadonlyArray<{
  nom: string;
  re: RegExp;
  canoniques: string[];
  dette: string[];
  gardes?: ReadonlyArray<Garde>;
}> = [
  {
    nom: "clics Google (gscPageJour.groupBy/aggregate)",
    re: /gscPageJour\.(groupBy|aggregate)\b/,
    canoniques: [
      "src/server/seo-pilotage/lecture-unique/clics-google.ts",
      // Liste des chemins DISTINCTS (GROUP BY, aucun clic ni impression lus) : pas un chiffre à unifier.
      "src/server/seo-pilotage/inventaire/chemins-gsc.ts",
    ],
    dette: [
      "src/server/content-gen/suivi/tache.ts",
      "src/server/queue/workers/content-monitoring-worker.ts",
      "src/server/seo-pilotage/rapport-donnees.ts",
      "src/server/seo-pilotage/sources-site/tache.ts",
      "src/server/seo-pilotage/actions/mesure-tache.ts",
      "src/server/seo-pilotage/inspection/donnees.ts",
      "src/server/seo-pilotage/opportunites/tache.ts",
      "src/server/seo-pilotage/equipe/dossier.ts",
    ],
  },
  {
    nom: "dépenses (costLedger.groupBy/aggregate)",
    re: /costLedger\.(groupBy|aggregate)\b/,
    canoniques: ["src/server/seo-pilotage/lecture-unique/depenses.ts"],
    // C9d : dette VIDE. Toute réapparition est un défaut.
    dette: [],
    gardes: [
      {
        fichier: "src/server/content-gen/providers/blog-claude-ledger.ts",
        justification:
          "`coutCumuleJobUsd`, lecture du plafond de 3 $ par article : une panne est levée (plafond non vérifiable = relecture humaine), jamais zéro.",
      },
    ],
  },
  {
    nom: "dépenses (SQL brut FROM cost_ledger)",
    re: /FROM\s+"?cost_ledger"?/,
    // C8a : la lecture d'affichage par poste (7 j / semaine / mois, heure de Paris).
    canoniques: ["src/server/seo-pilotage/lecture-unique/depenses.ts"],
    dette: [],
    gardes: [
      {
        fichier: "src/server/content-gen/providers/blog-claude-ledger.ts",
        justification:
          "Cumuls jour/mois du contenu et du pilotage relus SOUS VERROU, dans la transaction de la réservation : c'est le plafond lui-même.",
      },
      {
        fichier: "src/server/content-gen/plan-365/plan-365-io.ts",
        justification:
          "Somme Anthropic du mois comparée au plafond du plan 365 avant de lancer un lot ; filtre propre (jobs de contenu) ; un échec rend NaN = plafond non vérifiable, jamais zéro.",
      },
      {
        fichier: "src/server/seo-pilotage/alertes/tache.ts",
        justification:
          "L'alerte « plafond du pilotage approché » doit relire le MÊME filtre que le plafond appliqué par `blog-claude-ledger` (origine pilotage) : une lecture d'affichage pourrait diverger.",
      },
      {
        fichier: "src/server/content-gen/providers/plafond-job.ts",
        justification:
          "F159 : plafond de coût PAR JOB, cumul d'un seul job relu avant un appel payant ; ce n'est pas un chiffre affiché.",
      },
    ],
  },
  {
    nom: "dépenses (costLedger.findMany sommé côté JS)",
    re: /costLedger\.findMany\b/,
    // C9d : les lignes (job × rôle) des tableaux de la chaîne passent par `lireCoutsParJobEtRole`.
    canoniques: ["src/server/seo-pilotage/lecture-unique/depenses.ts"],
    dette: [],
  },
  {
    nom: "clics Google (SQL brut FROM gsc_page_jours)",
    re: /FROM\s+"?gsc_page_jours"?/,
    canoniques: [],
    dette: [],
  },
  {
    nom: "prospects (rendezVousArrivee.groupBy/aggregate/count)",
    re: /rendezVousArrivee\.(groupBy|aggregate|count)\b/,
    canoniques: ["src/server/seo-pilotage/lecture-unique/prospects.ts"],
    // G3 : compte les arrivées PAR PAGE (canal Google), un autre grain que les totaux du module canonique.
    dette: ["src/server/seo-pilotage/lecture-unique/requete-prospect.ts"],
  },
  {
    // V2-4 (plan K) : l'inventaire des adresses connues. Canonique : K6, `lecture-unique/inventaire.ts`.
    nom: "inventaire des adresses (seoUrlConnue.groupBy/aggregate/count)",
    re: /seoUrlConnue\.(groupBy|aggregate|count)\b/,
    // K5 : le compte quotidien des motifs (groupBy par code et famille, adresses entrées en exclusion).
    canoniques: [
      "src/server/seo-pilotage/lecture-unique/inventaire.ts",
      "src/server/seo-pilotage/motifs/compte-jour.ts",
    ],
    dette: [],
  },
  {
    // V2-3 (plan K) : motifs d'exclusion par jour. Canoniques : K5 (`lecture-unique/motifs.ts`, `motifs/compte-jour.ts`).
    nom: "motifs d'exclusion par jour (seoMotifJour.findMany/groupBy/aggregate)",
    re: /seoMotifJour\.(findMany|groupBy|aggregate)\b/,
    // P-mesure-6 : l'export « Pages » (série csv indexe / non_indexe) sert à étalonner l'échantillon.
    // K5 : la lecture unique (90 jours, console) et le compte quotidien (historique de la veille, 28 jours).
    canoniques: [
      "src/server/seo-pilotage/lecture-unique/etalonnage-indexation.ts",
      "src/server/seo-pilotage/lecture-unique/motifs.ts",
      "src/server/seo-pilotage/motifs/compte-jour.ts",
      // N12 : dernières valeurs des rapports « Améliorations » importés (onglet Google).
      "src/server/seo-pilotage/lecture-unique/enrichis-google.ts",
    ],
    dette: [],
  },
  {
    // V2-6 (plan K) : les empreintes par page. Lues seulement par le suivi (qui compare) ; le lecteur du
    // plan du site (K8 : `lecture-unique/lastmod-reel.ts`) s'ajoutera à cette liste.
    nom: "empreintes de pages (seoPageEmpreinte.findMany)",
    re: /seoPageEmpreinte\.findMany\b/,
    canoniques: [
      "src/server/seo-pilotage/empreintes/suivi.ts",
      // R22 : compteur hebdomadaire (lecture seule, ne garde que des nombres, jamais une empreinte).
      "src/server/seo-pilotage/empreintes/compteur-equipe.ts",
    ],
    dette: [],
  },
  {
    nom: "champs SiteRoute.gsc* (un seul écrivain : le recalcul depuis l'historique)",
    // Un champ gscClicks/gscImpressions/gscCtr/gscPosition AFFECTÉ d'une valeur (hors `: true` d'un
    // select). Le motif du plan (`siteRoute.update…gscClicks` à moins de 200 caractères) ne
    // reconnaît pas `recalcul.ts`, qui passe ses données par une variable : on cherche donc
    // l'affectation elle-même.
    re: /\bgsc(Clicks|Impressions|Ctr|Position)\s*:\s*(?!true\b)[A-Za-z_]/,
    canoniques: ["src/server/seo-pilotage/recalcul.ts"],
    // L'ancien robot par URL écrit encore ces champs tant que le lot C9b ne l'a pas retiré.
    dette: ["src/server/queue/workers/site-route-gsc-worker.ts"],
  },
  {
    nom: "copie gelée des requêtes (keywordTracking.*)",
    re: /keywordTracking\./,
    // C9a : plus aucune lecture de la chaîne éditoriale ; la table est GELÉE (lot C9b retire les
    // derniers écrivains, puis cette dette sera vide).
    canoniques: [],
    dette: [
      "src/server/seo-pilotage/recalcul.ts",
      "src/server/queue/workers/content-keyword-sync-worker.ts",
      "src/server/queue/workers/keyword-opportunity-detector.ts",
    ],
  },
  {
    nom: "requêtes Google par page (gscPageRequeteJour.findMany/groupBy/aggregate)",
    re: /gscPageRequeteJour\.(findMany|groupBy|aggregate)\b/,
    canoniques: ["src/server/seo-pilotage/lecture-unique/requetes-google.ts"],
    // Liste réelle mesurée en C9a : anciens calculs locaux, à rediriger ou à justifier (la purge
    // de l'ingestion est une maintenance, pas un affichage). Ne peut que rétrécir.
    dette: [
      "src/server/content-gen/chaine/reserve-besoins-io.ts",
      "src/server/seo-pilotage/rapport-donnees.ts",
      "src/server/seo-pilotage/opportunites/tache.ts",
      "src/server/seo-pilotage/recalcul.ts",
      "src/server/seo-pilotage/ecran/lecture.ts",
      "src/server/seo-pilotage/ingestion/purge.ts",
      "src/server/seo-pilotage/equipe/dossier.ts",
      // G5 (fusionné après C9a) : classement des pages par valeur, un autre grain (par page, pas par requête).
      "src/server/seo-pilotage/lecture-unique/opportunites-valeur.ts",
      // G3 (#3312, fusionné en même temps que le renforcement de ce motif) : estimation requête → prospect,
      // un autre grain (requête × page d'arrivée) ; à rediriger vers requetes-google.ts plus tard.
      "src/server/seo-pilotage/lecture-unique/requete-prospect.ts",
    ],
  },
  {
    nom: "dépenses de l'équipe SEO (SQL brut FROM seo_equipe_depenses)",
    re: /FROM\s+"?seo_equipe_depenses"?/,
    // L6 : les cumuls de la garde sous verrou ; L8 : l'affichage.
    canoniques: [
      "src/server/seo-pilotage/equipe/depense/cumuls.ts",
      "src/server/seo-pilotage/lecture-unique/depenses.ts",
    ],
    dette: [],
  },
  {
    nom: "dépenses de l'équipe SEO (seoEquipeDepense.groupBy/aggregate/findMany)",
    re: /seoEquipeDepense\.(groupBy|aggregate|findMany)\b/,
    canoniques: [],
    dette: [],
  },
  {
    nom: "visites Plausible (api/v2/query)",
    re: /api\/v2\/query/,
    canoniques: ["src/server/seo-pilotage/sources-site/plausible.ts"],
    dette: ["src/server/equipe/chiffres/plausible-page.ts", "src/server/analytics/visites-ia.ts"],
  },
];

/**
 * Un autre test (`page-admin-sans-garde-de-session`) crée puis supprime un fichier témoin sous `src/`
 * pendant que les specs tournent en parallèle : un fichier qui disparaît entre le parcours et la lecture
 * n'est pas un second calcul. On le lit comme vide plutôt que de faire échouer tout le fichier.
 */
function lire(f: string): string {
  try {
    return readFileSync(f, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw e;
  }
}

function fichiers(dir: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dir)) {
    if (nom === "node_modules" || nom === "generated" || nom.startsWith(".")) continue;
    const p = path.join(dir, nom);
    let estDossier: boolean;
    try {
      estDossier = statSync(p).isDirectory();
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw e;
    }
    if (estDossier) fichiers(p, sortie);
    else if (/\.(ts|tsx)$/.test(nom)) sortie.push(p);
  }
  return sortie;
}

const estTest = (f: string) => /(__tests__|\.spec\.|\.test\.)/.test(f);

const TOUS = [...fichiers(path.join(RACINE, "src")), ...fichiers(path.join(RACINE, "scripts"))]
  .filter((f) => !estTest(f))
  .map((f) => ({ rel: path.relative(RACINE, f).split(path.sep).join("/"), f }));

describe("source unique des chiffres", () => {
  for (const m of MOTIFS) {
    describe(m.nom, () => {
      const contenant = TOUS.filter(({ f }) => m.re.test(lire(f))).map((x) => x.rel);

      it("aucun deuxième calcul hors modules canoniques et dette connue", () => {
        const gardes = (m.gardes ?? []).map((g) => g.fichier);
        const inattendus = contenant.filter(
          (r) => !m.canoniques.includes(r) && !m.dette.includes(r) && !gardes.includes(r),
        );
        expect(
          inattendus,
          `Un second calcul est apparu : passe par le module canonique (${m.canoniques.join(", ")}).`,
        ).toEqual([]);
      });

      it("la dette ne contient que des fichiers qui portent encore le motif (liste décroissante)", () => {
        const perimes = m.dette.filter((r) => !contenant.includes(r));
        expect(perimes, "Retire-les de la dette : le calcul a été redirigé.").toEqual([]);
      });

      it("chaque garde porte encore le motif et sa justification (liste décroissante)", () => {
        for (const g of m.gardes ?? []) {
          expect(
            contenant,
            `${g.fichier} ne porte plus le motif : retire-le des gardes.`,
          ).toContain(g.fichier);
          expect(g.justification.length).toBeGreaterThan(40);
        }
      });

      it.skipIf(m.canoniques.length === 0)("le module canonique porte bien le calcul", () => {
        for (const c of m.canoniques) expect(contenant).toContain(c);
      });
    });
  }

  it("aucune garde de plafond ajoutée sans le dire", () => {
    const gardes = MOTIFS.flatMap((m) => (m.gardes ?? []).map((g) => g.fichier));
    expect(gardes).toHaveLength(5);
    expect(new Set(gardes).size).toBe(4);
  });

  it("la liste « À faire maintenant » n'est construite qu'à un seul endroit", () => {
    const definitions = TOUS.filter(({ f }) =>
      /function\s+construireAFaireMaintenant\b/.test(lire(f)),
    ).map((x) => x.rel);
    expect(definitions).toEqual(["src/server/seo-pilotage/lecture-unique/a-faire-maintenant.ts"]);
  });
});
