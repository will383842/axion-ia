// L'indicateur du jalon vient de la mesure des présentations ; une panne ne bloque jamais une prime.
import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ lire: vi.fn(), signaler: vi.fn() }));
vi.mock("../presentations-mesure", () => ({ lireIndicateurPresentations: m.lire }));
vi.mock("../signaler", () => ({ signalerErreurReseau: m.signaler }));

import { lireIndicateurDuJalon } from "../challenge-cooptation";

beforeEach(() => vi.clearAllMocks());

it("rend l'indicateur mesuré, rouge compris", async () => {
  m.lire.mockResolvedValue({ etat: "rouge", motif: "essai" });
  expect(await lireIndicateurDuJalon()).toEqual({ etat: "rouge", motif: "essai" });
});

it("lecture en panne : illisible, signalé, jamais levé", async () => {
  m.lire.mockRejectedValue(new Error("base"));
  expect(await lireIndicateurDuJalon()).toBeNull();
  expect(m.signaler).toHaveBeenCalledTimes(1);
});
