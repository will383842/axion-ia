// « Voir le détail » (Santé) : chaque carte mène à SA section, et chaque ancre existe dans l'onglet ouvert.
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

import { construireAujourdhui } from "@/server/seo-pilotage/ecran/aujourdhui";
import type { ModeleActif } from "@/server/seo-pilotage/ecran/modele";
import type { VueInventaire } from "@/server/seo-pilotage/lecture-unique/inventaire";
import { DOMAINES } from "@/server/seo-pilotage/lecture-unique/feux-sante";
import { causeProbable, type LigneObjectif } from "@/server/seo-pilotage/lecture-unique/objectifs";
import { OBJECTIFS } from "@/server/seo-pilotage/objectifs/cibles";
import { ObjectifsTendance } from "../_v2/ObjectifsTendance";
import { PilotageV2 } from "../_v2/PilotageV2";
import { SanteFeux } from "../_v2/SanteFeux";

const modele: ModeleActif = {
  etat: "actif",
  mode: "observation",
  source: { etat: "disponible", donneesJusquAu: "2026-12-23", explication: "ok" },
  donneesJusquAu: "2026-12-23",
  fenetreCouranteComplete: true,
  comparaisonPossible: true,
  vue: [],
  pages: [],
  requetes: [],
  opportunites: [],
  imports: [],
};
const INVENTAIRE: VueInventaire = {
  total: 100,
  suivies: 60,
  parFamille: [],
  horsListeInspectees: 10,
  aClasser: 0,
  controlees: 80,
  ecartsIndexables: 3,
  attenteIndexables: 0,
  majLe: "2026-12-25",
};

/** Toutes les cartes possibles, y compris celles qui dépendent d'un interrupteur ou du rôle. */
function liens(inventaire: VueInventaire | null): Map<string, { onglet: string; ancre: string }> {
  const vue = construireAujourdhui({
    maintenant: "2026-12-25T21:00:00.000Z",
    source: modele.source,
    changements: [],
    propositions: 0,
    majArticles: "eteint",
    taches: null,
    indexation: null,
    depenses: null,
    valeurs: null,
  });
  const h = renderToStaticMarkup(
    <SanteFeux
      vue={vue}
      base="/p"
      maintenant="2026-12-25T21:00:00.000Z"
      inventaire={inventaire}
      depensesEquipe={null}
      controlesCi={null}
    />,
  );
  return new Map(
    h
      .split("data-domaine=")
      .slice(1)
      .map((carte) => {
        const cle = /^"([^"]+)"/.exec(carte)![1]!;
        const m = /href="\/p\?onglet=([a-z-]+)(?:#([a-z-]+))?"[^>]*>Voir le détail/.exec(carte);
        return [cle, { onglet: m?.[1] ?? "", ancre: m?.[2] ?? "" }];
      }),
  );
}

/** L'onglet tel que `page.tsx` le rend quand aucun relevé n'existe encore. */
const onglet = (cle: string, inventaire: VueInventaire | null): string =>
  renderToStaticMarkup(
    <PilotageV2
      modele={modele}
      adminPrefix="admin"
      onglet={cle}
      inventaire={inventaire}
      controlesCi={null}
      releveSondes={null}
      audience={{ lienPartage: undefined, domaine: "axion-ia.com", adresseOutil: "https://x.test" }}
      depenses={{ journal: null, equipe: { journal: null, releve: null } } as never}
    />,
  );

describe("Santé : « Voir le détail »", () => {
  it.each([
    ["inventaire lu", INVENTAIRE],
    ["aucun relevé", null],
  ])("%s : chaque carte a une ancre, et l'ancre existe une seule fois", (_, inventaire) => {
    const l = liens(inventaire);
    expect([...l.keys()].sort()).toEqual(
      [...DOMAINES.map((d) => d.cle), "accessibilite", "depenses-equipe"].sort(),
    );
    for (const [cle, { onglet: o, ancre }] of l) {
      expect(ancre, `${cle} : pas d'ancre`).not.toBe("");
      const ids = onglet(o, inventaire).split(` id="${ancre}"`).length - 1;
      expect(ids, `${cle} → ${o}#${ancre}`).toBe(1);
    }
  });

  it("mène à la section de la carte, pas à une voisine", () => {
    const l = liens(INVENTAIRE);
    const section = (cle: string): string => {
      const { onglet: o, ancre } = l.get(cle)!;
      const h = onglet(o, INVENTAIRE).split(` id="${ancre}"`)[1] ?? "";
      return h
        .slice(h.indexOf(">") + 1)
        .replace(/<[^>]*>/g, " ")
        .trim();
    };
    const debut: Record<string, RegExp> = {
      indexation: /^Pages présentes dans Google/,
      motifs: /^Raisons pour lesquelles des pages/,
      valeurs: /^Raisons pour lesquelles des pages/,
      exploration: /^(Passages des robots|Redirections en écart)/,
      inventaire: /^Google connaît/,
      ecarts: /^Par famille/,
      accessibilite: /^Contrôles automatiques et accessibilité/,
      "ia-bing": /^Note de citabilité/,
      prospects: /^Audience du site/,
      equipe: /^Pistes d&#x27;amélioration/,
      depenses: /^Appels facturés/,
      "depenses-equipe": /^Équipe d&#x27;agents/,
    };
    expect(Object.keys(debut).sort()).toEqual([...l.keys()].sort());
    for (const [cle, attendu] of Object.entries(debut)) expect(section(cle), cle).toMatch(attendu);
  });
});

describe("Santé, « Objectifs et tendance » : « Voir le détail » et « Voir la cause »", () => {
  type Cause = LigneObjectif["cause"];
  const lien = (def: (typeof OBJECTIFS)[number], cause: Cause) => {
    const ligne = {
      ...def,
      actuelle: null,
      il28: null,
      il90: null,
      cible: null,
      echeanceLe: "2027-03-08",
      feu: "indisponible",
      phrase: "",
      cause,
      courbe: { jours: [], valeurs: [], trajectoire: [] },
    } as unknown as LigneObjectif;
    const h = renderToStaticMarkup(
      <ObjectifsTendance
        vue={{ genereLe: "", finFenetre: "2026-12-22", lignes: [ligne] }}
        base="/p"
      />,
    );
    const m = /href="\/p\?onglet=([a-z-]+)(?:#([a-z-]+))?"/.exec(h);
    return { onglet: m?.[1] ?? "", ancre: m?.[2] ?? "" };
  };

  it("chaque objectif mène à une section qui existe, même sans aucun relevé", () => {
    for (const def of OBJECTIFS) {
      for (const cause of [null, causeProbable(def, "recule", [])]) {
        const { onglet: o, ancre } = lien(def, cause);
        expect(ancre, `${def.cle} : pas d'ancre`).not.toBe("");
        expect(onglet(o, null).split(` id="${ancre}"`).length - 1, `${def.cle} → ${ancre}`).toBe(1);
      }
    }
  });

  it("un motif d'exclusion qui grossit mène aux raisons de Google", () => {
    const def = OBJECTIFS.find((d) => d.cle === "clics")!;
    const cause = causeProbable(def, "recule", [
      { motif: "Introuvable", avant: 10, apres: 90 } as never,
    ]);
    expect(lien(def, cause)).toEqual({ onglet: "google", ancre: "idx-motifs" });
  });
});
