// R19 : une mesure absente ou lue en partie ne s'affiche jamais comme un zéro ni « aucune gêne ».
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { ClarityEcran } from "@/server/seo-pilotage/clarity/tache";
import { ClarityBloc } from "../_v2/ClarityBloc";

const PAGE = {
  chemin: "/fr/contact",
  rage: { sessions: 40, touchees: 6, evenements: 12 },
  morts: null,
  retours: null,
  erreurs: null,
};
const LUES = { rage: "lue", morts: "lue", retours: "lue", erreurs: "lue" } as const;
const BASE: ClarityEcran = {
  calculeLe: "2027-02-15T09:47:00.000Z",
  perime: false,
  tronque: false,
  ecartees: 0,
  etats: LUES,
  pages: [PAGE],
  historique: [{ jour: "2027-02-15", tronque: false, rage: 12, morts: 0, retours: 0, erreurs: 0 }],
  dernierComplet: null,
};
const texte = (d: Partial<ClarityEcran>): string =>
  renderToStaticMarkup(<ClarityBloc donnees={{ ...BASE, ...d }} />)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("ClarityBloc", () => {
  it("tout est lu : en règle, et une page sans signal dit « aucun », pas « non lu »", () => {
    const t = texte({});
    expect(t).toContain("En règle");
    expect(t).toContain("aucun");
    expect(t).not.toContain("non lu");
  });
  it("tout est lu et aucune page touchée : « Aucune page publique »", () => {
    expect(texte({ pages: [] })).toContain("Aucune page publique avec un signal de gêne");
  });
  it("mesure absente : « non lu », jamais 0, ni « en règle », ni « aucune page »", () => {
    const t = texte({
      pages: [],
      etats: { ...LUES, rage: "absente" },
      historique: [{ ...BASE.historique[0]!, rage: null }],
      dernierComplet: { calculeLe: "2027-02-08T09:47:00.000Z", etats: LUES, pages: [PAGE] },
    });
    expect(t).toContain("Clics de rage non lu");
    expect(t).not.toContain("Clics de rage 0");
    expect(t).not.toContain("En règle");
    expect(t).not.toContain("Aucune page publique");
    expect(t).toContain("8 février");
    expect(t).toContain("/fr/contact");
  });
  it("mesure lue en partie : total « au moins », page manquante « non lu »", () => {
    const t = texte({ etats: { ...LUES, rage: "partielle", morts: "partielle" }, tronque: true });
    expect(t).toContain("Clics de rage au moins 12");
    expect(t).toContain("non lu");
    expect(t).not.toContain("En règle");
  });
  it("aucune page gardée mais des lignes écartées : le dit", () => {
    const t = texte({ pages: [], ecartees: 4 });
    expect(t).toContain("4 ligne(s) écartée(s)");
  });
  it("illisible ou jamais passé : indisponible", () => {
    expect(renderToStaticMarkup(<ClarityBloc donnees={null} />)).toContain("Indisponible");
    expect(texte({ calculeLe: null })).toContain("Pas encore de relevé");
  });
});
