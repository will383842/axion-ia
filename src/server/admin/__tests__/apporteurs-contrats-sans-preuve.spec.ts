/** File « Contrats sans preuve enregistrée » : qui est compté, et qui voit la ligne. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ dossiers: [] as Array<Record<string, unknown>>, where: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findMany: async (a: { where: { statut?: unknown } }) => {
        h.where(a.where);
        return typeof a.where.statut === "object" ? h.dossiers : [];
      },
    },
    commissionApporteur: { findFirst: async () => null },
    pieceApporteur: { findMany: async () => [] },
    presentationEntreprise: { findMany: async () => [] },
  },
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({ idsRetires: async () => new Set() }));
vi.mock("@/features/apporteurs-reseau/annulations-console", () => ({
  lireAnnulationsConsole: async () => ({ aQualifier: [] }),
}));
vi.mock("@/features/apporteurs-reseau/requetes-changements-iban", () => ({
  listerDemandesConsole: async () => [],
}));

import { NOTE_ESSAI } from "@/features/apporteurs-reseau/dossier-essai";
import { lireComplementATraiter } from "../apporteurs-complement-a-traiter";
import { idsContratsSansPreuve } from "../apporteurs-contrats-sans-preuve";

const dossier = (id: string, o: Record<string, unknown> = {}) => ({
  id,
  signatureApporteur: { version: "2.6" },
  contratSigneCle: "k",
  noteInterne: null,
  ...o,
});

beforeEach(() => {
  h.where.mockClear();
  h.dossiers = [
    dossier("complet"),
    dossier("sans-signature", { signatureApporteur: null }),
    dossier("sans-version", { signatureApporteur: {} }),
    dossier("sans-pdf", { contratSigneCle: null }),
    dossier("essai", { signatureApporteur: null, noteInterne: NOTE_ESSAI }),
  ];
});

const ligne = async (contrats?: boolean) =>
  (await lireComplementATraiter("/fr/p", new Date(), contrats ? { contrats } : {})).ajouts.find(
    (a) => a.cle === "contrats-sans-preuve",
  );

describe("contrats sans preuve", () => {
  it("compte les vrais dossiers incomplets, jamais les essais", async () => {
    expect(await idsContratsSansPreuve()).toEqual(["sans-signature", "sans-version", "sans-pdf"]);
    expect(h.where).toHaveBeenCalledWith({
      statut: { in: ["signe", "resilie"] },
      effaceLe: null,
    });
  });
  it("administrateur : la ligne, son nombre et son lien vers la liste filtrée", async () => {
    expect(await ligne(true)).toMatchObject({
      famille: "Dossiers",
      nombre: 3,
      href: "/fr/p/apporteurs?file=contrats-sans-preuve",
    });
  });
  it("autre rôle : aucune ligne, aucune lecture", async () => {
    expect(await ligne()).toBeUndefined();
    expect(h.where.mock.calls.map((c) => c[0])).not.toContainEqual({
      statut: { in: ["signe", "resilie"] },
      effaceLe: null,
    });
  });
});
