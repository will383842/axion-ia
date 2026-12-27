// @vitest-environment node
// Lien de connexion créé mais refusé par la file : alerte pour une panne, pas pour une retenue voulue.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const captureMessage = vi.hoisted(() => vi.fn());
vi.mock("@sentry/nextjs", () => ({ captureMessage, captureException: vi.fn() }));

import { signalerLienNonEnvoye } from "../signaler-lien-non-envoye";

const signaler = (envoi: Parameters<typeof signalerLienNonEnvoye>[0]) =>
  signalerLienNonEnvoye(envoi, { origine: "espace:lien", destinataireId: "d1" });

describe("signalerLienNonEnvoye", () => {
  const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const avertir = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  beforeEach(() => vi.clearAllMocks());
  afterAll(() => {
    erreur.mockRestore();
    avertir.mockRestore();
  });

  it.each([{ enqueued: true }, { enqueued: false, garePourValidation: true }])(
    "%o : l'e-mail est pris en charge, aucun signal",
    (envoi) => {
      signaler(envoi);
      expect(captureMessage).not.toHaveBeenCalled();
      expect(erreur).not.toHaveBeenCalled();
      expect(avertir).not.toHaveBeenCalled();
    },
  );

  it.each([
    [{ enqueued: false }, "file_indisponible"],
    [{ enqueued: false, corbeilleIndisponible: true }, "corbeille_indisponible"],
  ] as const)("%o : panne, une alerte Sentry « warning » et un journal", (envoi, motif) => {
    signaler(envoi);
    expect(captureMessage.mock.calls).toEqual([
      [
        "lien de connexion créé mais e-mail non accepté",
        {
          level: "warning",
          tags: { origine: "espace:lien", motif },
          extra: { destinataireId: "d1" },
        },
      ],
    ]);
    expect(erreur).toHaveBeenCalledTimes(1);
    expect(erreur).toHaveBeenCalledWith(expect.stringContaining("e-mail non accepté"));
  });

  it.each([
    [{ enqueued: false, retenu: "rebond_dur" }, "rebond_dur"],
    [{ enqueued: false, essaiBloque: true }, "essai"],
  ] as const)("%o : retenue voulue, journal seul, aucune alerte", (envoi, motif) => {
    signaler(envoi);
    expect(captureMessage).not.toHaveBeenCalled();
    expect(erreur).not.toHaveBeenCalled();
    expect(avertir).toHaveBeenCalledTimes(1);
    expect(avertir).toHaveBeenCalledWith(expect.stringContaining(motif));
  });
});
