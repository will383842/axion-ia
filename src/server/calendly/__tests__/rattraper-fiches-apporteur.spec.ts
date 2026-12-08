// `rattraperFichesApporteur` (PLAN-FICHE-MANQUANTE § 3) : sélection, ordre, relectures bornées, essai.

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => v, decryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (v: string | null | undefined) => (v ? `h:${v.trim().toLowerCase()}` : null),
}));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));
const noms = vi.hoisted(() => ({ plafond: false, auNom: [] as string[] }));
vi.mock("../rattachement-apporteur", () => ({
  chargerFichesPourNoms: async () => [],
  chargerFichesPourNomsAvecPlafond: async () => ({ fiches: [], plafondAtteint: noms.plafond }),
  fichesAuNomDans: () => noms.auNom,
}));
const fetchInvitee = vi.fn();
vi.mock("../api", () => ({ fetchCalendlyInvitee: (...a: unknown[]) => fetchInvitee(...a) }));

type Ligne = Record<string, unknown>;
const etat = vi.hoisted(() => ({
  lignes: [] as Record<string, unknown>[],
  critere: null as unknown,
  creees: 0,
  panne: false,
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: async () => 0,
    submission: {
      findMany: async () => [],
      create: async () => ({ id: `fiche-${++etat.creees}` }),
    },
    calendlyEvent: { updateMany: async () => ({ count: 1 }) },
    activityLog: { create: async () => ({}) },
  };
  return {
    prisma: {
      calendlyEvent: {
        findUnique: async (a: { where: { id: string } }) =>
          etat.lignes.find((l) => l["id"] === a.where.id) ?? null,
        findMany: async (a: unknown) => {
          if (etat.panne) throw new Error("base injoignable");
          etat.critere = a;
          return etat.lignes;
        },
      },
      submission: tx.submission,
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});

import { rattraperFichesApporteur } from "../assurer-fiche-apporteur";

function l(id: string, extra: Ligne = {}): Ligne {
  return {
    id,
    status: "completed",
    eventTypeName: "Échange apporteur",
    typeRendezVous: "apporteur",
    linkedSubmissionId: null,
    linkedJobApplicationId: null,
    inviteeName: "Nom Secret",
    inviteeEmail: "secret@exemple.fr",
    inviteeUri: "https://api.calendly.com/x",
    eventUri: "https://api.calendly.com/y",
    rawPayload: { invitee: { email: `${id}@exemple.fr`, name: "Nom Secret" } },
    suivi: null,
    ...extra,
  };
}

beforeEach(() => {
  etat.lignes = [];
  etat.critere = null;
  etat.creees = 0;
  etat.panne = false;
  noms.plafond = false;
  noms.auNom = [];
  fetchInvitee.mockReset();
  fetchInvitee.mockResolvedValue({ ok: false, reason: "network_error" });
});

describe("rattraperFichesApporteur", () => {
  it("ne filtre PAS sur « scheduled » : completed et no_show sont pris, canceled exclu", async () => {
    await rattraperFichesApporteur();
    const where = (etat.critere as { where: Record<string, unknown> }).where;
    expect(where["status"]).toEqual({ not: "canceled" });
    expect(where["linkedSubmissionId"]).toBeNull();
    expect(where["linkedJobApplicationId"]).toBeNull();
  });

  it("crée les fiches des RDV passés (completed / no_show) et les compte", async () => {
    etat.lignes = [l("a", { status: "completed" }), l("b", { status: "no_show" })];
    const b = await rattraperFichesApporteur();
    expect(b.examines).toBe(2);
    expect(b.crees).toBe(2);
    expect(b.lignes).toBeUndefined();
  });

  it("traite les retenus d'abord", async () => {
    etat.lignes = [
      l("recent", { suivi: null }),
      l("retenu", { suivi: { decision: "retenu" } }),
      l("autre", { suivi: { decision: "non_retenu" } }),
    ];
    const b = await rattraperFichesApporteur({ essai: true });
    expect(b.lignes!.map((x) => x.eventId)).toEqual(["retenu", "recent", "autre"]);
    expect(b.lignes![0]!.retenu).toBe(true);
  });

  it("au plus 5 relectures de l'API par passage (sans adresse confirmée)", async () => {
    etat.lignes = Array.from({ length: 8 }, (_, i) => l(`r${i}`, { rawPayload: { invitee: {} } }));
    const b = await rattraperFichesApporteur({ essai: true });
    expect(fetchInvitee).toHaveBeenCalledTimes(5);
    expect(b.ignores["adresse_non_confirmee"]).toBe(8);
  });

  it("l'essai n'écrit rien et ne rend ni nom ni adresse", async () => {
    etat.lignes = [l("a")];
    const b = await rattraperFichesApporteur({ essai: true });
    expect(etat.creees).toBe(0);
    expect(b.crees).toBe(1);
    const sortie = JSON.stringify(b);
    expect(sortie).not.toContain("Secret");
    expect(sortie).not.toContain("@");
    expect(b.lignes![0]).toMatchObject({ eventId: "a", decision: "cree" });
  });

  it("ne lève jamais, même base injoignable", async () => {
    etat.panne = true;
    const b = await rattraperFichesApporteur();
    expect(b.erreurs).toBe(1);
  });

  // Audit PR 3285 : garde héritée de l'ancien rattrapage (« plafond atteint : ambigu »).
  it("liste des fiches au nom tronquée (plafond) : une fiche au nom → à vérifier, rien de créé", async () => {
    etat.lignes = [
      l("a", { rawPayload: { invitee: { email: "a@exemple.fr", name: "Marie Dupont" } } }),
    ];
    noms.plafond = true;
    noms.auNom = ["fn1"];
    const b = await rattraperFichesApporteur();
    expect(b.rattaches).toBe(0);
    expect(b.crees).toBe(0);
    expect(b.ignores["homonymes_a_verifier"]).toBe(1);
  });

  it("témoin : sans plafond, la fiche unique au nom est rattachée", async () => {
    etat.lignes = [
      l("a", { rawPayload: { invitee: { email: "a@exemple.fr", name: "Marie Dupont" } } }),
    ];
    noms.auNom = ["fn1"];
    const b = await rattraperFichesApporteur();
    expect(b.rattaches).toBe(1);
  });
});
