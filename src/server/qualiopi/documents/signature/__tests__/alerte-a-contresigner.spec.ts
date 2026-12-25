/**
 * La signature d'un devis par le client sonne dans le salon « Clients » : notify() direct,
 * gravité warn, force true. Un numéro -ESSAI- coupe l'alerte ; un échec est journalisé.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const notify = vi.fn();
vi.mock("@/server/notifications", () => ({ notify: (...a: unknown[]) => notify(...a) }));

import { alerterAContresigner } from "../alerte-a-contresigner";

const base = {
  documentGenereId: "00000000-0000-4000-8000-000000000001",
  libelle: "Devis",
  numero: "AXI-DEV-2026-0042",
  numeroDevis: " (n° AXI-DEV-2026-0043)",
  partie: "client",
  manquantes: ["organisme"],
  essai: false,
};

describe("alerterAContresigner", () => {
  beforeEach(() => {
    notify.mockReset();
    notify.mockResolvedValue({ ok: true, channels: { telegram: "sent" } });
  });

  it("appelle notify avec warn, force true et la catégorie du salon Clients", async () => {
    await alerterAContresigner(base);
    expect(notify).toHaveBeenCalledTimes(1);
    const arg = notify.mock.calls[0]![0];
    expect(arg.category).toBe("PIECE_A_CONTRESIGNER");
    expect(arg.severity).toBe("warn");
    expect(arg.force).toBe(true);
    expect(arg.payload.texte).toBe(
      "✍️ Devis AXI-DEV-2026-0042 (n° AXI-DEV-2026-0043) : signature reçue (client). Reste à signer : organisme.",
    );
  });

  it("🔴 aucune donnée personnelle dans la charge", async () => {
    await alerterAContresigner(base);
    expect(JSON.stringify(notify.mock.calls[0]![0])).not.toMatch(/@/);
  });

  it("un numéro d'essai coupe l'alerte", async () => {
    await alerterAContresigner({ ...base, essai: true });
    expect(notify).not.toHaveBeenCalled();
  });

  it("envoi raté : journalisé, jamais levé", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    notify.mockResolvedValue({ ok: false, channels: { telegram: "failed" } });
    await expect(alerterAContresigner(base)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    notify.mockRejectedValue(new Error("boom"));
    await expect(alerterAContresigner(base)).resolves.toBeUndefined();
    warn.mockRestore();
  });
});
