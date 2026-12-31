import { describe, expect, it } from "vitest";
import { devisSignableParFormules } from "./choix-signature";
import {
  dateValiditeParDefaut,
  devisDansSaValidite,
  finDeJourneeParis,
  limiteValiditeDevis,
  lireJourIso,
  minuitParisUtc,
  seuilExpirationDevis,
} from "./date-validite";

describe("date-validite", () => {
  it("fin de journée Paris : été (UTC+2) et hiver (UTC+1)", () => {
    expect(finDeJourneeParis(2026, 7, 15).toISOString()).toBe("2026-07-15T21:59:59.000Z");
    expect(finDeJourneeParis(2026, 12, 15).toISOString()).toBe("2026-12-15T22:59:59.000Z");
  });

  it("bascule d'heure de mars (jour de 23 h) et d'octobre (jour de 25 h)", () => {
    // 29 mars 2026 : passage à l'heure d'été à 2 h ; 23 h 59 min 59 s = 21 h 59 min 59 s UTC.
    expect(finDeJourneeParis(2026, 3, 29).toISOString()).toBe("2026-03-29T21:59:59.000Z");
    expect(finDeJourneeParis(2026, 3, 28).toISOString()).toBe("2026-03-28T22:59:59.000Z");
    // 25 octobre 2026 : retour à l'heure d'hiver ; 23 h 59 min 59 s = 22 h 59 min 59 s UTC.
    expect(finDeJourneeParis(2026, 10, 25).toISOString()).toBe("2026-10-25T22:59:59.000Z");
    expect(finDeJourneeParis(2026, 10, 24).toISOString()).toBe("2026-10-24T21:59:59.000Z");
  });

  it("minuitParisUtc : le jour civil de Paris, pas celui d'UTC", () => {
    // 23 h 30 UTC le 14 juillet = 1 h 30 le 15 à Paris.
    expect(minuitParisUtc(new Date("2026-07-14T23:30:00Z"))).toBe(Date.UTC(2026, 6, 15));
  });

  it("lireJourIso rejette 2026-02-30 et les formats faux", () => {
    expect(lireJourIso("2026-02-30")).toBeNull();
    expect(lireJourIso("2026-2-3")).toBeNull();
    expect(lireJourIso("2026-02-28")).toEqual({ y: 2026, mo: 2, d: 28 });
  });
});

describe("validité d'un devis : jusqu'à la fin du jour imprimé, heure de Paris", () => {
  // [dernier jour, 23 h 59 min 59 s à Paris, minuit à Paris le lendemain]
  const BORNES = [
    ["été", "2026-07-15T21:59:59.000Z", "2026-07-15T22:00:00.000Z"],
    ["hiver", "2026-12-15T22:59:59.000Z", "2026-12-15T23:00:00.000Z"],
    ["passage à l'heure d'été", "2026-03-29T21:59:59.000Z", "2026-03-29T22:00:00.000Z"],
    ["retour à l'heure d'hiver", "2026-10-25T22:59:59.000Z", "2026-10-25T23:00:00.000Z"],
  ] as const;

  for (const [saison, dernier, minuit] of BORNES) {
    // Date enregistrée à midi : la limite porte sur la fin de la journée, pas sur l'heure écrite.
    const enregistree = new Date(`${dernier.slice(0, 10)}T10:00:00.000Z`);

    it(`devis classique, ${saison} : accord à 23:59:59, refus à minuit pile`, () => {
      expect(devisDansSaValidite(enregistree, new Date(dernier))).toBe(true);
      expect(devisDansSaValidite(enregistree, new Date(minuit))).toBe(false);
    });

    it(`devis à formules, ${saison} : accord à 23:59:59, refus à minuit pile`, () => {
      const devis = { dateValidite: enregistree };
      expect(devisSignableParFormules(devis, new Date(dernier))).toBe(true);
      expect(devisSignableParFormules(devis, new Date(minuit))).toBe(false);
    });

    it(`limite du lien et seuil d'expiration, ${saison}`, () => {
      expect(limiteValiditeDevis(enregistree).toISOString()).toBe(minuit);
      // Le dernier jour, rien n'est expiré ; le lendemain, tout devis de ce jour l'est.
      expect(enregistree < seuilExpirationDevis(new Date(dernier))).toBe(false);
      expect(new Date(dernier) < seuilExpirationDevis(new Date(minuit))).toBe(true);
    });
  }

  it("date par défaut : 30 jours, comptés depuis le jour de Paris, enregistrée en fin de journée", () => {
    // [instant de création, jour imprimé attendu, instant enregistré]
    const cas = [
      // 00 h 30 à Paris le 16 juillet : le serveur (UTC) est encore le 15, le devis part du 16.
      ["2026-07-15T22:30:00Z", "2026-08-15", "2026-08-15T21:59:59.000Z"],
      // 00 h 30 à Paris le 1er janvier : le serveur est encore en décembre.
      ["2026-12-31T23:30:00Z", "2027-01-31", "2027-01-31T22:59:59.000Z"],
      // Même jour, à midi : même date.
      ["2027-01-01T11:00:00Z", "2027-01-31", "2027-01-31T22:59:59.000Z"],
      // Les 30 jours enjambent le passage à l'heure d'été, puis le retour à l'heure d'hiver.
      ["2026-03-01T12:00:00Z", "2026-03-31", "2026-03-31T21:59:59.000Z"],
      ["2026-09-30T23:30:00Z", "2026-10-31", "2026-10-31T22:59:59.000Z"],
    ] as const;
    for (const [creation, jour, attendu] of cas) {
      const d = dateValiditeParDefaut(new Date(creation));
      expect(d.toISOString()).toBe(attendu);
      expect(d.toLocaleDateString("en-CA", { timeZone: "UTC" })).toBe(jour);
      expect(d.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" })).toBe(jour);
    }
  });
});

describe("validité d'un devis : le jour retenu est le jour imprimé", () => {
  const jourUtc = (d: Date) => d.toISOString().slice(0, 10);
  const jourParis = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });

  it("date enregistrée tard le soir en UTC : la limite suit le jour imprimé", () => {
    const d = new Date("2026-07-14T22:30:00.000Z"); // imprimé le 14, déjà le 15 à Paris
    expect(limiteValiditeDevis(d).toISOString()).toBe("2026-07-14T22:00:00.000Z");
  });

  // Heure par heure autour de chaque date : été, hiver, les deux changements d'heure.
  for (const [saison, debut] of [
    ["été", "2026-07-13"],
    ["hiver", "2026-12-13"],
    ["passage à l'heure d'été", "2026-03-27"],
    ["retour à l'heure d'hiver", "2026-10-23"],
  ] as const) {
    it(`« échu selon le seuil » équivaut à « hors validité », ${saison}`, () => {
      const t0 = Date.parse(`${debut}T00:00:00.000Z`);
      const HEURE = 3_600_000;
      const enregistrees = [];
      // Cinq jours, aux heures UTC où le jour de Paris et le jour UTC se séparent, et à midi.
      for (let jour = 0; jour < 5; jour++) {
        for (const h of [0, 12, 21, 22, 23]) {
          const t = t0 + (jour * 24 + h) * HEURE;
          enregistrees.push(new Date(t), new Date(t + HEURE - 1));
        }
      }
      const ecarts: string[] = [];
      let comparaisons = 0;
      for (let h = -24; h < 7 * 24; h++) {
        for (const decalage of [0, HEURE - 1]) {
          const maintenant = new Date(t0 + h * HEURE + decalage);
          const seuil = seuilExpirationDevis(maintenant);
          for (const d of enregistrees) {
            comparaisons++;
            const echu = d < seuil;
            const horsValidite = !devisDansSaValidite(d, maintenant);
            const attendu = jourParis(maintenant) > jourUtc(d);
            if (echu !== horsValidite || echu !== attendu) {
              ecarts.push(`${d.toISOString()} / ${maintenant.toISOString()}`);
            }
          }
        }
      }
      expect(comparaisons).toBe(8 * 24 * 2 * 5 * 5 * 2);
      expect(ecarts.slice(0, 5)).toEqual([]);
    });
  }
});
