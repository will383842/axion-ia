import { describe, expect, it } from "vitest";
import {
  alertes404Hausse,
  alertesBaisseGabarit,
  alertesMotifExclusion,
  intervalleSha,
  type ClicsGabaritJour,
} from "../valeurs";
import { construireAujourdhui, NON_VERIFIE_VALEURS } from "../../ecran/aujourdhui";
import { construireFeuxSante } from "../../lecture-unique/feux-sante";

const MAINTENANT = new Date("2026-12-16T08:00:00Z");
const J = (n: number): Date => new Date(MAINTENANT.getTime() - n * 86_400_000);
const iso = (n: number): string => J(n).toISOString().slice(0, 10);

describe("intervalleSha", () => {
  it("rend les deux derniers SHA en 7 caractères", () => {
    expect(intervalleSha(["aaaaaaa1111", "bbbbbbb2222"])).toBe(" SHA aaaaaaa..bbbbbbb.");
  });
  it("journal vide : rien", () => {
    expect(intervalleSha([])).toBe("");
    expect(intervalleSha(null)).toBe("");
  });
});

describe("alertesMotifExclusion", () => {
  const ligne = (date: string, motif: string, nombre: number) => ({ date, motif, nombre });
  it("déclenche : +20 % ET +50 adresses, avec l'intervalle de SHA", () => {
    const a = alertesMotifExclusion(
      [ligne(iso(7), "soft_404", 200), ligne(iso(0), "soft_404", 260)],
      " SHA aaaaaaa..bbbbbbb.",
    );
    expect(a).toHaveLength(1);
    expect(a[0]!.cle).toBe("valeur-motif:soft_404");
    expect(a[0]!.quoi).toContain("SHA aaaaaaa..bbbbbbb");
  });
  it("ne déclenche pas : +20 % mais moins de 50 adresses", () => {
    expect(
      alertesMotifExclusion([ligne(iso(7), "soft_404", 100), ligne(iso(0), "soft_404", 130)]),
    ).toEqual([]);
  });
  it("ne déclenche pas : +50 adresses mais moins de 20 %", () => {
    expect(
      alertesMotifExclusion([ligne(iso(7), "soft_404", 1000), ligne(iso(0), "soft_404", 1100)]),
    ).toEqual([]);
  });
  it("source illisible ou sans point de comparaison : rien", () => {
    expect(alertesMotifExclusion(null)).toEqual([]);
    expect(alertesMotifExclusion([ligne(iso(0), "soft_404", 900)])).toEqual([]);
  });
});

describe("alertes404Hausse", () => {
  const urls = (n: number, age: number, base = "/fr/page-inventee-") =>
    Array.from({ length: n }, (_, i) => ({
      adresse: `https://axion-ia.com${base}${age}-${i}`,
      vueLe: J(age),
    }));
  it("déclenche au-dessus de +30 % sur 7 jours", () => {
    const a = alertes404Hausse([...urls(20, 2), ...urls(14, 10)], MAINTENANT, " SHA a..b.");
    expect(a).toHaveLength(1);
    expect(a[0]!.cle).toBe("valeur-404");
    expect(a[0]!.quoi).toContain("SHA a..b");
  });
  it("ne déclenche pas sous le seuil ni sous le plancher", () => {
    expect(alertes404Hausse([...urls(18, 2), ...urls(14, 10)], MAINTENANT)).toEqual([]);
    expect(alertes404Hausse([...urls(9, 2), ...urls(3, 10)], MAINTENANT)).toEqual([]);
  });
  it("exclut les 404 voulues du registre", async () => {
    const { REGISTRE_404_VOULUES, classer404 } = await import("../../registres/404-voulues");
    const exemple = REGISTRE_404_VOULUES.find(
      (e) =>
        !e.seulementAvecRequete &&
        !e.seulementSiAvisMasques &&
        !e.seulementSiFiltreGalerieRefuse &&
        !e.seulementSiPageNoindex,
    );
    if (!exemple) return;
    // Cherche une adresse voulue réelle pour le test, sans en inventer le motif.
    const candidats = ["/fr/robots.txt", "/fr/llms.txt", "/fr/.well-known/x"];
    const voulue = candidats.find((c) => classer404(`https://axion-ia.com${c}`, {}).voulue);
    if (!voulue) return;
    const voulues = Array.from({ length: 40 }, () => ({
      adresse: `https://axion-ia.com${voulue}`,
      vueLe: J(1),
    }));
    expect(alertes404Hausse([...voulues, ...urls(12, 10)], MAINTENANT)).toEqual([]);
  });
  it("source illisible : rien", () => {
    expect(alertes404Hausse(null, MAINTENANT)).toEqual([]);
  });
});

describe("alertesBaisseGabarit", () => {
  // Fenêtre : 7 jours finissant 3 jours avant « maintenant » ; référence : les 28 jours d'avant.
  const serie = (
    typePage: string,
    clicsRecents: number,
    clicsAvant: number,
  ): ClicsGabaritJour[] => [
    { typePage, jour: iso(5), clics: clicsRecents },
    { typePage, jour: iso(20), clics: clicsAvant },
  ];
  it("déclenche : −30 % contre la moyenne hebdomadaire de référence", () => {
    const a = alertesBaisseGabarit(serie("ville", 60, 400), MAINTENANT, " SHA a..b.");
    expect(a).toHaveLength(1);
    expect(a[0]!.cle).toBe("valeur-gabarit:ville");
    expect(a[0]!.quoi).toContain("SHA a..b");
  });
  it("ne déclenche pas sous le seuil ni sous le plancher de 30 clics", () => {
    expect(alertesBaisseGabarit(serie("ville", 90, 400), MAINTENANT)).toEqual([]);
    expect(alertesBaisseGabarit(serie("ville", 1, 80), MAINTENANT)).toEqual([]);
  });
  it("ignore les lignes sans gabarit et les sources illisibles", () => {
    expect(alertesBaisseGabarit(null, MAINTENANT)).toEqual([]);
    expect(alertesBaisseGabarit(serie("", 0, 400), MAINTENANT)).toEqual([]);
  });
});

describe("feu « Valeurs »", () => {
  const base = {
    maintenant: MAINTENANT.toISOString(),
    source: null,
    changements: [],
    propositions: 0,
    majArticles: "eteint" as const,
    taches: null,
    indexation: null,
    depenses: [],
  };
  const feu = (valeurs: Parameters<typeof construireAujourdhui>[0]["valeurs"]) => {
    const vue = construireAujourdhui({ ...base, ...(valeurs === undefined ? {} : { valeurs }) });
    return construireFeuxSante(vue, base.maintenant).find((f) => f.cle === "valeurs");
  };
  it("absent quand la fonction est éteinte", () => {
    expect(feu(undefined)).toBeUndefined();
  });
  it("rouge quand une alerte de valeur existe", () => {
    const f = feu([{ cle: "valeur-404", titre: "404 en hausse", quoi: "x" }]);
    expect(f?.etat).toBe("alerte");
  });
  it("vert quand lu et sans alerte ; indisponible quand illisible", () => {
    expect(feu([])?.etat).toBe("ok");
    const indispo = feu(null);
    expect(indispo?.etat).toBe("indisponible");
    expect(NON_VERIFIE_VALEURS).toBeTruthy();
  });
});
