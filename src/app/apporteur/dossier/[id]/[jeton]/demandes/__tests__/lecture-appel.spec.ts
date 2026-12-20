// @vitest-environment node
// Lecture de la carte « appel réel » : `appel` n'existe que pour le régime appel_v4, les coordonnées suivent exactement la
// carte (jamais plus), les faits d'avant la prise ne sortent que dans les conditions fermées. Données fictives.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  entreprises: [] as Array<Record<string, unknown>>,
  entreprisesPanne: false,
  details: {} as Record<string, unknown>,
  journal: [] as Array<Record<string, unknown>>,
  pauses: [] as Array<{ memberId: string }>,
  pausesPanne: null as null | { code?: string },
  presentations: [] as Array<{ id: string }>,
  reservations: [] as Array<{ presentationId: string; reserveeJusquAt: Date }>,
  reservationsPanne: false,
  appelsReservation: 0,
  appelsPause: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v, encryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "g", fenetreRappel: "f" },
  interrupteurEquipeActif: async () => false,
}));
vi.mock("@/server/equipe/demandes/reprise", () => ({ JOB_ID_DEMANDE_VIA_PAGE: "d:" }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: {
      findMany: async (a: { where: { apporteurId: string } }) =>
        h.lignes.filter((l) => (l.apporteurId ?? "a1") === a.where.apporteurId),
    },
    submission: {
      findMany: async () => [
        {
          id: "s1",
          companyName: "Atelier Démo",
          contactName: "Camille Démo",
          contactPhone: "0600000000",
          contactEmail: "camille@exemple.invalid",
          details: { ville: "Villefictive", message: "Mon message", ...h.details },
        },
      ],
    },
    emailLog: { findMany: async () => [] },
    teamMemberReglage: {
      findMany: async () => {
        h.appelsPause++;
        if (h.pausesPanne) throw Object.assign(new Error("panne"), h.pausesPanne);
        return h.pauses;
      },
    },
    presentationEntreprise: {
      findMany: async () => {
        h.appelsReservation++;
        if (h.reservationsPanne) throw new Error("panne");
        return h.presentations;
      },
    },
    presentationReservation: { findMany: async () => h.reservations },
    teamMemberDemandeAppel: { findMany: async () => h.journal },
    prospectionCompany: {
      findMany: async () => {
        if (h.entreprisesPanne) throw new Error("panne");
        return h.entreprises;
      },
    },
  },
}));

import { sansCoordonneesClient } from "../garde-lecture";
import { lireDemandesPourEspace } from "../lecture";

const NOW = new Date("2026-12-18T12:00:00Z");
const PRIS = new Date("2026-12-18T10:00:00Z");
const AVANT = new Date("2026-12-18T14:00:00Z");
const PILE = NOW;
const SIREN = "123456782";
const ligne = (p: Record<string, unknown>) => ({
  id: "d1",
  submissionId: "s1",
  memberId: "m1",
  presentationId: null,
  apporteurId: "a1",
  creeAt: new Date("2026-12-18T09:00:00Z"),
  informe: "avec_coordonnees",
  transmiseAt: new Date("2026-12-18T09:01:00Z"),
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
  rappelSouhaite: true,
  regime: "appel_v4",
  rappelPersonneIssue: null,
  appelPrisAt: null,
  appelJusquAt: AVANT,
  appelEtat: "option",
  appelProlongations: null,
  appelContactId: null,
  siretOrigine: null,
  siren: SIREN,
  gardeJusquAt: AVANT,
  promesseClientAt: new Date("2026-12-18T09:01:00Z"),
  ...p,
});
const entreprise = (p: Record<string, unknown> = {}) => ({
  siren: SIREN,
  secteur: "btp",
  taille: "PME",
  departement: "38",
  statutDiffusion: "diffusible",
  oppositionProspectionRNE: false,
  optOut: false,
  ...p,
});
const lire = async (apporteur = "a1", maintenant = NOW) =>
  (await lireDemandesPourEspace(apporteur, maintenant))[0]!;
const plats = (d: Awaited<ReturnType<typeof lire>>) => ({
  entreprise: d.entreprise,
  contact: d.contactNom,
  telephone: d.telephone,
  email: d.email,
  ville: d.ville,
  message: d.message,
});
const TOUT = {
  entreprise: "Atelier Démo",
  contact: "Camille Démo",
  telephone: "0600000000",
  email: "camille@exemple.invalid",
  ville: "Villefictive",
  message: "Mon message",
};
// Après une reprise : plus aucune coordonnée, mais le nom de l'entreprise reste (comme la carte).
const REPRISE = {
  entreprise: "Atelier Démo",
  contact: null,
  telephone: null,
  email: null,
  ville: null,
  message: null,
};
const RIEN = {
  entreprise: null,
  contact: null,
  telephone: null,
  email: null,
  ville: null,
  message: null,
};

beforeEach(() => {
  h.lignes = [];
  h.entreprises = [];
  h.entreprisesPanne = false;
  h.details = {};
  h.journal = [];
  h.pauses = [];
  h.pausesPanne = null;
  h.presentations = [];
  h.reservations = [];
  h.reservationsPanne = false;
  h.appelsReservation = 0;
  h.appelsPause = 0;
});

describe("lecture : la carte appel", () => {
  it("1. offre : état « offre », aucune coordonnée, aucun champ à plat", async () => {
    h.lignes = [ligne({})];
    const d = await lire();
    expect(d.appel).toMatchObject({
      etat: "offre",
      coordonnees: null,
      fin: AVANT,
      prolongations: 0,
    });
    expect(plats(d)).toEqual(RIEN);
  });
  it("1 bis. demande neuve (état vide, comme l'écrit le moteur) : « offre » jusqu'à l'heure limite de garde", async () => {
    h.lignes = [ligne({ appelEtat: null, appelJusquAt: null, appelProlongations: null })];
    const d = await lire();
    expect(d.appel).toMatchObject({
      etat: "offre",
      coordonnees: null,
      fin: AVANT,
      prolongations: 0,
    });
    expect(plats(d)).toEqual(RIEN);
    // sans heure limite lisible : texte neutre, jamais un bouton
    h.lignes = [
      ligne({ appelEtat: null, appelJusquAt: null, appelProlongations: null, gardeJusquAt: null }),
    ];
    expect((await lire()).appel!.etat).toBe("inconnu");
  });
  it("1 ter. demande neuve sans promesse client lisible (doublon jamais offert) : texte neutre, jamais « offre »", async () => {
    h.lignes = [
      ligne({
        appelEtat: null,
        appelJusquAt: null,
        appelProlongations: null,
        promesseClientAt: null,
      }),
    ];
    const d = await lire();
    expect(d.appel).toMatchObject({ etat: "inconnu", coordonnees: null });
    expect(plats(d)).toEqual(RIEN);
    h.lignes = [
      ligne({
        appelEtat: null,
        appelJusquAt: null,
        appelProlongations: null,
        promesseClientAt: new Date("pas une date"),
      }),
    ];
    expect((await lire()).appel!.etat).toBe("inconnu");
  });
  it("2. pris avant l'heure limite : coordonnées, identiques aux champs à plat", async () => {
    h.lignes = [ligne({ appelPrisAt: PRIS })];
    const d = await lire();
    expect(d.appel!.etat).toBe("pris");
    expect(d.appel!.coordonnees).toEqual(TOUT);
    expect(plats(d)).toEqual(TOUT);
  });
  it("3. à l'heure pile : les coordonnées disparaissent de la carte ET des champs à plat", async () => {
    h.lignes = [ligne({ appelPrisAt: PRIS, appelJusquAt: PILE })];
    const d = await lire();
    expect(d.appel!.coordonnees).toBeNull();
    expect(plats(d)).toEqual(RIEN);
  });
  it("4. reprise par l'équipe : état « reprise_equipe », rien", async () => {
    h.lignes = [ligne({ appelPrisAt: PRIS, repriseAt: PRIS })];
    const d = await lire();
    expect(d.appel).toMatchObject({ etat: "reprise_equipe", coordonnees: null });
    expect(plats(d)).toEqual(REPRISE);
  });
  it("5. demande d'un autre apporteur : jamais lue", async () => {
    h.lignes = [ligne({ appelPrisAt: PRIS, apporteurId: "a2" })];
    expect(await lireDemandesPourEspace("a1", NOW)).toEqual([]);
    expect((await lireDemandesPourEspace("a2", NOW))[0]!.appel!.coordonnees).toEqual(TOUT);
  });
  it("6. contact déjà noté, journal muet : « inconnu », rien (carte ET champs à plat)", async () => {
    h.lignes = [ligne({ appelPrisAt: PRIS, appelContactId: "c1" })];
    const d = await lire();
    expect(d.appel).toMatchObject({ etat: "inconnu", coordonnees: null });
    expect(plats(d)).toEqual(RIEN);
  });
  it("6 bis. contact noté et lu au journal : « contact », coordonnées visibles même après l'heure limite (règle unique)", async () => {
    const CONTACT_AT = new Date("2026-12-18T11:00:00Z");
    h.journal = [
      {
        id: "j1",
        demandeId: "d1",
        nature: "contact",
        faitAt: CONTACT_AT,
        remplaceId: null,
        controle: null,
      },
    ];
    for (const appelJusquAt of [AVANT, PILE, new Date("2026-12-18T11:30:00Z")]) {
      h.lignes = [ligne({ appelPrisAt: PRIS, appelContactId: "c1", appelJusquAt })];
      const d = await lire();
      expect(d.appel, String(appelJusquAt)).toMatchObject({ etat: "contact", coordonnees: TOUT });
      expect(plats(d)).toEqual(TOUT);
    }
  });
  it("6 ter. contact noté mais reprise par l'équipe : masqué (reprise)", async () => {
    h.journal = [
      {
        id: "j1",
        demandeId: "d1",
        nature: "contact",
        faitAt: PRIS,
        remplaceId: null,
        controle: null,
      },
    ];
    h.lignes = [ligne({ appelPrisAt: PRIS, appelContactId: "c1", repriseAt: PRIS })];
    const d = await lire();
    expect(d.appel).toMatchObject({ etat: "contact", coordonnees: null });
    expect(plats(d)).toEqual(REPRISE);
  });
  it("6 quater. heure limite passée sans contact : masqué", async () => {
    h.lignes = [ligne({ appelPrisAt: PRIS, appelJusquAt: new Date("2026-12-18T11:00:00Z") })];
    const d = await lire();
    expect(d.appel!.coordonnees).toBeNull();
    expect(plats(d)).toEqual(RIEN);
  });
  it("7. état hors option/essai (ou vide) : « inconnu »", async () => {
    for (const appelEtat of ["libere", "contact", null]) {
      h.lignes = [ligne({ appelPrisAt: PRIS, appelEtat })];
      expect((await lire()).appel).toMatchObject({ etat: "inconnu", coordonnees: null });
    }
  });
  it("8. essai : 1 ou 2 prolongations seulement, sinon « inconnu »", async () => {
    for (const p of [1, 2]) {
      h.lignes = [ligne({ appelPrisAt: PRIS, appelEtat: "essai", appelProlongations: p })];
      const d = await lire();
      expect(d.appel).toMatchObject({ etat: "essai", prolongations: p });
      expect(d.appel!.coordonnees).toEqual(TOUT);
    }
    for (const p of [0, 3, null, -1]) {
      h.lignes = [ligne({ appelPrisAt: PRIS, appelEtat: "essai", appelProlongations: p })];
      expect((await lire()).appel).toMatchObject({ etat: "inconnu", coordonnees: null });
    }
    h.lignes = [ligne({ appelEtat: "essai", appelProlongations: 1 })]; // essai sans prise
    expect((await lire()).appel!.etat).toBe("inconnu");
  });
  it("9. option avec prolongations : « inconnu »", async () => {
    h.lignes = [ligne({ appelProlongations: 1 })];
    expect((await lire()).appel!.etat).toBe("inconnu");
  });
  it("10. autre régime : aucune clé `appel`, lecture inchangée", async () => {
    for (const regime of [null, "garde_v3", "regime_futur"]) {
      h.lignes = [ligne({ regime, appelEtat: null, appelJusquAt: null })];
      const d = await lire();
      expect("appel" in d).toBe(false);
    }
  });
  it("11. faits : seulement origine suggestion/équipe, entreprise diffusible, sans opposition ni désinscription", async () => {
    h.entreprises = [entreprise()];
    for (const siretOrigine of ["suggestion", "equipe"]) {
      h.lignes = [ligne({ siretOrigine })];
      expect((await lire()).appel!.faits).toEqual({
        secteur: "Bâtiment",
        effectif: "Petite ou moyenne entreprise",
        departement: "Département 38",
        besoin: null,
      });
    }
    for (const siretOrigine of ["saisi", null, "autre"]) {
      h.lignes = [ligne({ siretOrigine })];
      expect((await lire()).appel!.faits).toEqual({
        secteur: null,
        effectif: null,
        departement: null,
        besoin: null,
      });
    }
  });
  it("12. faits : non diffusible, opposition, désinscription, panne ou valeur hors liste : aucun fait", async () => {
    const vide = { secteur: null, effectif: null, departement: null, besoin: null };
    h.lignes = [ligne({ siretOrigine: "suggestion" })];
    for (const e of [
      entreprise({ statutDiffusion: "non_diffusible" }),
      entreprise({ statutDiffusion: "partiel" }),
      entreprise({ statutDiffusion: null }),
      entreprise({ oppositionProspectionRNE: true }),
      entreprise({ optOut: true }),
    ]) {
      h.entreprises = [e];
      expect((await lire()).appel!.faits).toEqual(vide);
    }
    h.entreprises = [entreprise({ secteur: "autre", taille: "XL", departement: "999" })];
    expect((await lire()).appel!.faits).toEqual(vide);
    h.entreprises = [entreprise({ departement: "2A", secteur: "x" })];
    expect((await lire()).appel!.faits).toMatchObject({
      departement: "Département 2A",
      secteur: null,
    });
    h.entreprises = [entreprise()];
    h.entreprisesPanne = true;
    expect((await lire()).appel!.faits).toEqual(vide);
  });
  it("13. faits : jamais le message du client, ni le nom de l'entreprise avant la prise", async () => {
    h.entreprises = [entreprise()];
    h.details = { unifiedType: "formation", subType: "texte libre secret" };
    h.lignes = [ligne({ siretOrigine: "suggestion" })];
    const d = await lire();
    const texte = JSON.stringify(d);
    expect(d.appel!.faits.besoin).toBe("Formation IA");
    expect(texte).not.toContain("texte libre secret");
    for (const m of [
      "Atelier Démo",
      "Camille",
      "0600000000",
      "exemple.invalid",
      "Villefictive",
      "Mon message",
    ])
      expect(texte).not.toContain(m);
  });
  it("13 bis. besoin : lu sans faits d'entreprise, et malgré une entreprise opposée ; après la prise, plus de besoin à la carte", async () => {
    h.details = { unifiedType: "audit" };
    h.lignes = [ligne({ siretOrigine: null })];
    expect((await lire()).appel!.faits).toEqual({
      secteur: null,
      effectif: null,
      departement: null,
      besoin: "Audit IA",
    });
    h.entreprises = [entreprise({ oppositionProspectionRNE: true })];
    h.lignes = [ligne({ siretOrigine: "suggestion" })];
    expect((await lire()).appel!.faits).toEqual({
      secteur: null,
      effectif: null,
      departement: null,
      besoin: "Audit IA",
    });
    h.entreprises = [entreprise()];
    expect((await lire()).appel!.faits).toMatchObject({
      secteur: "Bâtiment",
      besoin: "Audit IA",
    });
    h.lignes = [ligne({ appelPrisAt: PRIS })];
    expect((await lire()).appel!.faits.besoin).toBeNull();
  });
  it("13 ter. besoin : valeur hostile, inconnue ou hors besoin client : aucun besoin", async () => {
    h.lignes = [ligne({})];
    for (const unifiedType of [
      "presse",
      "recrutement",
      "partenariat",
      "investisseur",
      "speaker",
      "support_client",
      "autre",
      "inconnu",
      "__proto__",
      "constructor",
      "toString",
      "",
      42,
      ["audit"],
      { audit: 1 },
      null,
    ]) {
      h.details = { unifiedType };
      expect((await lire()).appel!.faits.besoin, JSON.stringify(unifiedType)).toBeNull();
    }
  });
  it("14. la lecture de la garde qui échoue retire aussi les coordonnées de la carte", async () => {
    h.lignes = [ligne({ appelPrisAt: PRIS })];
    const d = sansCoordonneesClient(await lire());
    expect(d.appel!.coordonnees).toBeNull();
    expect(d.contactNom).toBeNull();
    expect(d.telephone).toBeNull();
  });

  // ── fin de la réservation après le contact, pause posée après l'offre ──
  const contactNote = (id: string) => ({
    id: `j-${id}`,
    demandeId: id,
    nature: "contact",
    faitAt: new Date("2026-12-18T11:00:00Z"),
    remplaceId: null,
    controle: null,
  });
  const PRES = "00000000-0000-4000-8000-000000000001";
  const FIN = new Date("2027-02-16T11:00:00Z");

  it("13. contact noté : la fin réelle de la réservation est lue, en UN lot pour toutes les demandes", async () => {
    h.journal = [contactNote("d1"), contactNote("d2")];
    h.presentations = [{ id: PRES }];
    h.reservations = [{ presentationId: PRES, reserveeJusquAt: FIN }];
    h.lignes = [
      ligne({ appelPrisAt: PRIS, appelContactId: "c1", presentationId: PRES }),
      ligne({ id: "d2", appelPrisAt: PRIS, appelContactId: "c2", presentationId: PRES }),
    ];
    const ds = await lireDemandesPourEspace("a1", NOW);
    for (const d of ds)
      expect(d.appel!.contact).toMatchObject({ suite: "reservee", reserveeJusqua: FIN });
    expect(h.appelsReservation).toBe(1);
  });
  it("14. réservation introuvable, échue, ou lecture en erreur : texte prudent d'aujourd'hui", async () => {
    h.journal = [contactNote("d1")];
    h.lignes = [ligne({ appelPrisAt: PRIS, appelContactId: "c1", presentationId: PRES })];
    expect((await lire()).appel!.contact).toMatchObject({ suite: "a_trancher" });
    h.presentations = [{ id: PRES }];
    h.reservations = [{ presentationId: PRES, reserveeJusquAt: new Date("2026-12-18T11:59:59Z") }];
    expect((await lire()).appel!.contact).toMatchObject({ suite: "a_trancher" });
    h.reservationsPanne = true;
    expect((await lire()).appel!.contact).toMatchObject({ suite: "a_trancher" });
    // Présentation qui n'est pas la sienne : ignorée.
    h.reservationsPanne = false;
    h.presentations = [];
    h.reservations = [{ presentationId: PRES, reserveeJusquAt: FIN }];
    expect((await lire()).appel!.contact).toMatchObject({ suite: "a_trancher" });
  });
  it("15. aucune demande avec contact et présentation : aucune lecture de réservation", async () => {
    h.lignes = [ligne({})];
    await lire();
    expect(h.appelsReservation).toBe(0);
  });
  it("16. pause posée après l'offre, avant la prise : état « pause », aucune coordonnée ; déjà prise : continue", async () => {
    h.lignes = [ligne({ appelEtat: null, appelJusquAt: null })];
    h.pauses = [{ memberId: "m1" }];
    const d = await lire();
    expect(d.appel).toMatchObject({ etat: "pause", coordonnees: null });
    expect(plats(d)).toEqual(RIEN);
    expect(h.appelsPause).toBe(1);
    h.lignes = [ligne({ appelPrisAt: PRIS, appelEtat: "option", appelProlongations: 0 })];
    expect((await lire()).appel).toMatchObject({ etat: "pris", coordonnees: TOUT });
  });
  it("17. pause : lecture en erreur = pause (dans le doute) ; table absente = active", async () => {
    h.lignes = [ligne({ appelEtat: null, appelJusquAt: null })];
    h.pausesPanne = {};
    expect((await lire()).appel!.etat).toBe("pause");
    h.pausesPanne = { code: "P2021" };
    expect((await lire()).appel!.etat).toBe("offre");
  });
});
