import { describe, expect, it } from "vitest";
import { minutesOuvreesEntre } from "@/lib/heures-ouvrees";
import {
  alerteSuiviSansSuite,
  choixSuiviValide,
  evaluerAffectation,
  finPriorite,
  gardeLEntreprise,
  horodatageReservation,
  NOTE_SUIVI_MAX,
  premierGesteGardeAt,
  siretRetenu,
  validerNoteSuivi,
  validerSuivi,
  type ContexteAffectation,
} from "../affectation-demande-regles";

// Mercredi 16 décembre 2026, 10 h 00 à Paris (UTC+1) = 09:00Z.
const RECUE = new Date("2026-12-16T09:00:00Z");
const FIN = new Date("2026-12-16T13:00:00Z"); // 14 h 00 Paris
const min = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

const base: ContexteAffectation = {
  avenantV2Accepte: true,
  recueAt: RECUE,
  maintenant: min(RECUE, 30),
  entrepriseDejaClienteALaReception: false,
  reservationAutreAt: null,
  gestes: [],
  actuelle: null,
};
const evalue = (p: Partial<ContexteAffectation>) => evaluerAffectation({ ...base, ...p });

describe("priorité de 4 heures ouvrées", () => {
  it("4 h ouvrées exactement, en semaine", () => {
    expect(finPriorite(RECUE)).toEqual(FIN);
    expect(minutesOuvreesEntre(RECUE, FIN)).toBe(240);
  });
  it("hors plage, le compteur attend l'ouverture ; le week-end ne compte pas", () => {
    // Vendredi 18 déc. 18 h 00 Paris : 1 h reste le vendredi, 3 h le lundi → lundi 12 h 00 Paris.
    expect(finPriorite(new Date("2026-12-18T17:00:00Z"))).toEqual(new Date("2026-12-21T11:00:00Z"));
    // Samedi : première heure ouvrée = lundi 9 h → 13 h Paris.
    expect(finPriorite(new Date("2026-12-19T10:00:00Z"))).toEqual(new Date("2026-12-21T12:00:00Z"));
  });
  it("un jour férié ne compte pas (Noël 2026 : vendredi)", () => {
    // Jeudi 24 déc. 18 h 00 Paris : 1 h le jeudi, puis lundi 28 déc. 9 h → 12 h Paris.
    expect(finPriorite(new Date("2026-12-24T17:00:00Z"))).toEqual(new Date("2026-12-28T11:00:00Z"));
  });
});

describe("D13 révisée : réservation à la date de RÉCEPTION, avec ou sans SIRET", () => {
  it("l'horodatage est la réception si le SIRET est identifié en 5 jours ouvrés au plus", () => {
    expect(horodatageReservation(RECUE)).toBe(RECUE);
    expect(horodatageReservation(RECUE, null)).toBe(RECUE);
    // mercredi 16 déc. + 5 jours ouvrés = mercredi 23 déc. (la fin de ce jour compte)
    const jour5 = new Date("2026-12-23T18:00:00Z");
    expect(horodatageReservation(RECUE, jour5)).toBe(RECUE);
  });
  it("au-delà de 5 jours ouvrés : la date d'identification", () => {
    const tard = new Date("2026-12-24T09:00:00Z");
    expect(horodatageReservation(RECUE, tard)).toBe(tard);
  });
  it("sans SIRET, tant qu'il n'est pas identifié : réception (rien à dater de plus tard)", () => {
    expect(evalue({ identifieAt: null }).affectation).toBe("provisoire");
  });
  it("une déclaration d'un autre apporteur ENTRE réception et identification prime", () => {
    const identifie = min(RECUE, 60 * 24 * 2);
    const autre = min(RECUE, 60 * 24);
    expect(evalue({ identifieAt: identifie, reservationAutreAt: autre })).toEqual({
      affectation: "aucune",
      motif: "reservation_anterieure",
    });
    // après l'identification : la personne passe devant
    expect(
      evalue({ identifieAt: identifie, reservationAutreAt: min(identifie, 5) }).affectation,
    ).toBe("provisoire");
    // sans identification tardive, une réservation postérieure ne prime pas
    expect(evalue({ reservationAutreAt: min(RECUE, 5) }).affectation).toBe("provisoire");
  });
  it("identifié tard : une réservation entre la réception et l'identification est antérieure", () => {
    const identifie = new Date("2026-12-30T09:00:00Z");
    expect(
      evalue({ identifieAt: identifie, reservationAutreAt: new Date("2026-12-28T09:00:00Z") }),
    ).toEqual({ affectation: "aucune", motif: "reservation_anterieure" });
  });
  it("à la réception : provisoire, pendant la priorité", () => {
    expect(evalue({})).toEqual({ affectation: "provisoire", motif: "priorite_en_cours" });
  });
  it("elle cède devant une réservation ANTÉRIEURE d'une autre personne", () => {
    const avant = min(RECUE, -1);
    expect(evalue({ reservationAutreAt: avant })).toEqual({
      affectation: "aucune",
      motif: "reservation_anterieure",
    });
    // déjà provisoire, l'identification révèle l'antériorité : elle cède
    expect(evalue({ reservationAutreAt: avant, actuelle: "provisoire" }).affectation).toBe(
      "perdue",
    );
  });
  it("elle l'emporte sur une réservation POSTÉRIEURE", () => {
    expect(evalue({ reservationAutreAt: min(RECUE, 1) }).affectation).toBe("provisoire");
  });
  it("égalité d'horodatage : un humain tranche", () => {
    expect(evalue({ reservationAutreAt: RECUE })).toEqual({
      affectation: "a_trancher",
      motif: "horodatage_egal",
    });
  });
  it("elle tombe si l'entreprise était déjà cliente", () => {
    expect(evalue({ entrepriseDejaClienteALaReception: true })).toEqual({
      affectation: "aucune",
      motif: "deja_cliente",
    });
    expect(
      evalue({ entrepriseDejaClienteALaReception: true, actuelle: "provisoire" }).affectation,
    ).toBe("perdue");
    // déjà cliente À LA RÉCEPTION (valeur datée, stable) : même une gardée tombe
    expect(
      evalue({ entrepriseDejaClienteALaReception: true, actuelle: "gardee" }).affectation,
    ).toBe("perdue");
  });
  it("devis émis APRÈS le geste : l'appelant passe false (état à la réception), elle reste gardée", () => {
    const geste = [{ geste: "joint" as const, gesteAt: min(RECUE, 10) }];
    expect(
      evalue({
        entrepriseDejaClienteALaReception: false,
        gestes: geste,
        actuelle: "gardee",
        maintenant: min(RECUE, 60 * 24 * 30),
      }),
    ).toEqual({ affectation: "gardee", motif: "geste_dans_la_priorite" });
  });
  it("gardée : un contrôle devenu impossible APRÈS COUP ou un avenant lu faux ne la retirent pas", () => {
    const gestes = [{ geste: "pas_joint" as const, gesteAt: min(RECUE, 10) }];
    expect(
      evalue({
        entrepriseDejaClienteALaReception: null,
        gestes,
        actuelle: "gardee",
        controleDejaFait: true,
      }).affectation,
    ).toBe("gardee");
    expect(evalue({ avenantV2Accepte: false, gestes, actuelle: "gardee" }).affectation).toBe(
      "gardee",
    );
  });
  it("relecture de la PR 3825 D2 : gardée SANS contrôle jamais fait (sans SIRET) + contrôle impossible : à trancher", () => {
    const gestes = [{ geste: "joint" as const, gesteAt: min(RECUE, 10) }];
    expect(evalue({ entrepriseDejaClienteALaReception: null, gestes, actuelle: "gardee" })).toEqual(
      { affectation: "a_trancher", motif: "controle_impossible" },
    );
  });
  it("relecture de la PR 3825 parcours 6 : un retour à la ligne CRLF compte pour un caractère", () => {
    const note = `${"a".repeat(140)}\r\n${"b".repeat(139)}`; // 280 caractères à l'écran
    expect(validerNoteSuivi(note)).toEqual({
      ok: true,
      note: `${"a".repeat(140)}\n${"b".repeat(139)}`,
    });
  });
  it("contrôle impossible : à trancher, jamais d'affectation sur un doute", () => {
    expect(evalue({ entrepriseDejaClienteALaReception: null })).toEqual({
      affectation: "a_trancher",
      motif: "controle_impossible",
    });
  });
  it("sans avenant v2 accepté : règle actuelle, aucune affectation", () => {
    expect(evalue({ avenantV2Accepte: false })).toEqual({
      affectation: "aucune",
      motif: "avenant_non_accepte",
    });
  });
});

describe("premier geste", () => {
  const joint = (m: number) => ({ geste: "joint" as const, gesteAt: min(RECUE, m) });
  const pasJoint = (m: number) => ({ geste: "pas_joint" as const, gesteAt: min(RECUE, m) });
  const prevu = (m: number) => ({ geste: "prevu" as const, gesteAt: min(RECUE, m) });

  it("joint OU pas joint garde l'entreprise ; prévu seulement, non", () => {
    expect(gardeLEntreprise("joint")).toBe(true);
    expect(gardeLEntreprise("pas_joint")).toBe(true);
    expect(gardeLEntreprise("prevu")).toBe(false);
  });
  it.each([
    ["joint", [joint(10)]],
    ["pas joint", [pasJoint(10)]],
  ])("%s dans la priorité : gardée", (_n, gestes) => {
    expect(evalue({ gestes, maintenant: min(RECUE, 20) })).toEqual({
      affectation: "gardee",
      motif: "geste_dans_la_priorite",
    });
  });
  it("gardée reste gardée après la fin de la priorité", () => {
    expect(
      evalue({ gestes: [pasJoint(239)], maintenant: min(RECUE, 24 * 60 * 3) }).affectation,
    ).toBe("gardee");
  });
  it("geste à la minute exacte de la fin : compte ; une minute après : non", () => {
    expect(evalue({ gestes: [joint(240)], maintenant: min(RECUE, 241) }).affectation).toBe(
      "gardee",
    );
    // un geste tardif ne garde pas, mais la réservation n'est JAMAIS perdue pour autant
    expect(evalue({ gestes: [joint(241)], maintenant: min(RECUE, 242) }).affectation).toBe(
      "provisoire",
    );
  });
  it("« prévu » ne garde pas, mais la réservation reste : la Société rappelle", () => {
    expect(evalue({ gestes: [prevu(10)], maintenant: min(RECUE, 241) })).toEqual({
      affectation: "provisoire",
      motif: "priorite_depassee_sans_geste",
    });
    expect(evalue({ gestes: [prevu(10)], maintenant: min(RECUE, 100) }).affectation).toBe(
      "provisoire",
    );
  });
  it("sans geste : JAMAIS perdue, ni après 4 heures ouvrées ni des semaines plus tard", () => {
    expect(evalue({ maintenant: FIN }).affectation).toBe("provisoire");
    expect(evalue({ maintenant: min(FIN, 1) }).affectation).toBe("provisoire");
    expect(evalue({ maintenant: min(FIN, 60 * 24 * 40) }).affectation).toBe("provisoire");
  });
  it("un geste antérieur à la réception est ignoré", () => {
    expect(premierGesteGardeAt([joint(-30)], RECUE)).toBeNull();
    expect(premierGesteGardeAt([joint(50), pasJoint(20)], RECUE)).toEqual(min(RECUE, 20));
  });
  it("perdue est terminale, même avec un geste tardif", () => {
    expect(evalue({ actuelle: "perdue", gestes: [joint(5)] })).toEqual({
      affectation: "perdue",
      motif: "deja_perdue",
    });
  });
  it("la priorité n'est jamais une obligation : aucune sanction, seulement la perte de l'entreprise", () => {
    // Le résultat ne porte que l'affectation et son motif : aucun champ de pénalité.
    expect(Object.keys(evalue({ maintenant: min(FIN, 5) })).sort()).toEqual([
      "affectation",
      "motif",
    ]);
  });
});

describe("textes d'écran : la priorité échue n'annonce aucune perte", () => {
  it("le texte du suivi dit que la réservation reste, avec ou sans geste noté", async () => {
    const { TEXTES_SUIVI } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/demandes/textes-demandes");
    expect(TEXTES_SUIVI.unSeulGeste).toContain("reste réservée pour vous");
    expect(TEXTES_SUIVI.unSeulGeste).not.toMatch(/ne la garde pas|perd/i);
  });
});

describe("alerte : aucune suite 5 jours ouvrés après le rappel annoncé", () => {
  const annonce = new Date("2026-12-14T09:00:00Z"); // lundi
  const rappel = new Date("2026-12-16T09:00:00Z"); // mercredi → échéance : mercredi 23 déc.
  const prevu = { geste: "prevu" as const, gesteAt: annonce, rappelPrevuAt: rappel };

  it("pas d'alerte sans rappel annoncé", () => {
    expect(alerteSuiviSansSuite([], rappel)).toEqual({ alerte: false, echeance: null });
    expect(alerteSuiviSansSuite([{ geste: "joint", gesteAt: annonce }], rappel).alerte).toBe(false);
  });
  it("échéance = 5 jours ouvrés après la date annoncée", () => {
    const r = alerteSuiviSansSuite([prevu], rappel);
    expect(r.echeance!.toISOString().slice(0, 10)).toBe("2026-12-23");
    expect(alerteSuiviSansSuite([prevu], new Date("2026-12-22T09:00:00Z")).alerte).toBe(false);
    expect(alerteSuiviSansSuite([prevu], new Date("2026-12-24T09:00:00Z")).alerte).toBe(true);
  });
  it("une suite (joint ou pas joint) depuis l'annonce éteint l'alerte", () => {
    const apres = new Date("2026-12-24T09:00:00Z");
    expect(
      alerteSuiviSansSuite([prevu, { geste: "pas_joint", gesteAt: rappel }], apres).alerte,
    ).toBe(false);
    expect(alerteSuiviSansSuite([prevu, { geste: "joint", gesteAt: rappel }], apres).alerte).toBe(
      false,
    );
  });
  it("un geste d'avant l'annonce n'est pas une suite", () => {
    const avant = { geste: "joint" as const, gesteAt: new Date("2026-12-10T09:00:00Z") };
    expect(alerteSuiviSansSuite([avant, prevu], new Date("2026-12-24T09:00:00Z")).alerte).toBe(
      true,
    );
  });
  it("un nouveau « prévu » repousse l'échéance", () => {
    const plusTard = {
      geste: "prevu" as const,
      gesteAt: new Date("2026-12-22T09:00:00Z"),
      rappelPrevuAt: new Date("2026-12-28T09:00:00Z"),
    };
    expect(alerteSuiviSansSuite([prevu, plusTard], new Date("2026-12-24T09:00:00Z")).alerte).toBe(
      false,
    );
  });
  it("les jours fériés ne comptent pas (rappel le 22 déc. : Noël)", () => {
    const r = alerteSuiviSansSuite(
      [{ geste: "prevu", gesteAt: annonce, rappelPrevuAt: new Date("2026-12-22T09:00:00Z") }],
      annonce,
    );
    // 23, 24, 28, 29, 30 : le 25 est férié.
    expect(r.echeance!.toISOString().slice(0, 10)).toBe("2026-12-30");
  });
});

describe("note de 280 caractères", () => {
  it("facultative : vide ou blanche = null", () => {
    expect(validerNoteSuivi(undefined)).toEqual({ ok: true, note: null });
    expect(validerNoteSuivi("   ")).toEqual({ ok: true, note: null });
  });
  it("280 acceptés, 281 refusés ; les caractères comptent, pas les octets", () => {
    expect(validerNoteSuivi("é".repeat(NOTE_SUIVI_MAX)).ok).toBe(true);
    expect(validerNoteSuivi("é".repeat(NOTE_SUIVI_MAX + 1))).toEqual({
      ok: false,
      motif: "trop_longue",
    });
    expect(validerNoteSuivi("😀".repeat(NOTE_SUIVI_MAX)).ok).toBe(true);
  });
  it("la note est rognée mais jamais coupée en silence", () => {
    expect(validerNoteSuivi("  bonjour  ")).toEqual({ ok: true, note: "bonjour" });
    expect(validerNoteSuivi(`${"a".repeat(NOTE_SUIVI_MAX)} `).ok).toBe(true);
  });
});

describe("validerSuivi", () => {
  const gesteAt = RECUE;
  it("geste inconnu refusé", () => {
    expect(validerSuivi({ geste: "rappele", gesteAt })).toEqual({
      ok: false,
      motif: "geste_inconnu",
    });
  });
  it("« prévu » exige un rappel postérieur au geste", () => {
    expect(validerSuivi({ geste: "prevu", gesteAt })).toEqual({
      ok: false,
      motif: "rappel_manquant",
    });
    expect(validerSuivi({ geste: "prevu", gesteAt, rappelPrevuAt: gesteAt })).toEqual({
      ok: false,
      motif: "rappel_dans_le_passe",
    });
    const ok = validerSuivi({ geste: "prevu", gesteAt, rappelPrevuAt: min(gesteAt, 60 * 24) });
    expect(ok.ok && ok.suivi.rappelPrevuAt).toEqual(min(gesteAt, 60 * 24));
  });
  it("joint et pas joint ne portent pas de rappel", () => {
    const r = validerSuivi({ geste: "joint", gesteAt, rappelPrevuAt: min(gesteAt, 60) });
    expect(r.ok && r.suivi.rappelPrevuAt).toBeNull();
  });
  it("choix et note contrôlés", () => {
    expect(validerSuivi({ geste: "joint", gesteAt, choix: "Visio!" })).toEqual({
      ok: false,
      motif: "choix_invalide",
    });
    expect(validerSuivi({ geste: "joint", gesteAt, note: "x".repeat(281) })).toEqual({
      ok: false,
      motif: "note_trop_longue",
    });
    const r = validerSuivi({ geste: "pas_joint", gesteAt, choix: "rappeler_lundi", note: " ok " });
    expect(r.ok && r.suivi).toMatchObject({
      geste: "pas_joint",
      choix: "rappeler_lundi",
      note: "ok",
    });
  });
  it("code de choix", () => {
    expect(choixSuiviValide("visio")).toBe(true);
    expect(choixSuiviValide("a".repeat(40))).toBe(true);
    expect(choixSuiviValide("a".repeat(41))).toBe(false);
    expect(choixSuiviValide("")).toBe(false);
    expect(choixSuiviValide(null)).toBe(false);
  });
});

describe("SIRET : saisi par la personne, sinon complété en console", () => {
  const VALIDE_A = "73282932000074";
  const VALIDE_B = "35600000000048"; // La Poste : règle de substitution
  it("la saisie de la personne prime", () => {
    expect(siretRetenu(VALIDE_A, VALIDE_B)).toEqual({ siret: VALIDE_A, source: "personne" });
  });
  it("saisie absente ou invalide : la console complète", () => {
    expect(siretRetenu(null, VALIDE_A)).toEqual({ siret: VALIDE_A, source: "console" });
    expect(siretRetenu("12345", VALIDE_A)).toEqual({ siret: VALIDE_A, source: "console" });
    expect(siretRetenu("73282932000075", VALIDE_A)?.source).toBe("console");
  });
  it("les séparateurs d'un Kbis sont acceptés", () => {
    expect(siretRetenu("732 829 320 00074", null)).toEqual({ siret: VALIDE_A, source: "personne" });
  });
  it("rien de valable : null (le champ reste facultatif)", () => {
    expect(siretRetenu("", "")).toBeNull();
    expect(siretRetenu("00000000000000", "abc")).toBeNull();
  });
});
