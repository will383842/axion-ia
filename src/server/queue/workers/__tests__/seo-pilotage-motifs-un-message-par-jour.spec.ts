/** « Une alerte groupée par jour au plus » : un passage rejoué le même jour ne renvoie pas le message. */
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenConfig: { findUnique: vi.fn(async () => null) } },
}));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));
vi.mock("bullmq", () => ({ Worker: class {} }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/seo-pilotage/motifs/compte-jour", () => ({
  motifsJourActif: () => true,
  tacheMotifsJour: async (d: { alerter: (a: object) => Promise<boolean> }) => {
    await d.alerter({ titre: "t", detail: "d", cle: "seo-motifs:2027-01-21" });
    return { issue: "fait", codes: 1, adresses: 1, alerte: "envoyee" };
  },
}));

import { runSeoPilotageJob } from "../seo-pilotage-worker";

afterEach(() => vi.unstubAllEnvs());

describe("motifs-jour : dédoublonnage du message", () => {
  it("la clé du jour tient 24 h, pas les 5 minutes par défaut", async () => {
    vi.stubEnv("CONTENT_PILOTAGE_SEO", "true");
    h.notify.mockResolvedValue({ ok: true, channels: { telegram: "sent" } });
    await runSeoPilotageJob({ data: { tache: "motifs-jour" } });
    expect(h.notify).toHaveBeenCalledWith(
      expect.objectContaining({ dedupKey: "seo-motifs:2027-01-21", dedupTtlSec: 86_400 }),
    );
  });
});
