/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { etatRappel, type ContexteRappel, type LigneRappel } from "@/lib/equipe/etat-rappel";
import { finFenetreRappel, limiteRappelAxion } from "@/lib/equipe/fenetre-rappel";
import { instantRappelAxion } from "@/lib/equipe/jour-rappel";
import { finPriorite } from "@/features/apporteurs-reseau/affectation-demande-regles";
import { construireCarte, type EntreeCarte } from "@/server/equipe/demandes/file-rappel";

const paris = (local: string): Date => {
  const d = fromParisLocalInput(local);
  if (!d) throw new Error(`date invalide : ${local}`);
  return d;
};
const iso = (local: string): string => paris(local).toISOString();

describe("calendrier des demandes lu par les quatre lecteurs", () => {
  describe("fin de fenêtre (240 min) et fin de priorité : même instant", () => {
    const cas: Array<[string, string, string]> = [
      // lundi de Pentecôte 2027 (17/05) : travaillé
      [
        "vendredi 14/05 18 h 30 → lundi de Pentecôte 12 h 30",
        "2027-05-14T18:30",
        "2027-05-17T12:30",
      ],
      ["lundi de Pentecôte 10 h 00 → 14 h 00", "2027-05-17T10:00", "2027-05-17T14:00"],
      // 24/12/2026 (jeudi) : fermé dès 12 h
      ["24/12 8 h 59 → ouverture 9 h : lundi 28/12 10 h", "2026-12-24T08:59", "2026-12-28T10:00"],
      ["24/12 9 h 00 → lundi 28/12 10 h", "2026-12-24T09:00", "2026-12-28T10:00"],
      ["24/12 11 h 00 → lundi 28/12 12 h", "2026-12-24T11:00", "2026-12-28T12:00"],
      ["24/12 11 h 59 → lundi 28/12 12 h 59", "2026-12-24T11:59", "2026-12-28T12:59"],
      ["24/12 12 h 00 (fermé) → lundi 28/12 13 h", "2026-12-24T12:00", "2026-12-28T13:00"],
      ["24/12 15 h 59 → lundi 28/12 13 h", "2026-12-24T15:59", "2026-12-28T13:00"],
      ["24/12 16 h 00 pile → lundi 28/12 13 h", "2026-12-24T16:00", "2026-12-28T13:00"],
      // 31/12/2026 (jeudi) : fermé dès 12 h, 01/01 férié, week-end
      ["31/12 8 h 59 → lundi 04/01 10 h", "2026-12-31T08:59", "2027-01-04T10:00"],
      ["31/12 9 h 00 → lundi 04/01 10 h", "2026-12-31T09:00", "2027-01-04T10:00"],
      ["31/12 11 h 59 → lundi 04/01 12 h 59", "2026-12-31T11:59", "2027-01-04T12:59"],
      ["31/12 15 h 59 → lundi 04/01 13 h", "2026-12-31T15:59", "2027-01-04T13:00"],
      ["31/12 16 h 00 pile → lundi 04/01 13 h", "2026-12-31T16:00", "2027-01-04T13:00"],
      // passage à l'heure d'été (dimanche 28/03/2027) et d'hiver (dimanche 31/10/2027)
      [
        "vendredi 26/03/2027 17 h → mardi 30/03 11 h (lundi de Pâques férié)",
        "2027-03-26T17:00",
        "2027-03-30T11:00",
      ],
      [
        "vendredi 29/10/2027 17 h → mardi 02/11 11 h (Toussaint férié)",
        "2027-10-29T17:00",
        "2027-11-02T11:00",
      ],
      // jour ordinaire : inchangé
      ["mercredi 16/12 10 h 00 → 14 h 00", "2026-12-16T10:00", "2026-12-16T14:00"],
      ["vendredi 11/12 18 h 30 → lundi 14/12 12 h 30", "2026-12-11T18:30", "2026-12-14T12:30"],
      ["mardi 08/12 8 h 59 → 13 h 00", "2026-12-08T08:59", "2026-12-08T13:00"],
    ];
    it.each(cas)("%s", (_nom, depuis, attendu) => {
      expect(finFenetreRappel(paris(depuis)).toISOString()).toBe(iso(attendu));
      expect(finPriorite(paris(depuis)).toISOString()).toBe(iso(attendu));
    });
  });

  describe("limite de l'alerte (120 min) et heure annoncée", () => {
    it("lundi de Pentecôte : 120 min comptées", () => {
      expect(limiteRappelAxion(paris("2027-05-14T18:30")).toISOString()).toBe(
        iso("2027-05-17T10:30"),
      );
    });
    it("24/12 à 11 h : 60 min, puis le lundi 28/12", () => {
      expect(limiteRappelAxion(paris("2026-12-24T11:00")).toISOString()).toBe(
        iso("2026-12-28T10:00"),
      );
    });
    it("31/12 à 12 h : rien avant lundi 04/01", () => {
      expect(limiteRappelAxion(paris("2026-12-31T12:00")).toISOString()).toBe(
        iso("2027-01-04T11:00"),
      );
    });
    it("heure annoncée = fenêtre puis 2 h, avec ou sans fenêtre", () => {
      const recue = paris("2026-12-24T09:00");
      expect(instantRappelAxion(recue, true).toISOString()).toBe(
        limiteRappelAxion(finFenetreRappel(recue)).toISOString(),
      );
      expect(instantRappelAxion(recue, false).toISOString()).toBe(iso("2026-12-24T11:00"));
      expect(instantRappelAxion(paris("2026-12-24T11:30"), false).toISOString()).toBe(
        iso("2026-12-28T10:30"),
      );
    });
    it("jour ordinaire inchangé", () => {
      expect(limiteRappelAxion(paris("2026-12-07T14:05")).toISOString()).toBe(
        iso("2026-12-07T16:05"),
      );
      expect(limiteRappelAxion(paris("2026-12-07T18:30")).toISOString()).toBe(
        iso("2026-12-08T10:30"),
      );
    });
  });

  describe("état affiché", () => {
    const ctx: ContexteRappel = { emailNonRemis: false, prenom: "Marie" };
    const ligne = (o: Partial<LigneRappel>): LigneRappel => ({
      informe: "avec_coordonnees",
      creeAt: paris("2027-05-14T18:30"),
      transmiseAt: null,
      fenetreRappelFinAt: null,
      rappelPersonneAt: null,
      repriseAt: null,
      repriseMotif: null,
      rappelAxionAt: null,
      rappelAxionIssue: null,
      relance1At: null,
      relance2At: null,
      relancesMotif: null,
      calendlyEventId: null,
      issue: "en_cours",
      ...o,
    });

    it("minutes restantes de la fenêtre : le lundi de Pentecôte compte", () => {
      const e = etatRappel(
        ligne({ fenetreRappelFinAt: paris("2027-05-17T12:30") }),
        ctx,
        paris("2027-05-14T18:30"),
      );
      expect(e.phase).toBe("fenetre");
      expect(e.minutesOuvreesRestantes).toBe(240);
    });
    it("tour d'Axion-IA.com : l'alerte se lève à 120 min le lundi de Pentecôte", () => {
      expect(etatRappel(ligne({}), ctx, paris("2027-05-17T10:29")).phase).toBe("axion_maintenant");
      const e = etatRappel(ligne({}), ctx, paris("2027-05-17T10:30"));
      expect(e.phase).toBe("alerte");
      expect(e.minutesOuvreesTourAxion).toBe(120);
    });
    it("24/12 : l'après-midi ne compte pas, 31/12 non plus", () => {
      const a = ligne({ creeAt: paris("2026-12-24T11:30") });
      expect(etatRappel(a, ctx, paris("2026-12-24T17:00")).minutesOuvreesTourAxion).toBe(30);
      expect(etatRappel(a, ctx, paris("2026-12-28T09:30")).minutesOuvreesTourAxion).toBe(60);
      const b = ligne({ creeAt: paris("2026-12-31T11:00") });
      expect(etatRappel(b, ctx, paris("2027-01-04T09:00")).minutesOuvreesTourAxion).toBe(60);
    });
    it("jour ordinaire : 450 min entre 11 h 30 et 19 h", () => {
      const a = ligne({ creeAt: paris("2026-12-16T11:30") });
      expect(etatRappel(a, ctx, paris("2026-12-16T19:00")).minutesOuvreesTourAxion).toBe(450);
    });
  });

  describe("carte de la file : durée « en … » d'un rappel d'Axion-IA.com", () => {
    const entree = (creeAt: Date, rappelAxionAt: Date): EntreeCarte => ({
      id: "d1",
      entreprise: "Atelier Test",
      prenom: "Marie",
      lieu: "Lyon",
      recueAt: creeAt,
      rappelSouhaite: true,
      telephone: "0102030405",
      emailNonRemis: false,
      ligne: {
        informe: "avec_coordonnees",
        creeAt,
        transmiseAt: null,
        fenetreRappelFinAt: null,
        rappelPersonneAt: null,
        repriseAt: null,
        repriseMotif: null,
        rappelAxionAt,
        rappelAxionIssue: "joint",
        relance1At: null,
        relance2At: null,
        relancesMotif: null,
        calendlyEventId: null,
        issue: "en_cours",
      },
    });
    it("lundi de Pentecôte : 30 + 90 = 2 h 00 (et non 30 min)", () => {
      const c = construireCarte(
        entree(paris("2027-05-14T18:30"), paris("2027-05-17T10:30")),
        paris("2027-05-17T11:00"),
      );
      expect(c.duree).toBe("en 2 h 00");
    });
    it("24/12 : 11 h 30 → lundi 09 h 30 = 1 h 00", () => {
      const c = construireCarte(
        entree(paris("2026-12-24T11:30"), paris("2026-12-28T09:30")),
        paris("2026-12-28T10:00"),
      );
      expect(c.duree).toBe("en 1 h 00");
    });
  });
});
