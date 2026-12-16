import { describe, expect, it } from "vitest";

import type { ValeurApparences } from "../../ingestion/apparences";
import { ajouterJours } from "../../ingestion/dates";
import { alertesApparences } from "../detecteurs";

const FIN = "2026-11-28"; // dernier jour complet ; incomplet = 2026-11-29

/** `ref` affichages/jour sur les 14 jours de référence, `recent` sur les 3 derniers jours complets. */
function valeur(ref: number, recent: number): ValeurApparences {
  const lignes = [];
  for (let i = 0; i < 17; i++) {
    const date = ajouterJours(FIN, -i);
    lignes.push({ date, apparence: "VIDEO", clics: 0, impressions: i < 3 ? recent : ref });
  }
  const fiable = lignes.filter((l) => l.impressions > 0);
  const court = fiable.filter((l) => l.date >= ajouterJours(FIN, -9));
  const long = fiable.filter((l) => l.date < ajouterJours(FIN, -9));
  const t = (l: typeof lignes) => ({ etat: "ok" as const, parDate: true, lignes: l });
  return {
    calculeLe: "2026-11-29T07:00:00Z",
    debut: ajouterJours(FIN, -87),
    fin: ajouterJours(FIN, -1),
    types: { web: t(long) },
    court: {
      debut: ajouterJours(FIN, -9),
      fin: "2026-11-29",
      premierJourIncomplet: "2026-11-29",
      types: { web: t(court) },
    },
  };
}

describe("alertesApparences", () => {
  it("-25 % : alerte", () => {
    const a = alertesApparences(valeur(100, 75));
    expect(a).toHaveLength(1);
    expect(a[0]!.titre).not.toContain("GRAVE");
  });
  it("-15 % : rien", () => {
    expect(alertesApparences(valeur(100, 85))).toEqual([]);
  });
  it("passage à 0 : grave", () => {
    const a = alertesApparences(valeur(100, 0));
    expect(a).toHaveLength(1);
    expect(a[0]!.titre).toContain("GRAVE");
  });
  it("référence sous le plancher : rien", () => {
    expect(alertesApparences(valeur(5, 0))).toEqual([]);
  });
  it("sans relevé court : rien", () => {
    const { court: _c, ...sans } = valeur(100, 0);
    expect(alertesApparences(sans)).toEqual([]);
    expect(alertesApparences(null)).toEqual([]);
  });
});
