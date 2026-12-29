/**
 * Lot 6-D3 — « Virements à faire » : la page entière, pour chacun des six rôles.
 * La vraie lecture et les vrais totaux tournent ; seules les sources sont fictives.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ role: "admin" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: session.role } }) }));
vi.mock("@/features/apporteurs-reseau/facturation", () => ({
  lireVirementsAFaire: async () => [
    {
      numero: "PIECE-APPORTEUR",
      apporteurId: "a1",
      apporteur: "Personne Fictive",
      totalCents: 77_700,
      emissionAt: new Date("2026-01-05T12:00:00Z"),
    },
  ],
}));
vi.mock("@/features/apporteurs-reseau/virement-compte", () => ({
  enrichirVirements: async () => new Map(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainerStatement: {
      findMany: async () => [
        {
          id: "r1",
          statut: "valide",
          trainerId: "t1",
          numeroFacture: "PIECE-FORMATEUR",
          totalTtcCents: 11_100,
          montantFactureTtcCents: null,
          echeanceAt: null,
          payeAt: null,
          autofactureAt: null,
          dateFacture: null,
          createdAt: new Date("2026-01-06T12:00:00Z"),
          origine: "mensuel",
          trainer: { prenom: "Autre", nom: "Exemple" },
        },
      ],
    },
  },
}));
vi.mock("@/server/qualiopi/formateurs-independants/etats-entree", () => ({
  lireEtatsEntree: async () => ({ virements_a_faire: true }),
}));
vi.mock("@/server/qualiopi/formateurs-independants/interrupteur-allume", () => ({
  interrupteurAllume: async () => false,
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/virements-a-faire-lecture", () => ({
  etatsVirementsMission: async () => new Map(),
  etatsVirementsMensuels: async () => new Map(),
}));
vi.mock("@/server/actions/qualiopi/virements-a-faire", () => ({
  prevenirVirementEnAttenteFormAction: async () => {},
  virementsFaitsFormAction: async () => {},
}));
vi.mock("@/components/admin/qualiopi/remuneration/CopiesVirement", () => ({
  CopiesVirement: () => null,
}));

import { montantEnTexte } from "@/server/qualiopi/formateurs-independants/paiement/virement-fait-envoi";
import { ROLES_ADMIN } from "@/server/auth/habilitations";

import VirementsAFairePage from "../page";

const rendu = async (role: string): Promise<string> => {
  session.role = role;
  return renderToStaticMarkup(
    await VirementsAFairePage({
      params: Promise.resolve({ locale: "fr" as const, adminPrefix: "secret" }),
      searchParams: Promise.resolve({}),
    }),
  );
};

const LIMITES = ["editor", "reader"];

describe.each(ROLES_ADMIN)("virements à faire, rôle %s", (role) => {
  it("seules les lignes que le rôle peut ouvrir, totaux compris", async () => {
    const h = await rendu(role);
    expect(h).toContain("Autre Exemple");
    if (LIMITES.includes(role)) {
      expect(h).not.toContain("Personne Fictive");
      expect(h).not.toContain("PIECE-APPORTEUR");
      expect(h).not.toContain("/apporteurs");
      expect(h).not.toContain("commissions");
      expect(h).not.toContain(montantEnTexte(77_700));
      expect(h).not.toContain(montantEnTexte(88_800));
      expect(h).toContain(`1 virement · ${montantEnTexte(11_100)} € · 0 en retard`);
    } else {
      expect(h).toContain("Personne Fictive");
      expect(h).toContain("/fr/secret/apporteurs/commissions");
      // E-M8 : la pièce apporteur de janvier 2026 a son échéance calculée, elle est en retard.
      expect(h).toContain(`2 virements · ${montantEnTexte(88_800)} € · 1 en retard`);
    }
  });
});
