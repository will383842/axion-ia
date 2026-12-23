import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ capture: vi.fn() }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: m.capture }));

import { erreurNeutre, nomErreurNeutre } from "../nom-erreur-neutre";
import { signalerErreurReseau } from "../signaler";

const JETON = "jeton-secret-ABCDEF1234567890";
const EMAIL = "marie.dupont@example.fr";

function erreurChargee(): Error {
  const e = new Error(`échec pour ${EMAIL} avec ${JETON}`);
  e.name = "ErreurBase";
  e.stack = `ErreurBase: ${EMAIL} ${JETON}\n    at x (/app/${JETON}.ts:1:1)`;
  (e as { cause?: unknown }).cause = new Error(JETON);
  return e;
}

describe("Sentry ne reçoit que le nom de l'erreur", () => {
  beforeEach(() => m.capture.mockClear());

  it("nomErreurNeutre : le nom seul, « Error » par défaut", () => {
    expect(nomErreurNeutre(erreurChargee())).toBe("ErreurBase");
    expect(nomErreurNeutre(`chaîne ${EMAIL}`)).toBe("Error");
    expect(nomErreurNeutre(null)).toBe("Error");
  });

  it("erreurNeutre : message `[contexte] Nom`, pile neutre, sans cause", () => {
    const n = erreurNeutre(erreurChargee(), "ctx");
    expect(n.message).toBe("[ctx] ErreurBase");
    expect(n.stack).not.toContain(EMAIL);
    expect(n.stack).not.toContain(JETON);
    expect((n as { cause?: unknown }).cause).toBeUndefined();
  });

  it("signalerErreurReseau : ni jeton ni e-mail n'atteignent Sentry", () => {
    signalerErreurReseau("contexte stable", erreurChargee());
    expect(m.capture).toHaveBeenCalledTimes(1);
    const envoye = m.capture.mock.calls[0]![3] as Error;
    const tout = `${envoye.name} ${envoye.message} ${envoye.stack} ${JSON.stringify(m.capture.mock.calls)}`;
    expect(tout).not.toContain(EMAIL);
    expect(tout).not.toContain(JETON);
    expect(envoye.message).toBe("[contexte stable] ErreurBase");
  });

  it("une valeur non-Error (chaîne portant un e-mail) ne fuit pas non plus", () => {
    signalerErreurReseau("ctx", `${EMAIL} ${JETON}`);
    expect(JSON.stringify(m.capture.mock.calls[0]![3].message)).not.toContain(EMAIL);
  });
});
