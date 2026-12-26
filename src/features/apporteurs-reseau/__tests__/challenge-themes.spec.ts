// Thèmes, kits, jalons et bilans : textes filtrés, deux mois jamais identiques, aucun rappel, éteint = rien.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formulesInterdites } from "../challenge-textes-interdits";
import {
  EXEMPLE_TYPE,
  bilanAEnvoyer,
  kitDuMois,
  messageDeJalon,
  miniLecons,
  texteDuBilan,
  type KitDuMois,
} from "../challenge-themes";

// Recopie de `INTERDITS_ESPACE` (l-espace-ne-compare-jamais.spec.ts : un fichier de test ne s'importe pas).
const INTERDITS_ESPACE =
  /classement|\brang\b|objectif|moyenne|record|bravo|félicitations|performance|progression|il vous reste|plus que|jours restants|dépêchez|quota|vs\b|▲|▼|compar(?:aison|er|ez|atif|é|ée)|meilleur|devance|palmar[èe]s|leader|\bscore\b|\b1er\b|\btop\b|Grenoble|Aucun gain garanti/i;

const MOIS = Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}-01`);

const allumer = (paliers: string, console_: string) => {
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", paliers);
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", console_);
};

const kits = () => MOIS.map((j) => kitDuMois(j) as KitDuMois);

/** Tous les textes que l'apporteur pourrait lire ou copier. */
function tousLesTextes(): string[] {
  const textes: string[] = [];
  for (const k of kits()) {
    textes.push(k.theme, k.saison, k.message, k.questionOuverture, k.exemple);
    if (k.accroche) textes.push(k.accroche);
  }
  for (const l of miniLecons()) textes.push(l.titre, l.lecon, ...l.verifications);
  for (const r of [1, 5, 10, 25]) textes.push(messageDeJalon(r) as string);
  for (const jour of ["2027-04-10", "2027-07-10", "2027-10-10", "2028-02-15"]) {
    const bilan = bilanAEnvoyer(jour);
    textes.push(texteDuBilan(bilan!, 1) as string, texteDuBilan(bilan!, 7) as string);
  }
  return textes;
}

afterEach(() => vi.unstubAllEnvs());

describe("éteint", () => {
  it.each([
    ["", "true"],
    ["true", ""],
    ["TRUE", "true"],
  ])("paliers « %s », console « %s » : rien", (paliers, console_) => {
    allumer(paliers, console_);
    expect(kitDuMois("2027-02-01")).toBeNull();
    expect(miniLecons()).toEqual([]);
    expect(messageDeJalon(1)).toBeNull();
    expect(bilanAEnvoyer("2027-04-10")).toBeNull();
    expect(texteDuBilan({ saison: "Élan", jour: "2027-07-10" }, 3)).toBeNull();
  });
});

describe("allumé", () => {
  beforeEach(() => allumer("true", "true"));

  it("chaque mois de 2027 a son kit ; aucun autre mois n'en a", () => {
    expect(kits().every(Boolean)).toBe(true);
    expect(kitDuMois("2027-02-28")?.theme).toBe("Le temps retrouvé");
    for (const j of ["2026-12-01", "2028-01-01", "2027-13-01", "", "toString"]) {
      expect(kitDuMois(j)).toBeNull();
    }
  });

  it.each(["theme", "message", "questionOuverture", "exemple", "accroche"] as const)(
    "deux mois n'ont jamais le même champ « %s »",
    (champ) => {
      const valeurs = kits()
        .map((k) => k[champ])
        .filter((v) => v !== null);
      expect(new Set(valeurs).size).toBe(valeurs.length);
      expect(valeurs.length).toBeGreaterThanOrEqual(11);
    },
  );

  it("tous les textes passent les deux filtres, sans relance ni montant", () => {
    const textes = tousLesTextes();
    expect(textes.length).toBeGreaterThan(70);
    for (const t of textes) {
      expect(formulesInterdites(t), t).toEqual([]);
      expect(t).not.toMatch(INTERDITS_ESPACE);
      expect(t).not.toMatch(
        /relanc(ez|er) (vos|votre|le|la) (contacts?|dirigeants?)|rappel|€|\bvend/i,
      );
      expect(t).not.toMatch(/Axion(?!-IA\.com)|Diagnostic IA|abonnement/);
    }
  });

  it("le message à copier dit que l'apporteur est rémunéré, et l'exemple qu'il n'est pas un client", () => {
    for (const k of kits()) {
      expect(k.message).toContain("Axion-IA.com me rémunère");
      expect(k.exemple.startsWith(EXEMPLE_TYPE)).toBe(true);
    }
  });

  it("jalons : 1re, 5e, 10e et 25e seulement", () => {
    expect(messageDeJalon(1)).toBe("Votre 1re Journée IA de l’année est enregistrée. Merci.");
    expect(messageDeJalon(25)).toContain("25e");
    for (const r of [0, 2, 4, 6, 24, 26, -1, 1.5]) expect(messageDeJalon(r)).toBeNull();
  });

  it("bilans : aux quatre dates seulement, rien à zéro", () => {
    expect(bilanAEnvoyer("2027-04-10")).toEqual({ saison: "Lancement", jour: "2027-04-10" });
    expect(bilanAEnvoyer("2028-02-15")?.saison).toBeNull();
    expect(bilanAEnvoyer("2027-04-11")).toBeNull();
    expect(bilanAEnvoyer("toString")).toBeNull();
    const bilan = bilanAEnvoyer("2027-07-10")!;
    expect(texteDuBilan(bilan, 0)).toBeNull();
    expect(texteDuBilan(bilan, 1)).toBe(
      "Votre bilan de la saison « Élan », au 10/07/2027 : 1 Journée IA apportée, facturée et payée en entier. " +
        "Une Journée payée plus tard entre dans le bilan suivant. Merci.",
    );
    expect(texteDuBilan(bilanAEnvoyer("2028-02-15")!, 12)).toContain(
      "Votre bilan de l’année 2027, au 15/02/2028 : 12 Journées IA apportées, facturées et payées",
    );
  });

  it("trois mini-leçons", () => {
    expect(miniLecons()).toHaveLength(3);
  });
});
