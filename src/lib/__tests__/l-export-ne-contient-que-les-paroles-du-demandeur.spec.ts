/**
 * L'EXPORT ART. 15 NE CONTIENT QUE LES PAROLES DU DEMANDEUR (chantier visio,
 * PR 2 ; plan §3.15, V7-10).
 *
 * Jeu à DEUX participants côté client : Alice (qui demande son export) et
 * Bruno. La base rend volontairement les segments et les faits des deux
 * (le code ne doit pas se fier au seul filtre de la requête). Attendu :
 *   · les paroles d'Alice sont rendues, celles de Bruno jamais ;
 *   · un fait dont Alice est le SUJET mais que Bruno a dit (« c'est Alice qui
 *     décide ») est rendu en ÉNONCÉ SEUL : la citation est la phrase de Bruno ;
 *   · un fait qu'Alice a dit est rendu avec sa citation (ses propres mots) ;
 *   · un fait de Bruno sur quelqu'un d'autre n'apparaît pas ;
 *   · une citation n'est rendue que si le LOCUTEUR est validé : participation
 *     dont Will a validé la voix, ou `contactLocuteurId` posé (plan §3.15,
 *     « ses citations (locuteur validé) ») ;
 *   · un fait REJETÉ (par exemple pour `rectification` : mal attribué) ou
 *     REMPLACÉ ne rend jamais sa citation : ce sont peut-être les mots d'un
 *     autre ;
 *   · rien n'est rendu chiffré.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const CLE_INITIALE = process.env["PII_ENCRYPTION_KEY"];
process.env["PII_ENCRYPTION_KEY"] = "c".repeat(64);

const donnees = vi.hoisted(() => ({
  segments: [] as unknown[],
  faits: [] as unknown[],
  participations: [] as unknown[],
  preaudit: [] as unknown[],
  preauditAppels: [] as unknown[],
}));

vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string) => `h:${e.trim().toLowerCase()}`,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    clientContactAdresse: { findMany: async () => [{ contactId: "contact-alice" }] },
    clientContact: {
      findMany: async () => [
        {
          id: "contact-alice",
          nom: "Alice Martin",
          fonction: "DRH",
          telephone: null,
          statut: "actif",
          partiLe: null,
          oppositionIaLe: null,
          client: { raisonSociale: "Entreprise Fictive" },
          adresses: [{ email: "alice@exemple.fr", nature: "pro", emailHash: "h:alice@exemple.fr" }],
        },
      ],
    },
    rencontreParticipant: { findMany: async () => donnees.participations },
    rencontre: {
      findMany: async () => [
        {
          id: "r1",
          titre: "Rendez-vous du 1er octobre",
          debutReel: new Date("2026-10-01"),
          debutPrevu: null,
        },
      ],
    },
    projetContact: { findMany: async () => [] },
    clientTache: { findMany: async () => [] },
    projet: { findMany: async () => [] },
    transcriptionSegment: { findMany: async () => donnees.segments },
    fait: { findMany: async () => donnees.faits },
    enregistrementConsentement: {
      findMany: async () => [
        { type: "declaration_axion", survenuLe: new Date("2026-10-01"), versionTexte: "v1" },
      ],
    },
    questionnaireCadrage: { findMany: async () => [] },
    questionnaireAvantAudit: { findMany: async () => [] },
    questionnaireAvantAuditEnvoi: {
      findMany: async (arg: unknown) => {
        donnees.preauditAppels.push(arg);
        return donnees.preaudit;
      },
    },
    questionnaireQuestion: { findMany: async () => [] },
    emailSuivi: { findMany: async () => [] },
    devisAssistantBrouillon: { findMany: async () => [] },
    clientFusion: { findMany: async () => [] },
    espaceClientMembre: { findMany: async () => [] },
    espaceClientLien: { findMany: async () => [] },
    espaceClientSession: { findMany: async () => [] },
    emailManuel: { findMany: async () => [] },
    emailZohoEnvoye: { findMany: async () => [] },
    emailManuelPieceJointe: { findMany: async () => [] },
  },
}));

import { chiffrerParole } from "../chiffrer-parole";
import { exporterDossierClientPour } from "../rgpd-dossier-client";

const ENREGISTREMENT = { enregistrement: { rencontreId: "r1" } };

beforeAll(() => {
  process.env["PII_ENCRYPTION_KEY"] = "c".repeat(64);
});
afterAll(() => {
  if (CLE_INITIALE === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = CLE_INITIALE;
});

beforeEach(() => {
  donnees.preaudit = [];
  donnees.preauditAppels = [];
  donnees.participations = [
    { id: "p-alice", role: "client", voixValideeLe: new Date("2026-10-01"), rencontreId: "r1" },
  ];
  donnees.segments = [
    {
      participantId: "p-alice",
      debutMs: 1_000,
      texte: chiffrerParole("Nous voulons former douze personnes."),
      transcription: ENREGISTREMENT,
    },
    {
      participantId: "p-bruno",
      debutMs: 2_000,
      texte: chiffrerParole("PAROLE-DE-BRUNO : mon arrêt maladie."),
      transcription: ENREGISTREMENT,
    },
  ];
  donnees.faits = [
    {
      type: "decideur",
      enonce: chiffrerParole("Alice décide de l'achat."),
      citation: chiffrerParole("CITATION-DE-BRUNO : c'est Alice qui décide"),
      constateLe: new Date("2026-10-01"),
      contactSujetId: "contact-alice",
      contactLocuteurId: null,
      participantLocuteurId: "p-bruno",
      statut: "propose",
    },
    {
      type: "nb_participants",
      enonce: chiffrerParole("Douze personnes à former."),
      citation: chiffrerParole("nous voulons former douze personnes"),
      constateLe: new Date("2026-10-01"),
      contactSujetId: null,
      contactLocuteurId: null,
      participantLocuteurId: "p-alice",
      statut: "valide",
    },
    {
      type: "budget",
      enonce: chiffrerParole("FAIT-DE-BRUNO-SUR-UN-AUTRE"),
      citation: chiffrerParole("CITATION-DE-BRUNO-SUR-UN-AUTRE"),
      constateLe: new Date("2026-10-01"),
      contactSujetId: "contact-bruno",
      contactLocuteurId: null,
      participantLocuteurId: "p-bruno",
      statut: "propose",
    },
  ];
});

describe("l'export ne contient que les paroles du demandeur", () => {
  it("rend les paroles d'Alice et jamais celles de Bruno", async () => {
    const ex = await exporterDossierClientPour("alice@exemple.fr");
    expect(ex.paroles.map((p) => p.texte)).toEqual(["Nous voulons former douze personnes."]);
    expect(JSON.stringify(ex)).not.toContain("PAROLE-DE-BRUNO");
  });

  it("un fait sur Alice dit par Bruno : énoncé seul, jamais la citation de Bruno", async () => {
    const ex = await exporterDossierClientPour("alice@exemple.fr");
    expect(ex.faitsVousConcernant).toEqual([
      { type: "decideur", enonce: "Alice décide de l'achat.", constateLe: new Date("2026-10-01") },
    ]);
    expect(JSON.stringify(ex)).not.toContain("CITATION-DE-BRUNO");
  });

  it("un fait dit par Alice : énoncé et citation", async () => {
    const ex = await exporterDossierClientPour("alice@exemple.fr");
    expect(ex.vosPropos).toHaveLength(1);
    expect(ex.vosPropos[0]?.citation).toBe("nous voulons former douze personnes");
  });

  it("un fait de Bruno sur un autre n'apparaît pas", async () => {
    const ex = await exporterDossierClientPour("alice@exemple.fr");
    expect(JSON.stringify(ex)).not.toContain("FAIT-DE-BRUNO-SUR-UN-AUTRE");
  });

  it("rien n'est rendu chiffré, et la fiche, la rencontre et la preuve d'accord y sont", async () => {
    const ex = await exporterDossierClientPour("alice@exemple.fr");
    expect(JSON.stringify(ex)).not.toContain("enc:v1:");
    expect(ex.personnes[0]?.nom).toBe("Alice Martin");
    expect(ex.rencontres[0]?.titre).toBe("Rendez-vous du 1er octobre");
    expect(ex.preuvesAccord[0]?.type).toBe("declaration_axion");
    expect(ex.avertissements).toEqual([]);
  });

  it("un texte indéchiffrable est DIT dans l'export, jamais rendu chiffré", async () => {
    donnees.segments = [
      {
        participantId: "p-alice",
        debutMs: 1,
        texte: "enc:v1:00:00:00",
        transcription: ENREGISTREMENT,
      },
    ];
    const ex = await exporterDossierClientPour("alice@exemple.fr");
    expect(ex.paroles).toEqual([]);
    expect(ex.avertissements.join(" ")).toContain("paroles");
  });

  it("voix NON validée : ni la citation ni l'énoncé ne sont rendus comme ses propos", async () => {
    // Une seconde rencontre où Will n'a pas encore validé « CLIENT_1 = Alice » :
    // la participation est à elle (même adresse), mais rien ne dit que la voix
    // attribuée par l'extraction est la sienne.
    donnees.participations = [
      ...donnees.participations,
      { id: "p-alice-r2", role: "client", voixValideeLe: null, rencontreId: "r1" },
    ];
    donnees.faits = [
      ...donnees.faits,
      {
        type: "delai",
        enonce: chiffrerParole("ENONCE-VOIX-NON-VALIDEE"),
        citation: chiffrerParole("CITATION-VOIX-NON-VALIDEE"),
        constateLe: new Date("2026-10-02"),
        contactSujetId: null,
        contactLocuteurId: null,
        participantLocuteurId: "p-alice-r2",
        statut: "propose",
      },
    ];
    const ex = await exporterDossierClientPour("alice@exemple.fr");
    expect(JSON.stringify(ex)).not.toContain("CITATION-VOIX-NON-VALIDEE");
    expect(JSON.stringify(ex)).not.toContain("ENONCE-VOIX-NON-VALIDEE");
    expect(ex.vosPropos.map((f) => f.type)).toEqual(["nb_participants"]);
  });

  it("voix non validée mais Alice est le SUJET : énoncé seul, sans citation", async () => {
    donnees.participations = [
      ...donnees.participations,
      { id: "p-alice-r2", role: "client", voixValideeLe: null, rencontreId: "r1" },
    ];
    donnees.faits = [
      {
        type: "decideur",
        enonce: chiffrerParole("Alice signe les bons de commande."),
        citation: chiffrerParole("CITATION-SUJET-VOIX-NON-VALIDEE"),
        constateLe: new Date("2026-10-02"),
        contactSujetId: "contact-alice",
        contactLocuteurId: null,
        participantLocuteurId: "p-alice-r2",
        statut: "propose",
      },
    ];
    const ex = await exporterDossierClientPour("alice@exemple.fr");
    expect(ex.vosPropos).toEqual([]);
    expect(ex.faitsVousConcernant.map((f) => f.enonce)).toEqual([
      "Alice signe les bons de commande.",
    ]);
    expect(JSON.stringify(ex)).not.toContain("CITATION-SUJET-VOIX-NON-VALIDEE");
  });

  it("contactLocuteurId posé (locuteur validé) : la citation est rendue", async () => {
    donnees.faits = [
      {
        type: "besoin",
        enonce: chiffrerParole("Former l'équipe commerciale."),
        citation: chiffrerParole("former notre équipe commerciale"),
        constateLe: new Date("2026-10-02"),
        contactSujetId: null,
        contactLocuteurId: "contact-alice",
        participantLocuteurId: null,
        statut: "propose",
      },
    ];
    const ex = await exporterDossierClientPour("alice@exemple.fr");
    expect(ex.vosPropos[0]?.citation).toBe("former notre équipe commerciale");
  });

  it.each(["rejete", "remplace"])(
    "un fait %s (peut-être les mots d'un autre) ne rend jamais sa citation",
    async (statut) => {
      donnees.faits = [
        ...donnees.faits,
        {
          type: "budget",
          enonce: chiffrerParole(`ENONCE-FAIT-${statut}`),
          citation: chiffrerParole(`CITATION-FAIT-${statut}`),
          constateLe: new Date("2026-10-02"),
          contactSujetId: null,
          contactLocuteurId: null,
          participantLocuteurId: "p-alice",
          statut,
          motifRejet: statut === "rejete" ? "rectification" : null,
        },
      ];
      const ex = await exporterDossierClientPour("alice@exemple.fr");
      expect(JSON.stringify(ex)).not.toContain(`CITATION-FAIT-${statut}`);
      expect(JSON.stringify(ex)).not.toContain(`ENONCE-FAIT-${statut}`);
      expect(ex.vosPropos.map((f) => f.type)).toEqual(["nb_participants"]);
    },
  );
});

describe("questionnaire de pré-audit dans l'export (2026-10-24)", () => {
  it("ne demande que les réponses du DIRIGEANT, par réservation OU adresse d'envoi", async () => {
    await exporterDossierClientPour("Alice@exemple.fr");
    const where = (donnees.preauditAppels[0] as { where: Record<string, unknown> }).where;
    expect(where).toEqual({
      mode: "main",
      questionnaire: {
        OR: [
          { rencontre: { calendlyEvent: { inviteeEmail: "Alice@exemple.fr" } } },
          { destinataireHash: "h:alice@exemple.fr" },
        ],
      },
    });
  });

  it("rend les réponses déchiffrées, jamais le texte chiffré", async () => {
    donnees.preaudit = [
      {
        mode: "main",
        recuLe: new Date("2026-10-20"),
        donnees: chiffrerParole('{"donnees":{"ent_nom":"REPONSE-DU-DIRIGEANT"}}'),
      },
    ];
    const ex = await exporterDossierClientPour("alice@exemple.fr");
    expect(ex.questionnairesPreaudit).toHaveLength(1);
    expect(JSON.stringify(ex)).toContain("REPONSE-DU-DIRIGEANT");
    expect(JSON.stringify(ex)).not.toContain("enc:v1:");
  });
});
