// @vitest-environment node
// Lecture de la carte « appel réel » : `appel` n'existe que pour le régime appel_v4, les coordonnées suivent exactement la
// carte (jamais plus), les faits d'avant la prise ne sortent que dans les conditions fermées. Données fictives.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  entreprises: [] as Array<Record<string, unknown>>,
  entreprisesPanne: false,
  journal: [] as Array<Record<string, unknown>>,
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
          details: { ville: "Villefictive", message: "Mon message" },
        },
      ],
    },
    emailLog: { findMany: async () => [] },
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
  h.journal = [];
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
    expect(plats(d)).toEqual(RIEN);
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
    expect(plats(d)).toEqual(RIEN);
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
  it("13. faits : jamais le besoin du client, ni le nom de l'entreprise avant la prise", async () => {
    h.entreprises = [entreprise()];
    h.lignes = [ligne({ siretOrigine: "suggestion" })];
    const d = await lire();
    const texte = JSON.stringify(d);
    expect(d.appel!.faits.besoin).toBeNull();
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
  it("14. la lecture de la garde qui échoue retire aussi les coordonnées de la carte", async () => {
    h.lignes = [ligne({ appelPrisAt: PRIS })];
    const d = sansCoordonneesClient(await lire());
    expect(d.appel!.coordonnees).toBeNull();
    expect(d.contactNom).toBeNull();
    expect(d.telephone).toBeNull();
  });
});
