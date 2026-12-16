import { describe, expect, it } from "vitest";

import type { LigneApparence, ValeurApparences } from "../../ingestion/apparences";
import { ajouterJours } from "../../ingestion/dates";
import { alertesApparences } from "../detecteurs";

const FIN = "2026-11-28"; // dernier jour complet ; incomplet = 2026-11-29

/** `ref` affichages/jour sur les 14 jours de référence, `recent` sur les 3 derniers jours complets. */
function valeur(ref: number, recent: number): ValeurApparences {
  const lignes: LigneApparence[] = [];
  for (let i = 0; i < 17; i++) {
    const date = ajouterJours(FIN, -i);
    lignes.push({ date, apparence: "VIDEO", clics: 0, impressions: i < 3 ? recent : ref });
  }
  const fiable = lignes.filter((l) => l.impressions > 0);
  const court = fiable.filter((l) => (l.date ?? "") >= ajouterJours(FIN, -9));
  const long = fiable.filter((l) => (l.date ?? "") < ajouterJours(FIN, -9));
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
  it("référence sous le plancher de baisse (total < 50) : rien", () => {
    expect(alertesApparences(valeur(3, 1))).toEqual([]); // total 42
  });
  it("disparition à référence entre 20 et 140 (total 70) : grave", () => {
    const a = alertesApparences(valeur(5, 0));
    expect(a).toHaveLength(1);
    expect(a[0]!.titre).toContain("GRAVE");
  });
  it("disparition sous 20 au total : rien", () => {
    expect(alertesApparences(valeur(1, 0))).toEqual([]); // total 14
  });
  it("sans premierJourIncomplet : borné au dernier jour ayant une ligne", () => {
    const v = valeur(100, 100);
    const { premierJourIncomplet: _p, ...court } = v.court!;
    // le relevé court court jusqu'à aujourd'hui (jour partiel sans ligne) : pas de fausse baisse
    expect(alertesApparences({ ...v, court: { ...court, fin: "2026-11-30" } })).toEqual([]);
  });
  it("sans premierJourIncomplet, disparition totale (dernière ligne à J-6) : grave", () => {
    const v = valeur(100, 0);
    const { premierJourIncomplet: _p, ...court } = v.court!;
    const dernier = ajouterJours(court.fin, -6);
    const lignes = court.types["web"]!.lignes!.filter((l) => l.date! <= dernier);
    const a = alertesApparences({
      ...v,
      court: { ...court, types: { web: { etat: "ok", parDate: true, lignes } } },
    });
    expect(a).toHaveLength(1);
    expect(a[0]!.titre).toContain("GRAVE");
  });
  it("jour incomplet présent : ignoré", () => {
    const v = valeur(100, 100);
    const court = v.court!;
    const lignes = [
      ...court.types["web"]!.lignes!,
      { date: "2026-11-29", apparence: "VIDEO", clics: 0, impressions: 1 },
    ];
    const t = { etat: "ok" as const, parDate: true, lignes };
    expect(alertesApparences({ ...v, court: { ...court, types: { web: t } } })).toEqual([]);
  });
  it("fusion : sur un même jour, le relevé court l'emporte sur la série longue", () => {
    const v = valeur(100, 100);
    const court = v.court!;
    // la série longue porte un jour du recouvrement à 0 ; le court le corrige à 100
    const l = {
      etat: "ok" as const,
      parDate: true,
      lignes: [
        ...v.types["web"]!.lignes!,
        { date: court.debut, apparence: "VIDEO", clics: 0, impressions: 0 },
      ],
    };
    expect(alertesApparences({ ...v, types: { web: l } })).toEqual([]);
  });
  it("sans relevé court : rien", () => {
    const { court: _c, ...sans } = valeur(100, 0);
    expect(alertesApparences(sans)).toEqual([]);
    expect(alertesApparences(null)).toEqual([]);
  });

  it("creux de week-end (mêmes jours des semaines d'avant aussi bas) : aucune alerte", () => {
    const v = valeur(100, 100);
    const creux = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() % 6 === 0; // dim/sam
    const maj = (l: LigneApparence): LigneApparence => ({
      ...l,
      impressions: creux(l.date!) ? 40 : 100,
    });
    const t = (x: { lignes: LigneApparence[] }) => ({
      etat: "ok" as const,
      parDate: true,
      lignes: x.lignes.map(maj),
    });
    const court = v.court!;
    const a = alertesApparences({
      ...v,
      types: { web: t(v.types["web"] as unknown as { lignes: LigneApparence[] }) },
      court: {
        ...court,
        types: { web: t(court.types["web"] as unknown as { lignes: LigneApparence[] }) },
      },
    });
    expect(a).toEqual([]);
  });
  it("vraie chute sur les mêmes jours de semaine : alerte", () => {
    expect(alertesApparences(valeur(100, 60))).toHaveLength(1);
  });
});
