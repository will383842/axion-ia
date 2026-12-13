// Repli « même nom, autre adresse » du rattachement automatique (2026-10-05, cas Marie Mafo :
// adresse relais Indeed sur la fiche, vraie adresse chez Calendly). On ne rattache que s'il y a
// EXACTEMENT UNE fiche apporteur au nom correspondant. Depuis le 2026-12-07 la règle est celle de
// `assurerFicheApporteur` ; deux fiches au nom restent « à vérifier » (la création n'a lieu que si
// un humain force : `forcerSiHomonymes`).

import { describe, it, expect, vi, beforeEach } from "vitest";

const findMany = vi.fn();
const updateMany = vi.fn();
const findUniqueEvt = vi.fn();
const create = vi.fn();
const tx = {
  $executeRaw: async () => 0,
  submission: {
    findMany: (...a: unknown[]) => findMany(...a),
    create: (...a: unknown[]) => create(...a),
  },
  calendlyEvent: { updateMany: (...a: unknown[]) => updateMany(...a) },
  activityLog: { create: async () => ({}) },
};
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findMany: (...a: unknown[]) => findMany(...a) },
    calendlyEvent: { findUnique: (...a: unknown[]) => findUniqueEvt(...a) },
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  },
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (e: string) => `h-${e}` }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v, encryptPii: (v: string) => v }));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));
vi.mock("../api", () => ({ fetchCalendlyInvitee: vi.fn() }));

import { assurerFicheApporteur } from "../assurer-fiche-apporteur";

const APPORTEUR = { unifiedType: "recrutement", subType: "candidature-commerciale" };
const fiche = (id: string, nom: string, email: string) => ({
  id,
  details: APPORTEUR,
  contactName: nom,
  contactEmail: email,
});
const rdv = (o: Record<string, unknown> = {}) => ({
  id: "evt",
  status: "scheduled",
  eventTypeName: "Échange apporteur d'affaires (15 min)",
  typeRendezVous: "apporteur",
  inviteeEmail: "marienoelmafo1@exemple.fr",
  inviteeName: "Marie Mafo",
  inviteePhone: null,
  inviteeUri: null,
  eventUri: null,
  rawPayload: { invitee: { email: "marienoelmafo1@exemple.fr", name: "Marie Mafo" } },
  linkedSubmissionId: null,
  linkedJobApplicationId: null,
  ...o,
});

/** `findMany` sert deux lectures : par empreinte (adresse), puis la table des noms. */
function lectures(parAdresse: unknown[], pourNoms: unknown[]): void {
  findMany.mockImplementation(async (a: { where: Record<string, unknown> }) =>
    "contactEmailHash" in a.where ? parAdresse : pourNoms,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  updateMany.mockResolvedValue({ count: 1 });
  create.mockResolvedValue({ id: "nouvelle" });
  findUniqueEvt.mockResolvedValue(rdv());
  lectures([], []);
});

describe("rattachement par nom (repli)", () => {
  it("rattache quand une seule fiche porte le nom", async () => {
    lectures(
      [],
      [
        fiche("indeed", "Marie Mafo", "marienoelmafogangocxep_uuo@indeedemail.com"),
        fiche("autre", "Marie Dupont", "marie.dupont@exemple.fr"),
      ],
    );
    const r = await assurerFicheApporteur("evt", { source: "rattrapage" });
    expect(r).toEqual({ etat: "rattache", submissionId: "indeed", critere: "nom" });
    expect(updateMany.mock.calls[0]?.[0]).toMatchObject({
      where: { id: "evt", linkedSubmissionId: null, linkedJobApplicationId: null },
      data: { linkedSubmissionId: "indeed" },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("deux fiches au nom : rien n'est rattaché ni créé (à vérifier)", async () => {
    lectures(
      [],
      [
        fiche("a", "Marie Mafo", "mariemafo.a@indeedemail.com"),
        fiche("b", "Marie Mafo", "mariemafo.b@indeedemail.com"),
      ],
    );
    const r = await assurerFicheApporteur("evt", { source: "rattrapage" });
    expect(r).toEqual({ etat: "ignore", motif: "homonymes_a_verifier" });
    expect(updateMany).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("un nom en un mot ne se compare pas : la fiche est créée (garde = adresse)", async () => {
    findUniqueEvt.mockResolvedValue(
      rdv({ rawPayload: { invitee: { email: "marienoelmafo1@exemple.fr", name: "Marie" } } }),
    );
    lectures([], [fiche("a", "Marie Mafo", "mariemafo.a@indeedemail.com")]);
    const r = await assurerFicheApporteur("evt", { source: "rattrapage" });
    expect(r).toEqual({ etat: "cree", submissionId: "nouvelle" });
  });

  it("l'adresse l'emporte : une fiche trouvée par son adresse n'est pas cherchée par nom", async () => {
    lectures(
      [{ id: "exact", details: APPORTEUR }],
      [fiche("a", "Marie Mafo", "m@indeedemail.com")],
    );
    const r = await assurerFicheApporteur("evt", { source: "rattrapage" });
    expect(r).toEqual({ etat: "rattache", submissionId: "exact", critere: "email" });
  });

  it("n'écrase jamais un rattachement existant", async () => {
    findUniqueEvt.mockResolvedValue(rdv({ linkedSubmissionId: "deja" }));
    const r = await assurerFicheApporteur("evt", { source: "rattrapage" });
    expect(r).toEqual({ etat: "deja_rattache", submissionId: "deja" });
    expect(findMany).not.toHaveBeenCalled();
  });
});
