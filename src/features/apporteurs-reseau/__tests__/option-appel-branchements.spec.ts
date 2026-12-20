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
import { finReservation } from "../regle-attribution";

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
  it("deux heures : les contrôles lisent `maintenant`, l'écriture porte `enregistreeAt`", async () => {
    const maintenant = new Date("2026-12-10T10:00:00Z");
    const declaree = new Date("2026-12-01T09:00:00Z");
    const lu: unknown[] = [];
    const data: Array<Record<string, unknown>> = [];
    const base = tx([]);
    const t = {
      ...base,
      declarationEnAttente: {
        findMany: async (a: unknown) => {
          lu.push(a);
          return [];
        },
      },
      priseEnChargeSociete: {
        ...base.priseEnChargeSociete,
        create: async (a: { data: Record<string, unknown> }) => {
          data.push(a.data);
          return { id: "x" };
        },
      },
    };
    const r = await prendreEnChargeDansTx(t as never, "552100554", null, "p", null, maintenant, {
      enregistreeAt: declaree,
    });
    expect(r).toEqual({ ok: true, id: "x" });
    // Occupation et délai du premier rang : l'heure du contrôle.
    expect(etat.appels[0]).toMatchObject({ maintenant });
    expect(JSON.stringify(lu[0])).toContain(maintenant.toISOString());
    expect(JSON.stringify(lu[0])).not.toContain(declaree.toISOString());
    // Écriture : l'heure déclarée, et la fin de réservation en découle.
    expect(data[0]!["enregistreeAt"]).toEqual(declaree);
    expect(data[0]!["reserveeJusquAt"]).toEqual(finReservation(declaree));
    expect(data[0]!["reserveeJusquAt"]).not.toEqual(finReservation(maintenant));
    // Sans `enregistreeAt` : les deux heures se confondent, comme avant.
    data.length = 0;
    await prendreEnChargeDansTx(t as never, "552100554", null, "p", null, maintenant);
    expect(data[0]!["enregistreeAt"]).toEqual(maintenant);
  });
  it("transmet la demande à ignorer", async () => {
    await prendreEnChargeDansTx(tx([]) as never, "552100554", null, "p", null, new Date(), {
      saufDemandeId: "d9",
    });
    expect(etat.appels[0]).toMatchObject({ saufDemandeId: "d9" });
  });
});
