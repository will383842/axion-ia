import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  construireAujourdhui,
  CATALOGUE_TACHES,
  type EntreeAujourdhui,
} from "@/server/seo-pilotage/ecran/aujourdhui";
import { SanteFeux, dateParis } from "../_v2/SanteFeux";

const BASE = "/fr/admin/content-gen/pilotage";
const MAINTENANT = "2026-12-07T10:00:00.000Z";
const RECENT = "2026-12-07T05:00:00.000Z";
const sain: EntreeAujourdhui = {
  maintenant: MAINTENANT,
  source: { etat: "disponible", donneesJusquAu: "2026-12-05", explication: "ok" },
  changements: [],
  propositions: 0,
  majArticles: "eteint",
  taches: CATALOGUE_TACHES.map((t) => ({
    cle: t.cle,
    dernier: { quand: RECENT, issue: "fait" as const, motif: null },
  })),
  indexation: { total: 1, parCouverture: [], parType: [], canoniquesDivergentes: [], enrichis: [] },
  depenses: [{ fournisseur: "anthropic", plafondUsd: 100, depenseUsd: 10 }],
};
const rendre = (e: EntreeAujourdhui) =>
  renderToStaticMarkup(
    <SanteFeux vue={construireAujourdhui(e)} base={BASE} maintenant={MAINTENANT} />,
  );

describe("SanteFeux (rendu)", () => {
  it("montre neuf domaines, chacun avec une forme et un mot, et une seule liste « À faire »", () => {
    const h = rendre({ ...sain, propositions: 2 });
    for (const t of [
      "Indexation",
      "Motifs",
      "Exploration",
      "IA et Bing",
      "Visites du site",
      "Équipe",
      "Dépenses",
      "Inventaire",
      "Écarts",
    ]) {
      expect(h).toContain(t);
    }
    expect(h.match(/data-domaine=/g)).toHaveLength(9);
    expect(h.match(/data-forme=/g)).toHaveLength(9);
    expect(h.match(/À faire maintenant/g)).toHaveLength(1);
    expect(h).toContain("En règle");
    expect(h).toContain("2 textes proposés attendent");
    expect(h).toContain(`${BASE}?onglet=propositions`);
  });

  it("donnée absente : « pas encore de relevé », aucun faux vert", () => {
    const h = rendre({ ...sain, taches: null, depenses: null });
    expect(h).toContain("pas encore de relevé");
    expect(h).toContain("Indisponible");
    expect(h).not.toContain("En règle");
    expect(h).toContain("Pas encore de relevé réussi");
  });

  it("liste à valider illisible : pas de « rien à faire »", () => {
    const h = rendre({ ...sain, propositions: null });
    expect(h).not.toContain("Rien à faire pour l");
    expect(h).toContain("pas pu être lue");
  });

  it("panne : feu « En panne » avec la forme carrée", () => {
    const h = rendre({
      ...sain,
      taches: [{ cle: "exploration", dernier: { quand: RECENT, issue: "echec", motif: null } }],
    });
    expect(h).toContain("En panne");
    expect(h).toContain("■");
  });

  it("dateParis : heure de Paris, jamais « Invalid Date »", () => {
    expect(dateParis("2026-12-07T05:12:00.000Z")).toContain("06 h 12");
    expect(dateParis("n'importe quoi")).toBe("date inconnue");
  });
});
