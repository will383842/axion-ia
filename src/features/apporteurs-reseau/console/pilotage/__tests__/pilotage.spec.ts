import { describe, expect, it } from "vitest";

import { estActif } from "../actif";
import { calculerActivite, compterRecrutement } from "../calculs";
import { GLOSSAIRE, GLOSSAIRE_VERSION } from "../glossaire";
import { lirePeriodePilotage } from "../periode";

const le = (iso: string) => new Date(iso);
const maintenant = le("2027-03-17T12:00:00Z"); // mercredi

describe("actif : au moins 1 € de vente", () => {
  it("0,99 € non, 1,00 € oui", () => {
    expect(estActif(99)).toBe(false);
    expect(estActif(100)).toBe(true);
  });
});

describe("période à l'heure de Paris", () => {
  it("semaine : du lundi au dimanche", () => {
    const p = lirePeriodePilotage({ periode: "semaine" }, maintenant);
    expect([p.du, p.au]).toEqual(["2027-03-15", "2027-03-21"]);
  });
  it("mois : passage à l'heure d'été (fin à 22 h UTC)", () => {
    const p = lirePeriodePilotage({}, maintenant);
    expect(p.debut.toISOString()).toBe("2027-02-28T23:00:00.000Z");
    expect(p.fin.toISOString()).toBe("2027-03-31T22:00:00.000Z");
  });
  it("31 décembre à 23 h 30 UTC : déjà l'année suivante à Paris", () => {
    const p = lirePeriodePilotage({ periode: "annee" }, le("2027-12-31T23:30:00Z"));
    expect([p.du, p.au]).toEqual(["2028-01-01", "2028-12-31"]);
  });
  it("dates au choix, 29 février compris", () => {
    const p = lirePeriodePilotage(
      { periode: "libre", du: "2028-02-29", au: "2028-02-29" },
      maintenant,
    );
    expect(p.fin.getTime() - p.debut.getTime()).toBe(86_400_000);
  });
  it.each([
    ["2027-03-02", "2027-03-01"],
    ["2027-02-30", "2027-03-01"],
    ["", "2027-03-01"],
  ])("dates refusées (%s → %s) : le mois en cours", (du, au) => {
    const p = lirePeriodePilotage({ periode: "libre", du, au }, maintenant);
    expect([p.refusee, p.du]).toEqual([true, "2027-03-01"]);
  });
});

const mars = lirePeriodePilotage({}, maintenant);
const vente = (apporteurId: string, htCents: number, iso = "2027-03-10T10:00:00Z") => ({
  apporteurId,
  htCents,
  payeeAt: le(iso),
});
const commission = (apporteurId: string, montantCents: number, statut = "versee") => ({
  apporteurId,
  montantCents,
  statut,
  activite: "formation",
  verseeAt: le("2027-03-12T10:00:00Z"),
  releveMois: statut === "reprise" ? "2027-03" : null,
});
const vide = { ventes: [], commissions: [], signatures: new Map<string, Date>() };

describe("activité de la période", () => {
  it("rien : zéro, et aucune moyenne", () => {
    const a = calculerActivite(vide, mars);
    expect([a.actifs, a.ventesHtCents, a.premiersCa, a.verseCents]).toEqual([0, 0, 0, 0]);
    expect(a.delaiJours.valeur).toBeNull();
    expect(a.venteMoyenneHtCents.valeur).toBeNull();
  });
  it("une facture remboursée en entier ne rend ni actif ni « premier chiffre d'affaires »", () => {
    const a = calculerActivite({ ...vide, ventes: [vente("a", 0), vente("b", 99)] }, mars);
    expect([a.actifs, a.premiersCa]).toEqual([0, 0]);
  });
  it("une première vente d'avant la période n'est pas un premier chiffre d'affaires", () => {
    const a = calculerActivite(
      { ...vide, ventes: [vente("a", 500, "2027-02-01T10:00:00Z"), vente("a", 500)] },
      mars,
    );
    expect([a.actifs, a.premiersCa, a.ventesHtCents]).toEqual([1, 0, 500]);
  });
  it("versé : déductions faites", () => {
    const a = calculerActivite(
      { ...vide, commissions: [commission("a", 1_000), commission("a", -300, "reprise")] },
      mars,
    );
    expect(a.verseCents).toBe(700);
  });
  it("moyennes et délai : rien à 9 cas, un chiffre à 10", () => {
    const jeu = (n: number) => {
      const ids = Array.from({ length: n }, (_, i) => `a${i}`);
      return calculerActivite(
        {
          ventes: ids.map((id, i) => vente(id, 1_000 + i * 100)),
          commissions: ids.map((id) => commission(id, 200)),
          signatures: new Map(ids.map((id) => [id, le("2027-03-05T10:00:00Z")])),
        },
        mars,
      );
    };
    expect(jeu(9).delaiJours).toEqual({ cas: 9, valeur: null });
    expect(jeu(9).verseMoyenCents.valeur).toBeNull();
    const a = jeu(10);
    expect(a.delaiJours.valeur).toBe(5);
    expect(a.venteMoyenneHtCents.valeur).toBe(1_450);
    expect(a.verseMoyenCents.valeur).toBe(200);
  });
});

describe("recrutement de la période", () => {
  it("une personne une fois ; annulée, tenue et absence ne se recouvrent pas", () => {
    const d = le("2027-03-03T10:00:00Z");
    const r = compterRecrutement(
      {
        candidats: [
          { personne: "x", le: d },
          { personne: "x", le: d },
          { personne: "y", le: le("2027-02-01T10:00:00Z") },
        ],
        visios: [
          { le: d, statut: "completed", issue: "eu_lieu" },
          { le: d, statut: "canceled", issue: "absent" },
          { le: d, statut: "no_show", issue: null },
          { le: d, statut: "scheduled", issue: null },
        ],
        envois: [d],
        contrats: [{ signeAt: d, contresigneAt: null }],
      },
      mars,
    );
    expect(r).toEqual({
      candidats: 1,
      visiosReservees: 4,
      visiosTenues: 1,
      visiosAnnulees: 1,
      visiosAbsentes: 1,
      contratsEnvoyes: 1,
      contratsSignes: 1,
      contratsContresignes: 0,
    });
  });
});

describe("glossaire", () => {
  it("version 1, et chaque mot a une définition", () => {
    expect(GLOSSAIRE_VERSION).toBe("1");
    for (const e of Object.values(GLOSSAIRE)) expect(e.definition.length).toBeGreaterThan(10);
  });
});
