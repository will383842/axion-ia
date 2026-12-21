import { beforeEach, describe, expect, it, vi } from "vitest";

const queryRaw = vi.fn();
const executeRaw = vi.fn();
const ledgerCreate = vi.fn();
const ledgerUpdate = vi.fn();
vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: (...a: unknown[]) => executeRaw(...a),
    $queryRaw: (...a: unknown[]) => queryRaw(...a),
    costLedger: { create: (...a: unknown[]) => ledgerCreate(...a) },
  };
  return {
    prisma: {
      $queryRaw: (...a: unknown[]) => queryRaw(...a),
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
      costLedger: { update: (...a: unknown[]) => ledgerUpdate(...a) },
    },
  };
});

import { ProviderError } from "../IProvider";
import { avecReservationJob, exigerReservationSiPlafonne } from "../plafond-job";

beforeEach(() => {
  queryRaw.mockReset();
  executeRaw.mockReset().mockResolvedValue(1);
  ledgerCreate.mockReset().mockResolvedValue({ id: "res-1" });
  ledgerUpdate.mockReset().mockResolvedValue({});
});

describe("anthropic : un job plafonné exige une réservation atomique", () => {
  it("job avec plafond et SANS réservation : refusé (cost_cap_reached, non retryable)", async () => {
    queryRaw.mockResolvedValue([{ plafond: "3", total: 0 }]);
    await expect(
      exigerReservationSiPlafonne("job-1", undefined, "anthropic"),
    ).rejects.toMatchObject({
      name: "ProviderError",
      code: "cost_cap_reached",
      retryable: false,
      provider: "anthropic",
    });
  });
  it("job avec plafond et AVEC réservation : l'appel passe (la réservation a déjà contrôlé)", async () => {
    await expect(
      exigerReservationSiPlafonne("job-1", "res-9", "anthropic"),
    ).resolves.toBeUndefined();
    expect(queryRaw).not.toHaveBeenCalled();
  });
  it("job sans plafond, job inconnu ou sans jobId : aucun effet", async () => {
    queryRaw.mockResolvedValue([{ plafond: null, total: 99 }]);
    await expect(
      exigerReservationSiPlafonne("job-2", undefined, "anthropic"),
    ).resolves.toBeUndefined();
    queryRaw.mockResolvedValue([]);
    await expect(
      exigerReservationSiPlafonne("job-3", undefined, "anthropic"),
    ).resolves.toBeUndefined();
    await expect(
      exigerReservationSiPlafonne(undefined, undefined, "anthropic"),
    ).resolves.toBeUndefined();
  });
  it("plafond illisible : refus, jamais « pas de limite »", async () => {
    queryRaw.mockResolvedValue([{ plafond: "abc", total: 0 }]);
    await expect(
      exigerReservationSiPlafonne("job-4", undefined, "anthropic"),
    ).rejects.toBeInstanceOf(ProviderError);
  });
});

describe.each(["openai", "perplexity"] as const)(
  "%s : réservation atomique par job",
  (fournisseur) => {
    it("cumul + estimation au-dessus du plafond : refusé, le client HTTP n'est JAMAIS appelé", async () => {
      queryRaw.mockResolvedValue([{ plafond: "3", total: 2.8 }]);
      const http = vi.fn(async () => "texte");
      await expect(avecReservationJob("job-1", fournisseur, 0.5, http)).rejects.toMatchObject({
        code: "cost_cap_reached",
        retryable: false,
        provider: fournisseur,
      });
      expect(http).not.toHaveBeenCalled();
      expect(ledgerCreate).not.toHaveBeenCalled();
    });
    it("un job qui dépasserait 3 $ est refusé, même sans aucune dépense réelle encore", async () => {
      queryRaw.mockResolvedValue([{ plafond: "3", total: 3 }]);
      const http = vi.fn(async () => "texte");
      await expect(avecReservationJob("job-1", fournisseur, 0.01, http)).rejects.toBeInstanceOf(
        ProviderError,
      );
      expect(http).not.toHaveBeenCalled();
    });
    it("de la place : verrou par job, ligne de réservation, appel, puis réservation neutralisée à 0 $", async () => {
      queryRaw.mockResolvedValue([{ plafond: "3", total: 1 }]);
      const http = vi.fn(async () => "texte");
      await expect(avecReservationJob("job-1", fournisseur, 0.5, http)).resolves.toBe("texte");
      expect(executeRaw).toHaveBeenCalledTimes(1);
      expect(ledgerCreate.mock.calls[0]![0]).toMatchObject({
        data: {
          jobId: "job-1",
          provider: fournisseur,
          model: "reservation-plafond-job",
          costUsd: 0.5,
        },
      });
      expect(http).toHaveBeenCalledTimes(1);
      expect(ledgerUpdate).toHaveBeenCalledWith({ where: { id: "res-1" }, data: { costUsd: 0 } });
    });
    it("l'appel échoue : la réservation est neutralisée quand même", async () => {
      queryRaw.mockResolvedValue([{ plafond: "3", total: 0 }]);
      await expect(
        avecReservationJob("job-1", fournisseur, 0.5, async () => {
          throw new Error("429");
        }),
      ).rejects.toThrow("429");
      expect(ledgerUpdate).toHaveBeenCalledTimes(1);
    });
    it("job sans plafond ou sans jobId : l'appel passe, aucune réservation", async () => {
      queryRaw.mockResolvedValue([{ plafond: null, total: 99 }]);
      await expect(avecReservationJob("job-2", fournisseur, 0.5, async () => "ok")).resolves.toBe(
        "ok",
      );
      await expect(avecReservationJob(undefined, fournisseur, 0.5, async () => "ok")).resolves.toBe(
        "ok",
      );
      expect(ledgerCreate).not.toHaveBeenCalled();
      expect(ledgerUpdate).not.toHaveBeenCalled();
    });
    it("plafond illisible : refus avant tout appel", async () => {
      queryRaw.mockResolvedValue([{ plafond: "-2", total: 0 }]);
      const http = vi.fn(async () => "x");
      await expect(avecReservationJob("job-1", fournisseur, 0.5, http)).rejects.toBeInstanceOf(
        ProviderError,
      );
      expect(http).not.toHaveBeenCalled();
    });
  },
);
