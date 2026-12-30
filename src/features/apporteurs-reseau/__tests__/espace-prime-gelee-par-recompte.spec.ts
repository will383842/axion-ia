// Prime gelée par un recompte : l'espace ne dit jamais que le client conteste. Un vrai litige garde
// son texte. Prisma simulé, données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { texteEtat } from "@/app/apporteur/dossier/[id]/[jeton]/mes-commissions/textes";

import { PREFIXE_MOTIF_PRIME_A_REPRENDRE } from "../challenge-regles";

const MOI = "aaaaaaaa-0000-4000-8000-000000000001";
const NOW = new Date("2026-11-15T12:00:00Z");

const h = vi.hoisted(() => ({ commissions: [] as Array<Record<string, unknown>> }));

vi.mock("server-only", () => ({}));
vi.mock("../paiement-integral", () => ({
  paiementIntegralLe: async () => null,
  paiementsIntegrauxParFacture: async () => new Map(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findMany: async () => [] },
    apporteurAvenant: { findMany: async () => [] },
    challengePrime: { findFirst: async () => null, findUnique: async () => null },
    challengePrimeVersement: { findFirst: async () => null, findUnique: async () => null },
    presentationEntreprise: { findMany: async () => [] },
    commissionApporteur: {
      findMany: async ({
        where,
      }: {
        where: {
          id?: { in: string[] };
          OR?: Array<{ litigeMotif: { startsWith: string } }>;
          litigeMotif?: { startsWith: string };
        };
      }) =>
        h.commissions.filter(
          (c) =>
            (!where.id || where.id.in.includes(c["id"] as string)) &&
            (!where.litigeMotif ||
              String(c["litigeMotif"] ?? "").startsWith(where.litigeMotif.startsWith)) &&
            (!where.OR ||
              where.OR.some((o) =>
                String(c["litigeMotif"] ?? "").startsWith(o.litigeMotif.startsWith),
              )),
        ),
    },
  },
}));

import { lireEspaceCommissions } from "../espace-commissions";

const prime = (id: string, litigeMotif: string) => ({
  id,
  factureId: id,
  presentationId: null,
  presentation: null,
  parrainage: false,
  activite: "prime_challenge",
  palier: "challenge:x",
  montantCents: 10_000,
  statut: "due",
  releveMois: null,
  autofactureNumero: `AXI-APP-2026-${id}`,
  autofactureEmiseAt: new Date("2026-11-01T10:00:00Z"),
  avoirNumero: null,
  autofactureAttenteMotif: null,
  litigeDepuis: new Date("2026-11-10T10:00:00Z"),
  litigeMotif,
  verseeAt: null,
  majAt: new Date("2026-11-10T10:00:00Z"),
});

const phrase = async () => {
  const vue = await lireEspaceCommissions({ id: MOI, regimeTva: "franchise_293b" }, NOW);
  const l = vue.horsEntreprise[0]!;
  return {
    montant: l.montantCents,
    texte: texteEtat(l.etat, {
      facture: null,
      factureLe: null,
      echeanceLe: null,
      verseeLe: null,
      avoir: null,
      montant: null,
    }),
    vue,
  };
};

beforeEach(() => {
  delete process.env.DATABASE_URL;
});

describe("prime gelée", () => {
  it("par un recompte : motif neutre, montant toujours montré, aucun motif interne dans la vue", async () => {
    h.commissions = [prime("0001", `${PREFIXE_MOTIF_PRIME_A_REPRENDRE} recompte`)];
    const r = await phrase();
    expect(r.texte).toBe("Suspendue : nous vérifions le nombre de Journées IA comptées.");
    expect(r.montant).toBe(10_000);
    expect(JSON.stringify(r.vue)).not.toContain(PREFIXE_MOTIF_PRIME_A_REPRENDRE);
  });

  it("niveau à vérifier : jamais « le client conteste »", async () => {
    h.commissions = [prime("0001", "[niveau à vérifier] déjà sur autofacture")];
    expect((await phrase()).texte).toBe(
      "Suspendue : nous vérifions le nombre de Journées IA comptées.",
    );
  });
  it("par un vrai litige : le texte ne change pas", async () => {
    h.commissions = [prime("0001", "Contestation reçue par courrier")];
    expect((await phrase()).texte).toBe(
      "Suspendue : le client conteste la prestation. Nous vous avons écrit à ce sujet.",
    );
  });
});
