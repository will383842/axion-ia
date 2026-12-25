import { describe, expect, it } from "vitest";
import {
  construireAujourdhui,
  CATALOGUE_TACHES,
  NON_VERIFIE_DEPENSES,
  NON_VERIFIE_PAGES_ABSENTES,
  PREFIXE_PROBLEME_DEPENSE,
  type EntreeAujourdhui,
} from "../../ecran/aujourdhui";
import { construireFeuxSante, cadenceEnJours, DOMAINES } from "../feux-sante";
import type { VueInventaire } from "../inventaire";

const MAINTENANT = "2026-12-07T10:00:00.000Z";
const RECENT = "2026-12-07T05:00:00.000Z";

function entree(surcharge: Partial<EntreeAujourdhui> = {}): EntreeAujourdhui {
  return {
    maintenant: MAINTENANT,
    source: { etat: "disponible", donneesJusquAu: "2026-12-05", explication: "ok" },
    changements: [],
    propositions: 0,
    majArticles: "eteint",
    taches: CATALOGUE_TACHES.map((t) => ({
      cle: t.cle,
      dernier: { quand: RECENT, issue: "fait" as const, motif: null },
    })),
    indexation: {
      total: 1,
      parCouverture: [],
      parType: [],
      canoniquesDivergentes: [],
      enrichis: [],
    },
    depenses: [{ fournisseur: "anthropic", plafondUsd: 100, depenseUsd: 10 }],
    ...surcharge,
  };
}
const INVENTAIRE: VueInventaire = {
  total: 100,
  suivies: 60,
  parFamille: [],
  horsListeInspectees: 10,
  aClasser: 0,
  controlees: 80,
  ecartsIndexables: 0,
  attenteIndexables: 0,
  majLe: "2026-12-07",
};
const feux = (e: EntreeAujourdhui, inventaire: VueInventaire | null | undefined = INVENTAIRE) =>
  construireFeuxSante(construireAujourdhui(e), MAINTENANT, inventaire);
const de = (e: EntreeAujourdhui, cle: string) => feux(e).find((f) => f.cle === cle)!;

describe("construireFeuxSante", () => {
  it("rend un feu par domaine, tous verts quand tout est lu et récent", () => {
    const r = feux(entree());
    // « Valeurs » (P-mesure-4) n'apparaît que si la fonction est allumée : voir alertes/__tests__/valeurs.spec.ts.
    expect(r.map((f) => f.cle)).toEqual(DOMAINES.map((d) => d.cle).filter((c) => c !== "valeurs"));
    expect(r.every((f) => f.etat === "ok")).toBe(true);
    expect(r.every((f) => f.constat.length > 0)).toBe(true);
  });

  it("toute tâche citée par un domaine existe au catalogue", () => {
    const cles = new Set(CATALOGUE_TACHES.map((t) => t.cle));
    for (const d of DOMAINES) for (const t of d.taches) expect(cles.has(t)).toBe(true);
  });

  it("tâche sans trace : indisponible, jamais vert", () => {
    const e = entree({
      taches: [{ cle: "robots-ia", dernier: { quand: RECENT, issue: "fait", motif: null } }],
    });
    expect(de(e, "ia-bing").etat).toBe("indisponible");
    expect(de(e, "ia-bing").constat).toContain("pas encore de relevé");
  });

  it("liste des tâches illisible : tous les domaines à tâches sont indisponibles", () => {
    const r = feux(entree({ taches: null }));
    for (const cle of ["indexation", "exploration", "ia-bing", "prospects", "equipe"]) {
      expect(r.find((f) => f.cle === cle)!.etat).toBe("indisponible");
    }
  });

  it("échec récent : alerte ; passage sauté : attention", () => {
    const echec = entree({
      taches: [{ cle: "exploration", dernier: { quand: RECENT, issue: "echec", motif: null } }],
    });
    expect(de(echec, "exploration").etat).toBe("alerte");
    const saute = entree({
      taches: [{ cle: "sondes", dernier: { quand: RECENT, issue: "saute", motif: "x" } }],
    });
    expect(de(saute, "exploration").etat).toBe("attention");
  });

  it("relevé de plus de deux fois la cadence : périmé", () => {
    const vieux = "2026-12-03T05:00:00.000Z"; // 4 jours, tâche quotidienne
    const e = entree({
      taches: [{ cle: "sources-site", dernier: { quand: vieux, issue: "fait", motif: null } }],
    });
    const f = de(e, "prospects");
    expect(f.etat).toBe("perime");
    expect(f.derniereReussite).toBe(vieux);
  });

  it("cadences : quotidienne 1, hebdomadaire 7, mensuelle 30", () => {
    expect(cadenceEnJours("ingestion-gsc")).toBe(1);
    expect(cadenceEnJours("opportunites")).toBe(7);
    expect(cadenceEnJours("liens")).toBe(30);
  });

  it("contrat avec la vue : libellés, préfixe et gravité viennent de constantes partagées", () => {
    // Si la vue change un libellé sans le constat ici, ces lignes rougissent (plus de faux vert muet).
    expect(construireAujourdhui(entree({ depenses: null })).nonVerifie).toContain(
      NON_VERIFIE_DEPENSES,
    );
    expect(construireAujourdhui(entree({ indexation: null })).nonVerifie).toContain(
      NON_VERIFIE_PAGES_ABSENTES,
    );
    const atteint = construireAujourdhui(
      entree({ depenses: [{ fournisseur: "openai", plafondUsd: 100, depenseUsd: 100 }] }),
    ).problemes[0]!;
    expect(atteint.id.startsWith(PREFIXE_PROBLEME_DEPENSE)).toBe(true);
    expect(atteint.gravite).toBe("alerte");
    const proche = construireAujourdhui(
      entree({ depenses: [{ fournisseur: "openai", plafondUsd: 100, depenseUsd: 85 }] }),
    ).problemes[0]!;
    expect(proche.gravite).toBe("attention");
  });

  it("dépenses : lecture absente = indisponible, plafond atteint = alerte, proche = attention", () => {
    expect(de(entree({ depenses: null }), "depenses").etat).toBe("indisponible");
    expect(
      de(
        entree({ depenses: [{ fournisseur: "openai", plafondUsd: 100, depenseUsd: 100 }] }),
        "depenses",
      ).etat,
    ).toBe("alerte");
    expect(
      de(
        entree({ depenses: [{ fournisseur: "openai", plafondUsd: 100, depenseUsd: 85 }] }),
        "depenses",
      ).etat,
    ).toBe("attention");
  });

  it("indexation : données Google absentes = alerte, pages absentes illisibles = indisponible", () => {
    const absentes = entree({
      source: { etat: "indisponible", donneesJusquAu: null, explication: "rien" },
    });
    expect(de(absentes, "indexation").etat).toBe("alerte");
    expect(de(entree({ indexation: null }), "indexation").etat).toBe("indisponible");
  });

  it("un seul état vert exige qu'aucune lecture manque : le pire état l'emporte", () => {
    const e = entree({
      taches: CATALOGUE_TACHES.map((t) => ({
        cle: t.cle,
        dernier:
          t.cle === "bing-releve"
            ? { quand: RECENT, issue: "echec" as const, motif: null }
            : { quand: RECENT, issue: "fait" as const, motif: null },
      })),
    });
    expect(de(e, "ia-bing").etat).toBe("alerte");
  });

  it("feu « Motifs » (K5) : vert sans changement, alerte si nouveau motif ou page sortie, indisponible sans relevé", () => {
    expect(de(entree({ motifs: { nouveaux: 0, entrees: 0 } }), "motifs").etat).toBe("ok");
    const n = de(entree({ motifs: { nouveaux: 1, entrees: 0 } }), "motifs");
    expect(n.etat).toBe("alerte");
    expect(n.constat).toContain("nouvelle raison");
    const e = de(entree({ motifs: { nouveaux: 0, entrees: 3 } }), "motifs");
    expect(e.etat).toBe("alerte");
    expect(e.constat).toContain("3 pages sont sorties");
    const sansTache = entree({
      taches: CATALOGUE_TACHES.filter((t) => t.cle !== "motifs-jour").map((t) => ({
        cle: t.cle,
        dernier: { quand: RECENT, issue: "fait" as const, motif: null },
      })),
    });
    expect(de(sansTache, "motifs").etat).toBe("indisponible");
  });
});

describe("feux « Inventaire » et « Écarts » (K6)", () => {
  const ecarts = (inv: VueInventaire | null | undefined) =>
    feux(entree(), inv).find((f) => f.cle === "ecarts")!;

  it("l'inventaire est lu depuis la tâche quotidienne `inventaire-urls`, cadence 1 jour", () => {
    expect(DOMAINES.find((d) => d.cle === "inventaire")!.taches).toEqual(["inventaire-urls"]);
    expect(cadenceEnJours("inventaire-urls")).toBe(1);
    expect(de(entree(), "inventaire").etat).toBe("ok");
  });

  it("inventaire périmé au-delà de 2 jours : « périmé »", () => {
    const e = entree({
      taches: CATALOGUE_TACHES.map((t) => ({
        cle: t.cle,
        dernier: {
          quand: t.cle === "inventaire-urls" ? "2026-12-04T05:00:00.000Z" : RECENT,
          issue: "fait" as const,
          motif: null,
        },
      })),
    });
    expect(de(e, "inventaire").etat).toBe("perime");
  });

  it("inventaire sans trace (tâche éteinte) : « indisponible », jamais vert", () => {
    const e = entree({
      taches: CATALOGUE_TACHES.filter((t) => t.cle !== "inventaire-urls").map((t) => ({
        cle: t.cle,
        dernier: { quand: RECENT, issue: "fait" as const, motif: null },
      })),
    });
    expect(de(e, "inventaire").etat).toBe("indisponible");
  });

  it("écarts : aucun sur les pages à indexer ⇒ vert", () => {
    expect(ecarts(INVENTAIRE).etat).toBe("ok");
  });

  it("écarts sur une famille à indexer ⇒ attention, avec le nombre", () => {
    const f = ecarts({ ...INVENTAIRE, ecartsIndexables: 3 });
    expect(f.etat).toBe("attention");
    expect(f.constat).toContain("3 adresses à indexer");
    expect(ecarts({ ...INVENTAIRE, ecartsIndexables: 1 }).constat).toContain(
      "1 adresse à indexer est",
    );
  });

  it("attente seule : pas une panne ; avec des écarts, son nombre est dit à part", () => {
    expect(ecarts({ ...INVENTAIRE, attenteIndexables: 12 }).etat).toBe("ok");
    const f = ecarts({ ...INVENTAIRE, ecartsIndexables: 3, attenteIndexables: 12 });
    expect(f.etat).toBe("attention");
    expect(f.constat).toContain("3 adresses à indexer");
    expect(f.constat).toContain("En attente de Google, sans contradiction : 12.");
  });

  it("inventaire illisible, non chargé ou jamais contrôlé : « indisponible », jamais vert ni zéro", () => {
    expect(ecarts(null).etat).toBe("indisponible");
    const nonCharge = construireFeuxSante(construireAujourdhui(entree()), MAINTENANT);
    expect(nonCharge.find((f) => f.cle === "ecarts")!.etat).toBe("indisponible");
    const f = ecarts({ ...INVENTAIRE, controlees: 0, ecartsIndexables: null });
    expect(f.etat).toBe("indisponible");
    expect(f.constat).not.toMatch(/\b0\b/);
  });

  it("adresses contrôlées mais aucune à indexer (écarts à indexer inconnus) ⇒ indisponible, jamais vert", () => {
    const f = ecarts({ ...INVENTAIRE, controlees: 4, ecartsIndexables: null });
    expect(f.etat).toBe("indisponible");
    expect(f.etat).not.toBe("ok");
    expect(f.constat).not.toMatch(/Aucun écart/);
  });

  it("le feu Écarts pointe vers l'onglet Exploration", () => {
    expect(ecarts(INVENTAIRE).onglet).toBe("exploration");
  });
});
