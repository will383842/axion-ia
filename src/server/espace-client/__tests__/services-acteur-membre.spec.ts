// @vitest-environment node
/**
 * Espace client (ADR 0086, lot L10-a) : ce que les services d'accès acceptent de NEUF, sans base. Le
 * comportement de la console, lui, est prouvé contre un vrai Postgres (`tests/integration/emails-manuels`).
 *   1. `remplacer: false` : une personne qui a déjà un accès, à une autre adresse, le garde ;
 *   2. un acteur « membre » s'écrit tel quel au journal ; une chaîne ou `null` garde le sens de la console.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));

import { retirerMembresEspaceClient } from "@/features/dossier-client/couper-acces-espace-client";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { inviterDansTransaction } from "../acces/inviter";
import { renvoyerDansTransaction } from "../acces/modifier";
import { retirerDansTransaction } from "../acces/retirer";
import type { Tx } from "../acces/membre";

const CLIENT = "22222222-2222-4222-8222-222222222222";
const RESPONSABLE = "11111111-1111-4111-8111-111111111111";
const COLLEGUE = "33333333-3333-4333-8333-333333333333";
const NOUVEAU = "44444444-4444-4444-8444-444444444444";
const CONTACT = "55555555-5555-4555-8555-555555555555";
const COMPTE = "66666666-6666-4666-8666-666666666666";
const ANCIENNE = "camille@exemple.invalid";
const NOUVELLE = "camille.nouvelle@exemple.invalid";
const empreinte = (email: string) => hashEmailForLookup(email) as string;
const MEMBRE = { type: "membre", id: RESPONSABLE } as const;

const fiche = {
  type: "entreprise",
  raisonSociale: "Société Exemple",
  profil: null,
  fusionsAbsorbee: [],
};
const membre = (id: string, role: string, email: string) => ({
  id,
  clientId: CLIENT,
  contactId: id === RESPONSABLE ? RESPONSABLE : CONTACT,
  emailHash: empreinte(email),
  role,
  retireLe: null,
  contact: {
    clientId: CLIENT,
    statut: "actif",
    partiLe: null,
    nom: "Exemple",
    prenom: null,
    nomFamille: null,
    adresses: [{ emailHash: empreinte(email), email }],
  },
  client: fiche,
});

/** Chaque écriture, dans l'ordre : `[table.méthode, data]`. */
let ecrits: Array<[string, Record<string, unknown>]>;
let membres: ReturnType<typeof membre>[];

function fausseTransaction(): Tx {
  const ecrire =
    (nom: string, rendre: (data: Record<string, unknown>) => unknown) =>
    async ({ data }: { data: Record<string, unknown> }) => {
      ecrits.push([nom, data]);
      return rendre(data);
    };
  const un = { count: 1 };
  return {
    // Les verrous n'en lisent rien ; `journalPresent` lit `present`.
    $queryRaw: async () => [{ present: true }],
    setting: { findUnique: async () => ({ value: { etat: "ouvert" } }) },
    client: { findUnique: async () => fiche },
    clientContact: {
      findFirst: async () => ({
        id: CONTACT,
        adresses: [ANCIENNE, NOUVELLE].map((email) => ({
          email,
          emailHash: empreinte(email),
          effaceLe: null,
        })),
      }),
    },
    clientContactAdresse: { findMany: async () => [{ emailHash: empreinte(ANCIENNE) }] },
    emailOpposition: { findFirst: async () => null },
    espaceClientMembre: {
      findMany: async ({ where }: { where: { id?: string; role?: string } }) =>
        membres.filter(
          (m) => (!where.id || m.id === where.id) && (!where.role || m.role === where.role),
        ),
      findFirst: async ({ where }: { where: { id: string } }) =>
        membres.find((m) => m.id === where.id) ?? null,
      findUnique: async ({ where }: { where: { id: string } }) =>
        membres.find((m) => m.id === where.id) ?? null,
      findUniqueOrThrow: async () => ({ contactId: CONTACT }),
      create: ecrire("membre.create", (data) => ({ ...data, id: NOUVEAU })),
      updateMany: ecrire("membre.updateMany", () => un),
    },
    espaceClientLien: {
      findMany: async () => [],
      create: ecrire("lien.create", () => ({ id: NOUVEAU })),
      updateMany: ecrire("lien.updateMany", () => un),
    },
    espaceClientSession: { updateMany: ecrire("session.updateMany", () => un) },
    espaceClientJournal: { create: ecrire("journal.create", () => ({ id: NOUVEAU })) },
  } as unknown as Tx;
}

const journal = () =>
  ecrits
    .filter(([nom]) => nom === "journal.create")
    .map(([, l]) => [l["action"], l["membreId"], l["acteurType"], l["acteurId"]]);

beforeEach(() => {
  ecrits = [];
  membres = [
    membre(RESPONSABLE, "responsable", "responsable@exemple.invalid"),
    membre(COLLEGUE, "lecteur", ANCIENNE),
  ];
});

const inviter = (remplacer: boolean, adresse = NOUVELLE) =>
  inviterDansTransaction(fausseTransaction(), {
    clientId: CLIENT,
    contactId: CONTACT,
    empreinte: empreinte(adresse),
    role: "lecteur",
    acteur: MEMBRE,
    remplacer,
  });

describe("inviter dans la transaction de l'appelant", () => {
  it("sans remplacer : un accès vivant à une autre adresse est gardé, rien n'est écrit", async () => {
    expect(await inviter(false)).toEqual({ ok: false, refus: "deja_membre" });
    expect(ecrits).toEqual([]);
  });

  it("contre-témoin, en remplaçant : l'ancien accès est retiré, puis le nouveau créé", async () => {
    expect(await inviter(true)).toMatchObject({ ok: true, ancienRole: "lecteur" });
    const noms = ecrits.map(([nom]) => nom);
    expect(noms.indexOf("membre.updateMany")).toBeGreaterThanOrEqual(0);
    expect(noms.indexOf("membre.updateMany")).toBeLessThan(noms.indexOf("membre.create"));
    expect(journal()).toEqual([
      ["membre_retire", COLLEGUE, "membre", RESPONSABLE],
      ["membre_invite", NOUVEAU, "membre", RESPONSABLE],
      ["lien_envoye", NOUVEAU, "membre", RESPONSABLE],
    ]);
  });

  it("la même adresse : déjà membre dans les deux cas, rien n'est écrit", async () => {
    for (const remplacer of [true, false]) {
      expect(await inviter(remplacer, ANCIENNE)).toEqual({ ok: false, refus: "deja_membre" });
    }
    expect(ecrits).toEqual([]);
  });

  it("sans accès en cours : créé au nom du membre qui invite", async () => {
    membres.pop();
    expect(await inviter(false)).toMatchObject({ ok: true, ancienRole: null, adresse: NOUVELLE });
    const cree = ecrits.find(([nom]) => nom === "membre.create")?.[1];
    // Rien d'autre que les colonnes : ni `acteur`, ni `remplacer`.
    expect(cree).toEqual({
      clientId: CLIENT,
      contactId: CONTACT,
      emailHash: empreinte(NOUVELLE),
      role: "lecteur",
      invitePar: RESPONSABLE,
    });
    expect(journal()).toEqual([
      ["membre_invite", NOUVEAU, "membre", RESPONSABLE],
      ["lien_envoye", NOUVEAU, "membre", RESPONSABLE],
    ]);
  });
});

describe("retirer et renvoyer au nom d'un membre", () => {
  const vise = { clientId: CLIENT, membreId: COLLEGUE, acteur: MEMBRE };

  it("retirer", async () => {
    expect(await retirerDansTransaction(fausseTransaction(), vise)).toBe("retire");
    expect(journal()).toEqual([["membre_retire", COLLEGUE, "membre", RESPONSABLE]]);
  });

  it("le dernier Responsable ne se retire pas lui-même", async () => {
    const soi = { ...vise, membreId: RESPONSABLE };
    expect(await retirerDansTransaction(fausseTransaction(), soi)).toBe("dernier_responsable");
    expect(ecrits).toEqual([]);
  });

  it("renvoyer", async () => {
    const r = await renvoyerDansTransaction(fausseTransaction(), vise);
    expect(r).toMatchObject({ ok: true, adresse: ANCIENNE });
    expect(journal()).toEqual([["lien_envoye", COLLEGUE, "membre", RESPONSABLE]]);
  });
});

describe("l'acteur d'un retrait", () => {
  it.each([
    ["une chaîne : le compte de la console", COMPTE, "console", COMPTE],
    ["null : le système", null, "systeme", null],
    ["absent : le système", undefined, "systeme", null],
    ["un membre : lui-même", MEMBRE, "membre", RESPONSABLE],
  ])("%s", async (_cas, acteur, type, id) => {
    const qui = { clientId: CLIENT, id: COLLEGUE };
    await retirerMembresEspaceClient(fausseTransaction(), qui, "retrait", acteur);
    expect(journal()).toEqual([["membre_retire", COLLEGUE, type, id]]);
  });
});
