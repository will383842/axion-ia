/**
 * Fiche E6 — l'adresse du destinataire dans le fil des échanges (décision de Will, 30/11/2026).
 *
 * Dans la fiche client, les administrateurs (rôles `admin` et `super_admin` SEULEMENT) voient
 * l'adresse du destinataire de chaque e-mail du fil. Ce que ces specs tiennent :
 *   · sans le drapeau `avecAdresse`, l'adresse n'est NI rendue NI DEMANDÉE à la base ;
 *   · avec le drapeau, elle est déchiffrée avant d'être rendue ;
 *   · illisible (chiffré cassé, clé absente, forme qui n'est pas une adresse), elle est ABSENTE —
 *     jamais une erreur, jamais un chiffré à l'écran.
 *
 * Le montage des mocks est celui de
 * `le-fil-des-echanges-reunit-rendez-vous-e-mails-et-courriers.spec.tsx` : seules les lectures
 * Prisma et le rattachement au client sont doublés, le reste du module est le vrai.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  rencontre: { findMany: vi.fn() },
  emailLog: { findMany: vi.fn() },
  emailOutbox: { findMany: vi.fn() },
  questionnaireAvantAuditCourrier: { findMany: vi.fn() },
  // Fusions de fiches : aucune dans ces scénarios (la fiche ne couvre qu'elle-même).
  clientFusion: { findMany: vi.fn(async () => []) },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const idsMock = vi.hoisted(() => vi.fn());
vi.mock("@/features/admin-emails/rattachement-client", () => ({ idsLiesAuClient: idsMock }));

import { encryptPii } from "@/lib/pii-crypto";
import { lireFilDesEchanges } from "../fil-des-echanges";

const ADRESSE = "claire.enregistree@exemple-fictif.fr";

// Une clé de test : sans elle, `encryptPii` rendrait le clair et « l'adresse est déchiffrée »
// ne prouverait rien. Restaurée telle qu'on l'a trouvée (le reste de la suite n'en dépend pas).
const CLE_TEST = "a".repeat(64);
let cleAvant: string | undefined;
beforeAll(() => {
  cleAvant = process.env["PII_ENCRYPTION_KEY"];
  process.env["PII_ENCRYPTION_KEY"] = CLE_TEST;
});
afterAll(() => {
  if (cleAvant === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = cleAvant;
});

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.clientFusion.findMany.mockResolvedValue([]);
  prismaMock.rencontre.findMany.mockResolvedValue([]);
  prismaMock.emailOutbox.findMany.mockResolvedValue([]);
  prismaMock.questionnaireAvantAuditCourrier.findMany.mockResolvedValue([]);
  idsMock.mockResolvedValue(["e1"]);
});

afterEach(() => {
  idsMock.mockReset();
});

/** Une ligne du journal telle que Prisma la rend (le `recipient` est le snapshot du journal). */
const ligne = (recipient: string) => ({
  id: "l1",
  template: "devis-envoi",
  status: "sent",
  createdAt: new Date("2026-11-10T10:00:00Z"),
  sentAt: new Date("2026-11-10T10:01:00Z"),
  contenu: { subject: "Votre devis" },
  recipient,
});

const selectDuJournal = (): Record<string, unknown> =>
  (prismaMock.emailLog.findMany.mock.calls[0]![0] as { select: Record<string, unknown> }).select;

describe("lireFilDesEchanges — l'adresse du destinataire", () => {
  it("sans drapeau : aucun destinataire dans le fil, et l'adresse n'est même pas demandée", async () => {
    prismaMock.emailLog.findMany.mockResolvedValue([ligne(ADRESSE)]);

    const { fil } = await lireFilDesEchanges("client-sans-drapeau", "adm");

    const mail = fil.find((x) => x.cle === "mail:l1");
    expect(mail).toBeDefined();
    // Le champ est ABSENT, pas posé à `undefined` : rien à afficher, rien à transporter.
    expect(mail?.destinataire).toBeUndefined();
    expect(Object.keys(mail ?? {})).not.toContain("destinataire");
    expect(JSON.stringify(fil)).not.toMatch(/@/);
    // Ce que la lecture demande à la base : l'adresse n'y est pas.
    expect(Object.keys(selectDuJournal())).not.toContain("recipient");
    expect(Object.keys(selectDuJournal())).toContain("contenu");
  });

  it("avec drapeau : l'adresse est demandée et rendue DÉCHIFFRÉE", async () => {
    const chiffre = encryptPii(ADRESSE);
    expect(chiffre).not.toBe(ADRESSE);
    prismaMock.emailLog.findMany.mockResolvedValue([ligne(chiffre)]);

    const { fil } = await lireFilDesEchanges("client-avec-drapeau", "adm", true);

    expect(fil.find((x) => x.cle === "mail:l1")?.destinataire).toBe(ADRESSE);
    expect(Object.keys(selectDuJournal())).toContain("recipient");
    // Aucun chiffré ne doit sortir du fil.
    expect(JSON.stringify(fil)).not.toContain("enc:v1:");
  });

  it("une adresse en clair (ligne historique du journal) reste affichée telle quelle", async () => {
    prismaMock.emailLog.findMany.mockResolvedValue([ligne(ADRESSE)]);

    const { fil } = await lireFilDesEchanges("client-clair", "adm", true);

    expect(fil.find((x) => x.cle === "mail:l1")?.destinataire).toBe(ADRESSE);
  });

  it("une adresse chiffrée ILLISIBLE laisse le champ absent, sans erreur et sans panne", async () => {
    // Forme `enc:v1:` reconnue, contenu qui n'en est pas un : `decryptPii` lève.
    prismaMock.emailLog.findMany.mockResolvedValue([ligne("enc:v1:pas-un-chiffre")]);

    const { fil, sourcesEnPanne } = await lireFilDesEchanges("client-illisible", "adm", true);

    const mail = fil.find((x) => x.cle === "mail:l1");
    // La ligne reste dans le fil : seule l'adresse manque.
    expect(mail).toBeDefined();
    expect(mail?.destinataire).toBeUndefined();
    expect(sourcesEnPanne).toBe(0);
    expect(JSON.stringify(fil)).not.toContain("enc:v1:");
  });

  it("une adresse chiffrée sans clé de déchiffrement reste absente (jamais le placeholder)", async () => {
    const chiffre = encryptPii(ADRESSE);
    prismaMock.emailLog.findMany.mockResolvedValue([ligne(chiffre)]);
    const cle = process.env["PII_ENCRYPTION_KEY"];
    delete process.env["PII_ENCRYPTION_KEY"];
    try {
      const { fil } = await lireFilDesEchanges("client-sans-cle", "adm", true);

      expect(fil.find((x) => x.cle === "mail:l1")?.destinataire).toBeUndefined();
      expect(JSON.stringify(fil)).not.toContain("encrypted");
    } finally {
      process.env["PII_ENCRYPTION_KEY"] = cle;
    }
  });

  it("une valeur qui n'est pas une adresse est écartée (champ absent)", async () => {
    prismaMock.emailLog.findMany.mockResolvedValue([ligne("pas-une-adresse")]);

    const { fil } = await lireFilDesEchanges("client-pas-une-adresse", "adm", true);

    expect(fil.find((x) => x.cle === "mail:l1")?.destinataire).toBeUndefined();
  });

  it("seules les lignes du journal portent une adresse, jamais un rendez-vous ni un courrier", async () => {
    prismaMock.rencontre.findMany.mockResolvedValue([
      {
        id: "r1",
        titre: "Audit",
        debutPrevu: new Date("2026-11-06T07:30:00Z"),
        createdAt: new Date("2026-10-25T09:00:00Z"),
        statut: "planifie",
      },
    ]);
    prismaMock.emailOutbox.findMany.mockResolvedValue([
      {
        id: "o1",
        sujet: "Invitation : Audit",
        statut: "a_valider",
        createdAt: new Date("2026-10-25T09:30:00Z"),
      },
    ]);
    prismaMock.questionnaireAvantAuditCourrier.findMany.mockResolvedValue([
      {
        id: "c1",
        nature: "relance_1",
        statut: "annule",
        prevuLe: new Date("2026-10-27T08:30:00Z"),
        faitLe: null,
        questionnaire: { rencontreId: "r1" },
      },
    ]);
    prismaMock.emailLog.findMany.mockResolvedValue([ligne(ADRESSE)]);

    const { fil } = await lireFilDesEchanges("client-toutes-sources", "adm", true);

    // Le plus récent d'abord : l'e-mail du 10/11 passe avant le rendez-vous du 06/11.
    expect(fil.map((x) => x.cle)).toEqual(["mail:l1", "rdv:r1", "courrier:c1", "outbox:o1"]);
    const avecAdresse = fil.filter((x) => x.destinataire !== undefined).map((x) => x.cle);
    expect(avecAdresse).toEqual(["mail:l1"]);
  });
});
