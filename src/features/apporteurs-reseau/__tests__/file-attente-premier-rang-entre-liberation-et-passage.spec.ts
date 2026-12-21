// Entre la libération de l'entreprise et le passage quotidien, le premier rang n'est pas encore
// `informee` : un « Bien reçu » d'un tiers doit quand même lui laisser la place (art. 3.5).
import { beforeEach, describe, expect, it, vi } from "vitest";

import { correspond, D } from "./file-attente-faux";

const m = vi.hoisted(() => ({
  apporteur: "TIERS",
  file: [] as Array<Record<string, unknown>>,
  envoyes: [] as Array<Record<string, unknown>>,
}));

vi.mock("../opposition-adresse", () => ({ adresseEnOpposition: async () => false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  encryptPii: (v: unknown) => v,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (v: string) => v }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireEtablissementParSiret: vi.fn(),
}));
vi.mock("../apercu-envoi", () => ({ apercu: vi.fn() }));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(
        ids.map((id) => [id, { siret: "12345678200017", entreprise: false, exclus: [] }] as const),
      ),
  };
});
vi.mock("../envois", () => ({
  avecTexteLibre: (p: Record<string, unknown>) => p,
  envoyer: vi.fn(async (e: Record<string, unknown>) => {
    m.envoyes.push(e);
    return "envoye";
  }),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    $executeRaw: vi.fn(async () => 0),
    $transaction: async (f: (t: unknown) => unknown) => f(prisma),
    presentationReservation: { findMany: vi.fn(async () => []) },
    // Offre de priorité (offre-acceptee.ts) : aucune demande acceptée ne porte cette présentation.
    teamMemberDemande: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
    declarationEnAttente: {
      findMany: vi.fn(async (a: { where: Record<string, unknown> }) =>
        m.file.filter((l) => correspond(l, a.where)),
      ),
    },
    presentationEntreprise: {
      findUnique: vi.fn(async (a: { include?: unknown }) => {
        const base = {
          id: "P2",
          siren: "123456782",
          apporteurId: m.apporteur,
          statut: "reservee",
          contactEnvoyeAt: null,
          denomination: "Acme",
          recueAt: new Date("2026-12-02T00:00:00Z"),
          personneNom: "Durand",
          personneEmail: "d@acme.fr",
        };
        return a.include
          ? {
              ...base,
              apporteur: { id: m.apporteur, prenom: "Ana", nom: "Bel", email: "ana@x.fr" },
            }
          : base;
      }),
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(async () => ({})),
    },
  };
  return { prisma };
});

import { MESSAGE_FENETRE_PREMIER_RANG, appliquerReponse } from "../presentations";

const o = { civilite: "" as const, nomFamille: "" };
const PENDANT = D("2026-12-10T09:00:00Z");

const enAttente = (o2: Record<string, unknown> = {}) => ({
  id: "F1",
  presentationId: "P1",
  apporteurId: "PREMIER",
  siren: "123456782",
  siret: "12345678200017",
  cleFile: "12345678200017",
  statut: "en_attente",
  recueAt: D("2026-11-01T10:00:00Z"),
  informeeAt: null,
  fenetreFinAt: null,
  clotureeAt: null,
  ...o2,
});

beforeEach(() => {
  m.envoyes = [];
  m.apporteur = "TIERS";
  m.file = [enAttente()];
});

describe("premier rang entre la libération et le passage quotidien", () => {
  it("« Bien reçu » d'un tiers est refusé : le premier rang en attente serait informé maintenant", async () => {
    const r = await appliquerReponse("P2", "bien_recu", o, PENDANT);
    expect(r).toEqual({ ok: false, message: MESSAGE_FENETRE_PREMIER_RANG });
    expect(m.envoyes).toHaveLength(0);
  });

  it("le premier rang lui-même n'est pas bloqué par sa propre ligne", async () => {
    m.apporteur = "PREMIER";
    const r = await appliquerReponse("P2", "bien_recu", o, PENDANT);
    expect(r.ok).toBe(true);
  });

  it("un autre établissement ne bloque pas", async () => {
    m.file = [enAttente({ siret: "12345678200025", cleFile: "12345678200025" })];
    const r = await appliquerReponse("P2", "bien_recu", o, PENDANT);
    expect(r.ok).toBe(true);
  });

  it("un rang écarté sans nouvelle occupation depuis ne serait pas informé : pas de blocage", async () => {
    m.file = [
      enAttente({
        id: "F0",
        statut: "effacee",
        recueAt: D("2026-10-01T10:00:00Z"),
        clotureeAt: D("2026-12-09T09:00:00Z"),
      }),
      enAttente(),
    ];
    const r = await appliquerReponse("P2", "bien_recu", o, PENDANT);
    expect(r.ok).toBe(true);
  });
});
