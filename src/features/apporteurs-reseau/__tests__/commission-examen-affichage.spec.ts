// Affichage d'une commission pendant l'examen de l'appel d'origine : assemblage PUR (aucune base).
import { describe, expect, it } from "vitest";

import {
  assemblerEspaceCommissions,
  type CommissionLue,
  type PresentationLue,
} from "../espace-commissions-assemblage";
import { TEXTES_VERIFICATION, texteVerification } from "../textes-verification";
import { TEXTES_VERSEMENT_EN_EXAMEN } from "../versements-en-examen";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const FILLEUL = "bbbbbbbb-0000-4000-8000-000000000002";
const NOW = new Date("2026-12-10T10:00:00Z");

const pres = (id: string): PresentationLue => ({
  id,
  denomination: "MENUISERIE DURAND",
  recueAt: new Date("2026-10-03T08:00:00Z"),
  statut: "reservee",
  contactEnvoyeAt: new Date("2026-10-04T08:00:00Z"),
  protegeeJusquAt: new Date("2027-04-03T08:00:00Z"),
});
const lig = (o: Partial<CommissionLue>): CommissionLue => ({
  id: "l1",
  presentationId: "p1",
  presentationApporteurId: A,
  parrainage: false,
  activite: "implementation",
  palier: "formation-generale-1j",
  montantCents: 50_000,
  statut: "due",
  releveMois: null,
  autofactureNumero: null,
  autofactureEmiseAt: null,
  avoirNumero: null,
  autofactureAttenteMotif: null,
  litigeDepuis: null,
  verseeAt: null,
  majAt: new Date("2026-11-18T09:00:00Z"),
  ...o,
});
const vue = (commissions: CommissionLue[], extra: object = {}) =>
  assemblerEspaceCommissions({
    apporteurId: A,
    regimeTva: "franchise_293b",
    maintenant: NOW,
    presentations: [pres("p1")],
    reservations: [],
    commissions,
    tronque: false,
    ...extra,
  });
const dire = (c: { verification?: Parameters<typeof texteVerification>[0] }) =>
  c.verification ? texteVerification(c.verification, (d) => d.toISOString().slice(0, 10)) : null;

describe("phrases de vérification", () => {
  it("les trois phrases, mot pour mot", () => {
    expect(TEXTES_VERIFICATION.enCoursSansDate).toBe(
      "En cours de vérification. Nous revenons vers vous.",
    );
    expect(TEXTES_VERIFICATION.enCoursAvecDate("20 décembre 2026")).toBe(
      "Votre virement attend la fin d'un examen, au plus tard le 20 décembre 2026.",
    );
    expect(TEXTES_VERIFICATION.terminee).toBe(
      "Vérification terminée. Votre commission suit son cours.",
    );
  });
});

const facturee = (o: Partial<CommissionLue> = {}) =>
  lig({
    autofactureNumero: "AXI-APP-2026-0001",
    autofactureEmiseAt: new Date("2026-12-01T09:00:00Z"),
    ...o,
  });
const ouverte = (jour: string) => new Map([["p1", new Date(`${jour}T09:00:00Z`)]]);

describe("commission de la PROPRE présentation de l'apporteur", () => {
  const examen = (enCours: string[], termines: string[] = [], ouvertures?: Map<string, Date>) => ({
    examen: {
      enCours: new Set(enCours),
      termines: new Set(termines),
      ...(ouvertures ? { ouvertures } : {}),
    },
  });

  it("en cours, sans date définie : « Nous revenons vers vous. »", () => {
    const c = vue([lig({})], examen(["p1"])).entreprises[0]!.commissions[0]!;
    expect(c.verification).toEqual({ phase: "en_cours", avantLe: null });
    expect(dire(c)).toBe("En cours de vérification. Nous revenons vers vous.");
  });

  it("en cours, date à venir : « Votre virement attend la fin d'un examen, au plus tard le … »", () => {
    const c = vue([facturee()], examen(["p1"], [], ouverte("2026-12-05"))).entreprises[0]!
      .commissions[0]!;
    expect(dire(c)).toBe("Votre virement attend la fin d'un examen, au plus tard le 2026-12-20.");
  });

  it("l'échéance de 30 jours de l'autofacture passe avant le 15e jour de l'examen quand elle est plus proche", () => {
    const c = vue(
      [facturee({ autofactureEmiseAt: new Date("2026-11-14T09:00:00Z") })],
      examen(["p1"], [], ouverte("2026-12-09")),
    ).entreprises[0]!.commissions[0]!;
    expect(dire(c)).toBe("Votre virement attend la fin d'un examen, au plus tard le 2026-12-14.");
  });

  it("une date qui manque (pas d'autofacture ou pas d'ouverture) : la phrase actuelle, sans date", () => {
    const sansFacture = vue([lig({})], examen(["p1"], [], ouverte("2026-12-05"))).entreprises[0]!
      .commissions[0]!;
    expect(dire(sansFacture)).toBe("En cours de vérification. Nous revenons vers vous.");
    const sansOuverture = vue([facturee()], examen(["p1"])).entreprises[0]!.commissions[0]!;
    expect(dire(sansOuverture)).toBe("En cours de vérification. Nous revenons vers vous.");
  });

  it("en cours, date dépassée : la phrase sans date", () => {
    const c = vue([facturee()], examen(["p1"], [], ouverte("2026-11-10"))).entreprises[0]!
      .commissions[0]!;
    expect(dire(c)).toBe("En cours de vérification. Nous revenons vers vous.");
  });

  it("examen terminé et commission maintenue : « Vérification terminée… » tant qu'elle n'est pas versée", () => {
    const c = vue([lig({})], examen([], ["p1"])).entreprises[0]!.commissions[0]!;
    expect(dire(c)).toBe("Vérification terminée. Votre commission suit son cours.");
  });

  it("commission suspendue (litige) dont l'examen est clos et maintenu : jamais « Vérification terminée »", () => {
    const e = new Date("2026-12-01T09:00:00Z");
    const c = vue([lig({ litigeDepuis: e })], examen([], ["p1"])).entreprises[0]!.commissions[0]!;
    expect(c.etat).toBe("suspendue");
    expect(c.verification).toBeUndefined();
  });

  it("la date limite est celle du jour de Paris : le jour limite lui-même, plus de date promise", () => {
    const ouvertures = ouverte("2026-11-25"); // 15e jour : 2026-12-10
    const veille = vue([facturee()], {
      ...examen(["p1"], [], ouvertures),
      maintenant: new Date("2026-12-09T22:30:00Z"), // 23 h 30 à Paris le 9 : la date reste promise
    }).entreprises[0]!.commissions[0]!;
    expect(dire(veille)).toBe(
      "Votre virement attend la fin d'un examen, au plus tard le 2026-12-10.",
    );
    const jour = vue([facturee()], {
      ...examen(["p1"], [], ouvertures),
      maintenant: new Date("2026-12-09T23:30:00Z"), // 0 h 30 à Paris le 10 : jour limite atteint
    }).entreprises[0]!.commissions[0]!;
    expect(dire(jour)).toBe("En cours de vérification. Nous revenons vers vous.");
  });

  it("pièce qui porte aussi une prime : la date de l'examen suit le paiement du client seul", () => {
    const numero = "AXI-APP-2026-0001";
    const c = vue([facturee()], {
      ...examen(["p1"], [], ouverte("2026-12-05")),
      paiementsIntegraux: new Map([[numero, new Date("2026-11-01T12:00:00Z")]]),
      paiementsClient: new Map([[numero, new Date("2026-12-01T08:00:00Z")]]),
    }).entreprises[0]!.commissions[0]!;
    expect(dire(c)).toBe("Votre virement attend la fin d'un examen, au plus tard le 2026-12-20.");
  });

  it("une commission versée ne porte plus de phrase", () => {
    const v = vue(
      [lig({ statut: "versee", verseeAt: NOW, autofactureNumero: "AXI-APP-2026-0001" })],
      examen([], ["p1"]),
    );
    expect(v.entreprises[0]!.commissions[0]!.verification).toBeUndefined();
  });

  it("commission née avant ou pendant l'examen : même phrase (le lien est la présentation)", () => {
    const v = vue(
      [lig({ id: "avant" }), lig({ id: "pendant", majAt: new Date("2026-12-09T09:00:00Z") })],
      examen(["p1"]),
    );
    expect(v.entreprises[0]!.commissions.map(dire)).toEqual([
      "En cours de vérification. Nous revenons vers vous.",
      "En cours de vérification. Nous revenons vers vous.",
    ]);
  });

  it("présentation écartée ou sans examen : rien de nouveau, la vue est celle d'avant au caractère près", () => {
    const sans = vue([lig({})]);
    expect(JSON.stringify(vue([lig({})], examen([], [])))).toBe(JSON.stringify(sans));
    expect(JSON.stringify(sans)).not.toContain("verification");
    // Présentation qui n'est dans aucun ensemble (écartée : `nonRetenues` n'est jamais passé à l'affichage).
    expect(JSON.stringify(vue([lig({})], examen(["autre"])))).toBe(JSON.stringify(sans));
  });

  it("une prime ou une ligne sans présentation ne porte jamais de phrase", () => {
    const v = vue(
      [
        lig({
          id: "prime",
          activite: "prime_challenge",
          presentationId: null,
          presentationApporteurId: null,
          autofactureNumero: "AXI-APP-2026-0002",
        }),
      ],
      examen(["p1"]),
    );
    expect(JSON.stringify(v)).not.toContain("verification");
  });
});

describe("silence pour le parrain", () => {
  const part = (o: Partial<CommissionLue> = {}) =>
    lig({
      id: "part",
      presentationId: "pf",
      presentationApporteurId: FILLEUL,
      parrainage: true,
      statut: "due",
      montantCents: 3_000,
      autofactureNumero: "AXI-APP-2026-0007",
      autofactureEmiseAt: new Date("2026-12-01T09:00:00Z"),
      ...o,
    });
  const montee = (extra: object) => vue([part()], extra);

  it("jamais de phrase de vérification sur une part de parrainage, examen ouvert ou clos", () => {
    for (const examen of [
      { enCours: new Set(["pf"]), termines: new Set<string>() },
      { enCours: new Set<string>(), termines: new Set(["pf"]) },
    ]) {
      expect(JSON.stringify(montee({ examen }))).not.toContain("verification");
    }
  });

  it("la part dont la présentation est suspendue n'est ni dite ni comptée, comme pour un litige", () => {
    const suspendue = montee({ presentationsSuspendues: new Set(["pf"]) });
    const litige = vue([part({ litigeDepuis: new Date("2026-12-02T09:00:00Z") })]);
    expect(suspendue.horsEntreprise).toEqual([]);
    expect(JSON.stringify(suspendue)).toBe(JSON.stringify(litige));
  });

  it("sans suspension, la part s'affiche (la vue d'avant)", () => {
    expect(montee({}).horsEntreprise.map((c) => c.nature)).toEqual(["Parrainage"]);
  });
});

describe("textes de la console des versements", () => {
  it("l'en-tête gère le singulier et le pluriel", () => {
    expect(TEXTES_VERSEMENT_EN_EXAMEN.enTete(1)).toBe("1 virement attend la fin d'un examen.");
    expect(TEXTES_VERSEMENT_EN_EXAMEN.enTete(3)).toBe("3 virements attendent la fin d'un examen.");
  });
  it("la ligne et la limite, mot pour mot", () => {
    expect(TEXTES_VERSEMENT_EN_EXAMEN.ligne).toBe(
      "Versement en attente : un appel est en cours d'examen. Décidez d'abord sur la demande.",
    );
    expect(TEXTES_VERSEMENT_EN_EXAMEN.limite("24 décembre 2026")).toBe(
      "Virement à faire avant le 24 décembre 2026. Examen toujours ouvert.",
    );
  });
});
