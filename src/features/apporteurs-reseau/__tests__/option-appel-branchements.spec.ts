/**
 * @vitest-environment node
 */
// L'option d'appel est lue par les gardes d'occupation : jamais « libre » pendant une option ; refus neutre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  option: false,
  appels: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../option-appel", async (orig) => ({
  ...(await orig<typeof import("../option-appel")>()),
  optionAppelOccupe: vi.fn(async (_tx: unknown, e: Record<string, unknown>) => {
    etat.appels.push(e);
    return etat.option;
  }),
}));
vi.mock("../occupation", async (orig) => ({
  ...(await orig<typeof import("../occupation")>()),
  lireAutresOccupants: async () => ({ autres: [], reservations: new Map() }),
  priseEnChargeSocieteOccupe: async () => false,
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return { ...vrai, lireEtablissements: async () => new Map([["p1", vrai.AVANT_2_6]]) };
});
vi.mock("../presentations", () => ({ lireSignalements: async () => [] }));
vi.mock("../file-attente", () => ({ fenetreOuverteParUnAutre: async () => false }));

import { refusBienRecu, MESSAGE_DEJA_ATTRIBUEE } from "../reponse-presentation";
import { entrepriseLibre } from "@/server/equipe/demandes/entreprise-libre";
import { prendreEnChargeDansTx } from "../prise-en-charge-societe";

beforeEach(() => {
  etat.option = false;
  etat.appels.length = 0;
});

describe("entrepriseLibre", () => {
  it("libre sans option ; JAMAIS libre pendant une option", async () => {
    expect(await entrepriseLibre("55210055400011", new Date())).toBe(true);
    etat.option = true;
    expect(await entrepriseLibre("55210055400011", new Date())).toBe(false);
  });
});

describe("refusBienRecu", () => {
  const db = {
    presentationEntreprise: {
      findUnique: async () => ({ siren: "552100554", apporteurId: "a1", recueAt: new Date() }),
    },
    declarationEnAttente: { findMany: async () => [], count: async () => 0 },
  };
  it("une option d'un autre apporteur : refus neutre, le texte existant", async () => {
    etat.option = true;
    const r = await refusBienRecu(db as never, "p1", new Date());
    expect(r).toBe(MESSAGE_DEJA_ATTRIBUEE);
    expect(etat.appels[0]).toMatchObject({ siren: "552100554", saufApporteurId: "a1" });
  });
  it("aucune option : pas de refus de ce chef", async () => {
    expect(await refusBienRecu(db as never, "p1", new Date())).not.toBe(MESSAGE_DEJA_ATTRIBUEE);
  });
});

describe("prendreEnChargeDansTx", () => {
  const tx = (ecrit: string[]) => ({
    presentationEntreprise: { findMany: async () => [] },
    presentationEtablissement: { findMany: async () => [] },
    presentationReservation: { findMany: async () => [] },
    declarationEnAttente: { findMany: async () => [] },
    priseEnChargeSociete: {
      findMany: async () => [],
      create: async () => {
        ecrit.push("create");
        return { id: "x" };
      },
    },
    $executeRaw: async () => 1,
  });
  it("refuse « occupée » sans rien écrire quand une option occupe", async () => {
    etat.option = true;
    const ecrit: string[] = [];
    const r = await prendreEnChargeDansTx(
      tx(ecrit) as never,
      "552100554",
      null,
      "p",
      null,
      new Date(),
    );
    expect(r).toEqual({ ok: false, motif: "occupee" });
    expect(ecrit).toEqual([]);
  });
  it("transmet la demande à ignorer", async () => {
    await prendreEnChargeDansTx(tx([]) as never, "552100554", null, "p", null, new Date(), {
      saufDemandeId: "d9",
    });
    expect(etat.appels[0]).toMatchObject({ saufDemandeId: "d9" });
  });
});
