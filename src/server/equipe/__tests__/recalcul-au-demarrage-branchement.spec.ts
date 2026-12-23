// @vitest-environment node
// Le recalcul des pages d'équipe est bien branché dans `register()`, et seulement côté Node.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const demarrage = vi.fn();

vi.mock("../recalcul-au-demarrage", () => ({ demarrerRecalculEquipeAuDemarrage: demarrage }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../../../sentry.server.config", () => ({}));
vi.mock("../../../sentry.edge.config", () => ({}));
vi.mock("../../notifications/enfileur-email", () => ({ poserChargeurEnfileurEmail: vi.fn() }));
vi.mock("../../partners-sync/grille/export", () => ({
  alerterBaremesIndefinisAuDemarrage: vi.fn(),
}));
vi.mock("../../cache/elagueur-cache-isr", () => ({ demarrerElagueurCacheIsr: vi.fn() }));

beforeEach(() => {
  demarrage.mockReset();
  vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function register(runtime: string): Promise<void> {
  vi.stubEnv("NEXT_RUNTIME", runtime);
  await (await import("../../../instrumentation")).register();
}

describe("instrumentation", () => {
  it("lance le recalcul au démarrage Node", async () => {
    await register("nodejs");
    expect(demarrage).toHaveBeenCalledTimes(1);
  });

  it("ne le lance pas côté edge", async () => {
    await register("edge");
    expect(demarrage).not.toHaveBeenCalled();
  });

  it("un échec au lancement n'empêche pas le serveur de démarrer", async () => {
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    demarrage.mockImplementation(() => {
      throw new Error("boum");
    });
    await expect(register("nodejs")).resolves.toBeUndefined();
    expect(erreur).toHaveBeenCalled();
  });
});
