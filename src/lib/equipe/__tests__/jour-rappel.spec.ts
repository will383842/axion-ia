// @vitest-environment node

/**
 * [DEM-1h] Le jour où Axion-IA.com rappelle le client : fenêtre + 2 h ouvrées (ou 2 h ouvrées
 * sans fenêtre), exprimé en jour de Paris. Valeurs d'exemple de la conception.
 */

import { describe, expect, it } from "vitest";
import {
  instantRappelAxion,
  jourRappelEcran,
  jourRappelEmail,
  phraseRappelEcran,
  phraseRappelEmail,
} from "../jour-rappel";

// Décembre 2026 : lundi 7, vendredi 11, lundi 14 ; Paris = UTC+1.
const parisUtc = (jour: number, h: number, m: number) =>
  new Date(Date.UTC(2026, 11, jour, h - 1, m));

describe("jour promis, avec fenêtre", () => {
  it("lundi 10 h 05 → aujourd'hui (écran), lundi 7 décembre (e-mail)", () => {
    const now = parisUtc(7, 10, 5);
    const quand = instantRappelAxion(now, true);
    expect(jourRappelEcran(quand, now)).toBe("aujourd'hui");
    expect(jourRappelEmail(quand)).toBe("lundi 7 décembre");
  });

  it("lundi 17 h 30 → demain (écran), mardi 8 décembre (e-mail)", () => {
    const now = parisUtc(7, 17, 30);
    const quand = instantRappelAxion(now, true);
    expect(jourRappelEcran(quand, now)).toBe("demain");
    expect(jourRappelEmail(quand)).toBe("mardi 8 décembre");
  });

  it("vendredi 18 h 30 → lundi 14 décembre", () => {
    const now = parisUtc(11, 18, 30);
    const quand = instantRappelAxion(now, true);
    expect(jourRappelEcran(quand, now)).toBe("lundi 14 décembre");
    expect(jourRappelEmail(quand)).toBe("lundi 14 décembre");
  });
});

describe("jour promis, sans fenêtre (2 h ouvrées seulement)", () => {
  it("lundi 10 h 05 → aujourd'hui", () => {
    const now = parisUtc(7, 10, 5);
    expect(jourRappelEcran(instantRappelAxion(now, false), now)).toBe("aujourd'hui");
  });
  it("lundi 18 h 30 → demain", () => {
    const now = parisUtc(7, 18, 30);
    expect(jourRappelEcran(instantRappelAxion(now, false), now)).toBe("demain");
  });
  it("samedi 11 h → lundi 14 décembre", () => {
    const now = parisUtc(12, 11, 0);
    expect(jourRappelEmail(instantRappelAxion(now, false))).toBe("lundi 14 décembre");
  });
});

describe("jour promis : avant 9 h, week-end, jour férié", () => {
  it("lundi 7 h 30 avec fenêtre → compté depuis 9 h : aujourd'hui", () => {
    const now = parisUtc(7, 7, 30);
    expect(jourRappelEcran(instantRappelAxion(now, true), now)).toBe("aujourd'hui");
  });
  it("lundi 7 h 30 sans fenêtre → aujourd'hui", () => {
    const now = parisUtc(7, 7, 30);
    expect(jourRappelEcran(instantRappelAxion(now, false), now)).toBe("aujourd'hui");
  });
  it("dimanche 10 h avec fenêtre → lundi 14 décembre", () => {
    const now = parisUtc(13, 10, 0);
    expect(jourRappelEmail(instantRappelAxion(now, true))).toBe("lundi 14 décembre");
  });
  it("jeudi 24 décembre 18 h 30 (vendredi 25 férié, week-end) → lundi 28 décembre, avec ou sans fenêtre", () => {
    const now = parisUtc(24, 18, 30);
    expect(jourRappelEmail(instantRappelAxion(now, true))).toBe("lundi 28 décembre");
    expect(jourRappelEmail(instantRappelAxion(now, false))).toBe("lundi 28 décembre");
  });
  it("vendredi 25 décembre (férié) 11 h → lundi 28 décembre", () => {
    const now = parisUtc(25, 11, 0);
    expect(jourRappelEmail(instantRappelAxion(now, true))).toBe("lundi 28 décembre");
  });
});

describe("format du jour", () => {
  it("« 1er » pour le premier du mois", () => {
    expect(jourRappelEmail(parisUtc(1, 12, 0))).toBe("mardi 1er décembre");
  });
  it("le jour est celui de Paris, pas celui de l'UTC (23 h 30 à Paris = 22 h 30 UTC)", () => {
    expect(jourRappelEmail(new Date(Date.UTC(2026, 11, 7, 22, 30)))).toBe("lundi 7 décembre");
    expect(jourRappelEmail(new Date(Date.UTC(2026, 11, 7, 23, 30)))).toBe("mardi 8 décembre");
  });
});

describe("phrases", () => {
  it("écran : une phrase, Axion-IA.com seule, créneau 9 h – 19 h", () => {
    expect(phraseRappelEcran("aujourd'hui")).toBe(
      "Axion-IA.com vous rappelle aujourd'hui, entre 9 h et 19 h.",
    );
    expect(phraseRappelEcran("lundi 14 décembre")).toBe(
      "Axion-IA.com vous rappelle lundi 14 décembre, entre 9 h et 19 h.",
    );
  });
  it("e-mail : toujours une date", () => {
    expect(phraseRappelEmail("lundi 7 décembre")).toBe(
      "Axion-IA.com vous rappelle le lundi 7 décembre, entre 9 h et 19 h.",
    );
  });
  it("aucune promesse de l'appel d'une personne précise", () => {
    const toutes = [phraseRappelEcran("demain"), phraseRappelEmail("mardi 8 décembre")].join(" ");
    expect(toutes).not.toMatch(/vous rappelle(ra)? par|rappelé(e)? par|vous rappellera/i);
  });
});
