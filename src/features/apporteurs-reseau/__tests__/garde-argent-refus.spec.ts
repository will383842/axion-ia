// Lot L4 (plan § 7) : refus de déclarer et d'affecter pendant un blocage actif. Données inventées.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  blocages: [] as Array<{ finAt: Date }>,
  interrupteur: vi.fn(),
  collaborateur: vi.fn(),
  creerPresentation: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: (...a: unknown[]) => h.collaborateur(...a),
    },
    apporteurResiliation: { findUnique: vi.fn(async () => null) },
    presentationEntreprise: { findMany: vi.fn(async () => []) },
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => v, decryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", async (orig) => {
  const vrai = await orig<typeof import("@/server/equipe/interrupteurs")>();
  return { ...vrai, interrupteurEquipeActif: (...a: unknown[]) => h.interrupteur(...a) };
});
vi.mock("@/server/equipe/demandes/garde-repository", async (orig) => {
  const vrai = await orig<typeof import("@/server/equipe/demandes/garde-repository")>();
  return { ...vrai, lireBlocagesActifs: vi.fn(async () => h.blocages) };
});
vi.mock("../declaration-regles", async (orig) => {
  const vrai = await orig<typeof import("../declaration-regles")>();
  return {
    ...vrai,
    validerDeclaration: () => ({
      ok: true,
      valeur: {
        siret: "73282932000074",
        denomination: "Acme",
        personnePrenom: "Claire",
        personneNomFamille: "Durand",
        personneFonction: null,
        personneEmail: "c@exemple.fr",
        personneTelephone: null,
        adresseRue: "1 rue A",
        adresseCodePostal: "75001",
        adresseVille: "Paris",
        adresseOrigine: null,
        dateContact: "2026-12-01",
      },
    }),
  };
});
vi.mock("../presentations", async (orig) => {
  const vrai = await orig<typeof import("../presentations")>();
  return { ...vrai, creerPresentation: (...a: unknown[]) => h.creerPresentation(...a) };
});
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return { ...vrai, lireEtablissements: async () => new Map() };
});
vi.mock("../reservation-presentation", () => ({ lireReservations: async () => new Map() }));

import { affecterDeForce } from "../affectation-forcee";
import { declarerEntreprise } from "../declaration-entreprise";

const APPORTEUR = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const MAINT = new Date("2026-12-07T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.blocages = [];
  h.interrupteur.mockResolvedValue(true);
  h.collaborateur.mockResolvedValue({ statut: "signe", prenom: "A", nom: "B" });
});

describe("blocage actif : refus avec la date", () => {
  it("déclaration : « Déclarable à partir du JJ/MM », rien n'est créé", async () => {
    // Fin le 10/02/2027 à 11 h (Paris) : déclarable à partir du 11/02.
    h.blocages = [{ finAt: new Date("2027-02-10T10:00:00Z") }];
    const r = await declarerEntreprise(APPORTEUR, {}, MAINT);
    expect(r).toEqual({ ok: false, message: "Déclarable à partir du 11/02" });
    expect(h.creerPresentation).not.toHaveBeenCalled();
  });

  it("déclaration : plusieurs blocages, la date la plus tardive", async () => {
    h.blocages = [
      { finAt: new Date("2027-02-10T10:00:00Z") },
      { finAt: new Date("2027-04-10T10:00:00Z") },
    ];
    const r = await declarerEntreprise(APPORTEUR, {}, MAINT);
    expect(r).toEqual({ ok: false, message: "Déclarable à partir du 11/04" });
  });

  it("affectation forcée : même refus, aucune écriture", async () => {
    h.blocages = [{ finAt: new Date("2027-02-10T10:00:00Z") }];
    const r = await affecterDeForce({
      apporteurId: APPORTEUR,
      siret: "73282932000074",
      motif: "Entreprise connue avant la page, décision de Williams.",
      parId: "admin-1",
      maintenant: MAINT,
      personneNom: "Claire Durand",
      personneEmail: "claire@exemple.fr",
    });
    expect(r).toEqual({ ok: false, message: "Déclarable à partir du 11/02" });
  });

  it("sans blocage : la déclaration va jusqu'à la création, comme avant", async () => {
    h.creerPresentation.mockResolvedValue({ ok: false, refus: "doublon", message: "x" });
    const r = await declarerEntreprise(APPORTEUR, {}, MAINT);
    expect(h.creerPresentation).toHaveBeenCalledTimes(1);
    expect(r.ok).toBe(false);
  });
});
