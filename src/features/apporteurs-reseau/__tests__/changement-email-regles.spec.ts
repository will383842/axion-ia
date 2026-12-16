/**
 * Règles pures du changement d'adresse e-mail (plan 2026-12-12, lot 2) : chaque borne est testée des deux côtés.
 */
import { describe, expect, it } from "vitest";

import {
  BLOCAGE_IBAN_APRES_EMAIL_MS,
  DELAI_CONFIRMATION_MS,
  EMAIL_VALIDE,
  FENETRE_LIMITE_DEMANDES_MS,
  FENETRE_RETOUR_MS,
  LIMITES_DE_DEBIT,
  MAX_DEMANDES_PAR_FENETRE,
  confirmationExpiree,
  dateLisible,
  demandePermiseSurLaFenetre,
  echeanceConfirmation,
  estOuverte,
  ibanBloqueApresChangementEmail,
  ibanPermisA,
  retourEnArrierePossible,
  dateDuChangement,
  oppositionTardiveRecevable,
  nouvelleDemandePermiseA,
  FENETRE_ALERTE_IBAN_MS,
  FENETRE_OPPOSITION_TARDIVE_MS,
  DOUBLON_DEMANDE_SECONDES,
  MOTIF_OPPOSITION_SANS_RETOUR,
  seuilExpiration,
} from "../changement-email-regles";

const H = 3_600_000;
const J = 24 * H;
const T0 = new Date("2026-12-12T10:00:00Z");
const apres = (ms: number) => new Date(T0.getTime() + ms);

describe("valeurs du plan", () => {
  it("24 h, 7 jours, 7 jours, 3 demandes sur 30 jours", () => {
    expect(DELAI_CONFIRMATION_MS).toBe(24 * H);
    expect(FENETRE_RETOUR_MS).toBe(7 * J);
    expect(BLOCAGE_IBAN_APRES_EMAIL_MS).toBe(7 * J);
    expect(FENETRE_LIMITE_DEMANDES_MS).toBe(30 * J);
    expect(MAX_DEMANDES_PAR_FENETRE).toBe(3);
  });

  it("limites de débit : chiffres et clés du plan (jamais d'IP ni d'adresse en clair dans les gabarits de clé)", () => {
    expect(LIMITES_DE_DEBIT.demandeParIp).toEqual({
      cle: "apporteur:email:demande:ip:<ip>",
      essais: 5,
      fenetreSecondes: 3600,
    });
    expect(LIMITES_DE_DEBIT.demandeParApporteur).toEqual({
      cle: "apporteur:email:demande:apporteur:<id>",
      essais: 3,
      fenetreSecondes: 86_400,
    });
    expect(LIMITES_DE_DEBIT.demandeParCible).toEqual({
      cle: "apporteur:email:demande:cible:<hash>",
      essais: 3,
      fenetreSecondes: 86_400,
    });
    expect(LIMITES_DE_DEBIT.confirmerParIp).toEqual({
      cle: "apporteur:email:confirmer:ip:<ip>",
      essais: 10,
      fenetreSecondes: 900,
    });
    expect(LIMITES_DE_DEBIT.opposerParIp).toEqual({
      cle: "apporteur:email:opposer:ip:<ip>",
      essais: 10,
      fenetreSecondes: 900,
    });
    expect(LIMITES_DE_DEBIT.opposerParDemande).toEqual({
      cle: "apporteur:email:opposer:demande:<id>",
      essais: 5,
      fenetreSecondes: 3600,
    });
  });
});

describe("expiration de la confirmation (24 h, strictement)", () => {
  it("à 24 h pile la demande vit encore ; une milliseconde de plus, elle est expirée", () => {
    const d = { statut: "a_confirmer", demandeeAt: T0 };
    expect(confirmationExpiree(d, apres(24 * H))).toBe(false);
    expect(confirmationExpiree(d, apres(24 * H + 1))).toBe(true);
    expect(confirmationExpiree(d, apres(23 * H))).toBe(false);
  });

  it("une demande déjà décidée n'« expire » pas (seule « à confirmer » expire)", () => {
    for (const statut of [
      "confirmee",
      "opposee",
      "annulee",
      "remplacee",
      "expiree",
      "abandonnee",
      "annulee_retour",
    ]) {
      expect(confirmationExpiree({ statut, demandeeAt: T0 }, apres(100 * J))).toBe(false);
    }
  });

  it("le seuil d'écriture et l'échéance signée sont la même borne", () => {
    expect(seuilExpiration(apres(24 * H)).getTime()).toBe(T0.getTime());
    expect(echeanceConfirmation(T0).getTime()).toBe(apres(24 * H).getTime());
  });

  it("une seule demande ouverte : seulement « à confirmer »", () => {
    expect(estOuverte("a_confirmer")).toBe(true);
    expect(estOuverte("confirmee")).toBe(false);
  });
});

describe("retour en arrière (7 jours) et blocage de l'IBAN (7 jours)", () => {
  it("J+6 : retour possible ; 7 jours pile : fini ; J+8 : fini", () => {
    expect(retourEnArrierePossible(T0, apres(6 * J))).toBe(true);
    expect(retourEnArrierePossible(T0, apres(7 * J - 1))).toBe(true);
    expect(retourEnArrierePossible(T0, apres(7 * J))).toBe(false);
    expect(retourEnArrierePossible(T0, apres(8 * J))).toBe(false);
  });

  it("IBAN bloqué jusqu'à 7 jours pile, permis ensuite ; la date de fin est confirmeeAt + 7 jours", () => {
    expect(ibanBloqueApresChangementEmail(T0, apres(7 * J - 1))).toBe(true);
    expect(ibanBloqueApresChangementEmail(T0, apres(7 * J))).toBe(false);
    expect(ibanBloqueApresChangementEmail(T0, apres(H))).toBe(true);
    expect(ibanPermisA(T0).getTime()).toBe(apres(7 * J).getTime());
  });

  it("date lisible en français, fuseau de Paris", () => {
    expect(dateLisible(new Date("2026-12-19T10:00:00Z"))).toBe("19 décembre 2026");
    // 23 h UTC le 19 = minuit le 20 à Paris (hiver, UTC+1).
    expect(dateLisible(new Date("2026-12-19T23:30:00Z"))).toBe("20 décembre 2026");
  });
});

describe("plafond de demandes : 3 sur 30 jours glissants", () => {
  const il = (jours: number) => apres(-jours * J);
  it("trois demandes récentes : une quatrième est refusée ; deux : permise", () => {
    expect(demandePermiseSurLaFenetre([il(1), il(5), il(29)], T0)).toBe(false);
    expect(demandePermiseSurLaFenetre([il(1), il(5)], T0)).toBe(true);
  });
  it("une demande de plus de 30 jours (strictement) ne compte plus ; à 30 jours pile elle ne compte plus non plus", () => {
    expect(demandePermiseSurLaFenetre([il(1), il(5), il(31)], T0)).toBe(true);
    expect(demandePermiseSurLaFenetre([il(1), il(5), il(30)], T0)).toBe(true);
  });
});

describe("EMAIL_VALIDE (partagée avec la correction de la console)", () => {
  it.each(["a@exemple.fr", "prenom.nom+tag@sous.exemple.invalid"])("accepte %s", (a) => {
    expect(EMAIL_VALIDE.test(a)).toBe(true);
  });
  it.each([
    "",
    "a",
    "a@b",
    "a@b.c",
    "a b@exemple.fr",
    "a@exemple.fr,b@exemple.fr",
    "<a>@exemple.fr",
    "a@@exemple.fr",
  ])("refuse « %s »", (a) => {
    expect(EMAIL_VALIDE.test(a)).toBe(false);
  });
});

describe("règles de la correction 3592", () => {
  it("valeurs : 30 j, 30 j, 120 s, marque, limite doublon", () => {
    expect(FENETRE_ALERTE_IBAN_MS).toBe(30 * J);
    expect(FENETRE_OPPOSITION_TARDIVE_MS).toBe(30 * J);
    expect(DOUBLON_DEMANDE_SECONDES).toBe(120);
    expect(MOTIF_OPPOSITION_SANS_RETOUR).toBe("opposition_sans_retour");
    expect(LIMITES_DE_DEBIT.doublonDemande).toEqual({
      cle: "apporteur:email:demande:doublon:<id>",
      essais: 1,
      fenetreSecondes: 120,
    });
  });

  it("dateDuChangement : retour daté par l'opposition, confirmée par la confirmation, sinon null", () => {
    const c = apres(-10 * J);
    const o = apres(-2 * J);
    expect(dateDuChangement({ statut: "annulee_retour", confirmeeAt: c, opposeeAt: o })).toEqual(o);
    expect(dateDuChangement({ statut: "annulee_retour", confirmeeAt: c, opposeeAt: null })).toEqual(
      c,
    );
    expect(dateDuChangement({ statut: "confirmee", confirmeeAt: c, opposeeAt: null })).toEqual(c);
    expect(dateDuChangement({ statut: "opposee", confirmeeAt: null, opposeeAt: o })).toBeNull();
  });

  it("opposition tardive : bornes 29,99 j / 30 j, départ confirmeeAt si confirmée, demandeeAt sinon", () => {
    const il = (ms: number) => apres(-ms);
    const conf = (ms: number) => ({
      statut: "confirmee",
      demandeeAt: il(60 * J),
      confirmeeAt: il(ms),
    });
    expect(oppositionTardiveRecevable(conf(30 * J - 1000), T0)).toBe(true);
    expect(oppositionTardiveRecevable(conf(30 * J), T0)).toBe(false);
    const rempl = (ms: number) => ({ statut: "remplacee", demandeeAt: il(ms), confirmeeAt: null });
    expect(oppositionTardiveRecevable(rempl(29.99 * J), T0)).toBe(true);
    expect(oppositionTardiveRecevable(rempl(31 * J), T0)).toBe(false);
  });

  it("nouvelle demande permise 7 jours après la confirmation : bornes 6,99 j / 7 j", () => {
    const c = apres(-6.99 * J);
    expect(nouvelleDemandePermiseA(c).getTime() > T0.getTime()).toBe(true);
    expect(nouvelleDemandePermiseA(apres(-7 * J)).getTime()).toBe(T0.getTime());
  });
});
