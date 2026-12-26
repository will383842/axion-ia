// R12 : les quatre lignes datées de l'onglet Exploration et le feu « Accessibilité » de la Santé.
// Fixtures inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  construireAujourdhui,
  CATALOGUE_TACHES,
  type EntreeAujourdhui,
} from "@/server/seo-pilotage/ecran/aujourdhui";
import type { LigneControle } from "@/server/seo-pilotage/ci-releve/lecture";
import { ControlesCi } from "../_v2/ControlesCi";
import { SanteFeux } from "../_v2/SanteFeux";

const MAINTENANT = "2026-12-16T10:00:00.000Z";
const LIGNES: LigneControle[] = [
  {
    cle: "lhci",
    titre: "Lighthouse après mise en ligne",
    etat: "ok",
    date: "2026-12-16T08:00:00Z",
    sha: "aaaaaaa",
    constat: "Réussi ; 0 erreur, 0 avertissement signalé.",
  },
  {
    cle: "axe",
    titre: "Accessibilité (axe-core, chaque nuit)",
    etat: "echec",
    date: "2026-12-16T06:20:00Z",
    sha: "bbbbbbb",
    constat: "En échec, 1 étape en échec ; 3 erreurs, 0 avertissement signalés.",
  },
  {
    cle: "lychee",
    titre: "Liens cassés (lychee, chaque semaine)",
    etat: "ok",
    date: "2026-12-14T05:40:00Z",
    sha: "ccccccc",
    constat: "Passage terminé.",
  },
  {
    cle: "sentry",
    titre: "Erreurs nouvelles sur la version en ligne (Sentry)",
    etat: "indisponible",
    date: null,
    sha: null,
    constat: "Non branché : le jeton de lecture Sentry n'est pas posé.",
  },
];

describe("ControlesCi (rendu)", () => {
  it("quatre lignes datées, chacune avec un feu, une version et un constat", () => {
    const h = renderToStaticMarkup(<ControlesCi lignes={LIGNES} />);
    expect(h.match(/data-controle=/g)?.length).toBe(4);
    expect(h).toContain("version bbbbbbb");
    expect(h).toContain("Le 16 déc. à 07 h 20");
    expect(h).toContain("Pas de passage lu");
  });

  it("non chargé : rien ; illisible : jamais un « tout va bien »", () => {
    expect(renderToStaticMarkup(<ControlesCi lignes={undefined} />)).toBe("");
    expect(renderToStaticMarkup(<ControlesCi lignes={null} />)).toMatch(/pas pu être lus/);
  });

  it("drapeau éteint (aucune ligne) : bloc « Non branché »", () => {
    const h = renderToStaticMarkup(<ControlesCi lignes={[]} />);
    expect(h).toContain("Non branché");
    expect(h).not.toContain("data-controle=");
  });
});

describe("SanteFeux : feu « Accessibilité » (R12)", () => {
  const e: EntreeAujourdhui = {
    maintenant: MAINTENANT,
    source: { etat: "disponible", donneesJusquAu: "2026-12-14", explication: "ok" },
    changements: [],
    propositions: 0,
    majArticles: "eteint",
    taches: CATALOGUE_TACHES.map((t) => ({
      cle: t.cle,
      dernier: { quand: MAINTENANT, issue: "fait" as const, motif: null },
    })),
    indexation: {
      total: 1,
      parCouverture: [],
      parType: [],
      canoniquesDivergentes: [],
      enrichis: [],
    },
    depenses: [],
  };
  const rendre = (controlesCi?: ReadonlyArray<LigneControle> | null) =>
    renderToStaticMarkup(
      <SanteFeux
        vue={construireAujourdhui(e)}
        base="/fr/admin/content-gen/pilotage"
        maintenant={MAINTENANT}
        controlesCi={controlesCi}
      />,
    );

  it("présent quand les contrôles sont chargés, en alerte si axe-core échoue", () => {
    const h = rendre(LIGNES);
    expect(h).toContain('data-domaine="accessibilite"');
    expect(h).toMatch(/axe-core : En échec/);
  });

  it("absent quand les contrôles ne sont pas chargés", () => {
    expect(rendre(undefined)).not.toContain('data-domaine="accessibilite"');
  });
});
