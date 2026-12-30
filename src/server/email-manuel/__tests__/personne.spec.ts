// @vitest-environment node
//
// Adresses connues d'une personne : bornes, doute et lectures groupées. Les liens eux-mêmes sont
// joués sur un vrai Postgres (`tests/integration/emails-manuels`).
import { readFileSync } from "node:fs";

import { beforeEach, describe, expect, it, vi } from "vitest";

const b = vi.hoisted(() => ({
  lignes: vi.fn(),
  adresses: vi.fn(),
  apporteurs: vi.fn(),
  formateurs: vi.fn(),
  stagiaires: vi.fn(),
  rdvs: vi.fn(),
  contacts: vi.fn(),
  changements: vi.fn(),
  demandes: vi.fn(),
  candidatures: vi.fn(),
  annuaire: vi.fn(),
  equipe: vi.fn(),
  releves: vi.fn(),
  feuilles: vi.fn(),
  effaces: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailManuel: { findMany: b.lignes },
    clientContactAdresse: { findMany: b.adresses },
    apporteurReseau: { findMany: b.apporteurs },
    trainer: { findMany: b.formateurs },
    trainee: { findMany: b.stagiaires },
    calendlyEvent: { findMany: b.rdvs },
    apporteurChangementEmail: { findMany: b.changements },
    submission: { findMany: b.demandes },
    jobApplication: { findMany: b.candidatures },
    documentRecipient: { findMany: b.annuaire },
    teamMember: { findMany: b.equipe },
    rencontreParticipant: { findMany: b.releves },
    emargementSignature: { findMany: b.feuilles },
    clientContact: { findMany: b.effaces },
  },
}));
vi.mock("../destinataires", () => ({ elargirAuxContacts: b.contacts }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string) => v,
  PII_DECRYPT_PLACEHOLDER: "illisible",
}));

import { empreintesDeLaPersonne, empreintesDesPersonnes, suivrePersonne } from "../personne";

const ligne = (v: Record<string, unknown> = {}) => ({
  entiteType: "Client",
  entiteId: "f1",
  contactId: null,
  destinataireHash: "h1",
  destinataireChiffre: "a@exemple.example",
  ...v,
});
const personne = (v: Record<string, unknown> = {}) => ({
  empreintes: ["h1"],
  contactId: null,
  fiche: { entiteType: "Client", entiteId: "f1" },
  ...v,
});

beforeEach(() => {
  vi.resetAllMocks();
  for (const l of [
    b.lignes,
    b.adresses,
    b.apporteurs,
    b.formateurs,
    b.stagiaires,
    b.rdvs,
    b.changements,
    b.demandes,
    b.candidatures,
    b.annuaire,
    b.equipe,
    b.feuilles,
    b.effaces,
    b.releves,
  ]) {
    l.mockResolvedValue([]);
  }
  b.contacts.mockImplementation(async (g: string[][]) => g);
});

describe("adresses connues d'une personne", () => {
  it("une fiche client ne relie pas ses autres contacts ; le même contact, si", async () => {
    b.lignes.mockResolvedValue([
      ligne({ contactId: "c1" }),
      ligne({ contactId: "c1", destinataireHash: "ancienne" }),
      ligne({ contactId: "c2", destinataireHash: "autre" }),
    ]);
    expect(await empreintesDeLaPersonne(personne({ contactId: "c1" }))).toEqual(["h1", "ancienne"]);
    // Ses e-mails ne sont même pas cherchés par la fiche.
    expect(b.lignes.mock.calls[0]![0].where.OR).toEqual([
      { destinataireHash: { in: ["h1"] } },
      { contactId: { in: ["c1"] } },
    ]);
  });

  it("contacts, e-mails ou fiches trop nombreux : null, jamais une liste tronquée", async () => {
    b.contacts.mockResolvedValueOnce(null);
    expect(await empreintesDeLaPersonne(personne())).toBeNull();
    b.lignes.mockResolvedValueOnce(Array.from({ length: 2000 }, () => ligne()));
    expect(await empreintesDeLaPersonne(personne())).toBeNull();
    const pleine = (n: number) =>
      Array.from({ length: n }, (_v, i) => ({
        id: `x${i}`,
        emailHash: "h1",
        email: "a@exemple.example",
        interviews: [],
        invites: [],
      }));
    for (const lecture of [
      b.apporteurs,
      b.formateurs,
      b.stagiaires,
      b.rdvs,
      b.annuaire,
      b.equipe,
    ]) {
      lecture.mockResolvedValueOnce(pleine(500));
      expect(await empreintesDeLaPersonne(personne())).toBeNull();
    }
    // Lues deux fois : les lignes sans empreinte d'abord, puis celles de la personne.
    for (const lecture of [b.changements, b.demandes, b.candidatures]) {
      lecture.mockResolvedValueOnce(pleine(2000));
      expect(await empreintesDeLaPersonne(personne())).toBeNull();
      lecture.mockResolvedValueOnce([]).mockResolvedValueOnce(pleine(500));
      expect(await empreintesDeLaPersonne(personne())).toBeNull();
    }
    b.releves.mockResolvedValueOnce(pleine(2000));
    expect(await empreintesDeLaPersonne(personne())).toBeNull();
    b.adresses.mockResolvedValueOnce(
      Array.from({ length: 2000 }, () => ({
        contactId: "c1",
        emailHash: "h1",
        email: "a@exemple.example",
      })),
    );
    expect(await empreintesDeLaPersonne(personne())).toBeNull();
    expect(await empreintesDeLaPersonne(personne())).toEqual(["h1"]);
  });

  it("adresse illisible : lève", async () => {
    b.lignes.mockResolvedValue([ligne({ destinataireChiffre: "illisible" })]);
    await expect(empreintesDeLaPersonne(personne())).rejects.toThrow("adresse illisible");
  });

  it("une adresse déjà effacée ne sert jamais à chercher ni à relier", async () => {
    b.lignes.mockResolvedValue([ligne({ destinataireChiffre: "erased:h1@erased.local" })]);
    b.formateurs.mockResolvedValue([{ id: "t1", email: "x@anonymise.invalid" }]);
    const p = personne({ fiche: { entiteType: "Trainer", entiteId: "t1" } });
    expect(await empreintesDeLaPersonne(p)).toEqual(["h1"]);
    expect(b.stagiaires.mock.calls[0]![0].where.OR[1]).toEqual({ email: { in: [] } });
  });

  it("plusieurs personnes : une lecture groupée, sans mélanger leurs adresses", async () => {
    b.lignes.mockResolvedValue([
      ligne({ entiteType: "Trainee", entiteId: "s1" }),
      ligne({ entiteType: "Trainee", entiteId: "s1", destinataireHash: "h1bis" }),
      ligne({ entiteType: "Trainee", entiteId: "s2", destinataireHash: "h2" }),
    ]);
    const cinquante = Array.from({ length: 50 }, (_v, i) =>
      personne({ empreintes: [i === 0 ? "h1" : "h2"] }),
    );
    const r = (await empreintesDesPersonnes(cinquante))!;
    expect(r[0]).toEqual(["h1", "h1bis"]);
    expect(r[1]).toEqual(["h2"]);
    expect(b.lignes.mock.calls.length).toBeLessThanOrEqual(3);
  });
});

it("ni ce module ni `information.ts` n'entraînent les réglages du site dans le worker", () => {
  const imports = (f: string) =>
    [...readFileSync(`src/server/email-manuel/${f}.ts`, "utf8").matchAll(/from "([^"]+)"/g)].map(
      (m) => m[1]!,
    );
  const vus = new Set<string>();
  const suivre = (f: string) => {
    if (vus.has(f)) return;
    vus.add(f);
    for (const i of imports(f)) {
      expect(i).not.toBe("@/env");
      if (i.startsWith("./")) suivre(i.slice(2));
    }
  };
  ["personne", "information", "destinataires", "projet"].forEach(suivre);
  expect(vus).toContain("type-fiche");
});

describe("blocage de tous les envois : la cause va au journal, sans donnée", () => {
  const journal = vi.spyOn(console, "error");
  beforeEach(() => {
    journal.mockReset();
    journal.mockImplementation(() => {});
  });
  const PLEIN = "[email-manuel] envois bloqués : trop de lignes sans empreinte";
  const ILLISIBLE = "[email-manuel] envois bloqués : une ligne sans empreinte est illisible";

  it.each([
    ["demandes", b.demandes],
    ["candidatures", b.candidatures],
    ["changements d'adresse", b.changements],
  ])("borne atteinte sur les %s", async (_nom, lecture) => {
    lecture.mockResolvedValueOnce(Array.from({ length: 2000 }, (_v, i) => ({ id: `x${i}` })));
    expect(await empreintesDeLaPersonne(personne())).toBeNull();
    expect(journal.mock.calls).toEqual([[PLEIN]]);
  });

  it("ligne sans empreinte illisible : lève, avec la cause seule", async () => {
    b.demandes.mockResolvedValueOnce([{ id: "d1", contactEmail: "illisible" }]);
    await expect(empreintesDeLaPersonne(personne())).rejects.toThrow("adresse illisible");
    expect(journal.mock.calls).toEqual([[ILLISIBLE]]);
  });

  it("témoin : rien au journal quand rien ne bloque", async () => {
    b.demandes.mockResolvedValueOnce([{ id: "d1", contactEmail: "z@exemple.example" }]);
    expect(await empreintesDeLaPersonne(personne())).toEqual(["h1"]);
    expect(journal).not.toHaveBeenCalled();
  });
});

describe("fiche vidée par un effacement", () => {
  const vise = (entiteType: string) => ({
    empreintes: ["h1"],
    contactId: null,
    fiche: { entiteType, entiteId: "x1" },
  });
  const rdv = { id: "x1", linkedSubmissionId: null, linkedJobApplicationId: null };
  const videes = [
    "erased:0123@erased.local",
    "[erased-rgpd-art17]",
    "supprime-x1@anonymise.invalid",
  ];

  it.each([
    ["Submission", b.demandes, (v: string) => ({ id: "x1", contactEmail: v })],
    ["CalendlyEvent", b.rdvs, (v: string) => ({ ...rdv, inviteeEmail: v })],
    ["Trainee", b.stagiaires, (v: string) => ({ id: "x1", email: v })],
    ["Trainer", b.formateurs, (v: string) => ({ id: "x1", email: v })],
    ["Trainer", b.annuaire, (v: string) => ({ trainerId: "x1", email: v })],
    ["ApporteurReseau", b.apporteurs, (v: string) => ({ id: "x1", email: v, effaceLe: null })],
  ])("%s : chaque forme d'adresse vidée est signalée", async (type, lecture, ligneDe) => {
    for (const forme of videes) {
      // Deux pas au plus ; la première lecture des demandes est celle des lignes sans empreinte.
      lecture.mockReset().mockResolvedValue([ligneDe(forme)]);
      if (lecture === b.demandes) lecture.mockResolvedValueOnce([]);
      expect((await suivrePersonne(vise(type)))?.ficheVidee).toBe(true);
    }
    lecture.mockReset().mockResolvedValue([ligneDe("camille@exemple.example")]);
    if (lecture === b.demandes) lecture.mockResolvedValueOnce([]);
    expect((await suivrePersonne(vise(type)))?.ficheVidee).toBe(false);
  });

  it("apporteur : un ménage ne compte pas, un changement vidé sans ménage compte", async () => {
    const apporteur = { id: "x1", email: "[erased-rgpd-art17]", effaceLe: new Date() };
    b.apporteurs.mockResolvedValue([apporteur]);
    b.changements.mockImplementation(async (q: { where: { OR?: unknown } }) =>
      q.where.OR ? [{ id: "c1", apporteurId: "x1", effaceAt: new Date() }] : [],
    );
    expect((await suivrePersonne(vise("ApporteurReseau")))?.ficheVidee).toBe(false);
    b.apporteurs.mockResolvedValue([{ ...apporteur, email: "a@exemple.example", effaceLe: null }]);
    expect((await suivrePersonne(vise("ApporteurReseau")))?.ficheVidee).toBe(true);
  });

  it("participation vidée d'un contact suivi : signalée", async () => {
    b.releves.mockImplementation(async (q: { where: { nomAffiche?: string } }) =>
      q.where.nomAffiche === "Personne effacée" ? [{ contactId: "c1" }] : [],
    );
    expect((await suivrePersonne(personne({ contactId: "c1" })))?.ficheVidee).toBe(true);
    b.releves.mockResolvedValue([]);
    expect((await suivrePersonne(personne({ contactId: "c1" })))?.ficheVidee).toBe(false);
  });
});

describe("demandes sans adresse e-mail (rappels téléphoniques)", () => {
  it("la recherche d'empreintes manquantes les écarte", async () => {
    b.demandes.mockClear();
    await empreintesDeLaPersonne(personne());
    const filtres = b.demandes.mock.calls.map((c: unknown[]) => JSON.stringify(c[0]));
    expect(filtres.some((f: string) => f.includes('"contactEmail":{"not":""}'))).toBe(true);
  });
});
