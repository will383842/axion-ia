import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  noterPaye: vi.fn(),
  lireSuivi: vi.fn(),
  editerMessage: vi.fn(),
  adminFind: vi.fn(),
}));

vi.mock("../suivi", () => ({ noterPaye: h.noterPaye }));
vi.mock("../jetons", () => ({ lireSuivi: h.lireSuivi }));
vi.mock("@/lib/prisma", () => ({ prisma: { adminUser: { findUnique: h.adminFind } } }));
vi.mock("@/server/notifications/channels/telegram-interactif", () => ({
  editerMessage: h.editerMessage,
}));

import { signalerPayeDepuisConsole } from "../console";

const NOW = new Date("2026-12-13T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.noterPaye.mockResolvedValue(true);
  h.lireSuivi.mockResolvedValue({ messageId: 42, payeAt: NOW });
  h.editerMessage.mockResolvedValue({ ok: true });
  h.adminFind.mockResolvedValue({ name: "Will Jullin" });
});

describe("signalerPayeDepuisConsole", () => {
  it("note le paiement « console » puis édite l'annonce avec le prénom, sans bouton", async () => {
    await signalerPayeDepuisConsole(["AXI-1"], "adm1", NOW);
    expect(h.noterPaye).toHaveBeenCalledWith("AXI-1", {
      via: "console",
      adminId: "adm1",
      now: NOW,
    });
    expect(h.editerMessage).toHaveBeenCalledWith({
      messageId: 42,
      texte: "✅ Payé le 13/12 par Will (console)",
      boutons: [],
    });
  });

  it("sans administrateur : pas de prénom", async () => {
    await signalerPayeDepuisConsole(["AXI-1"], null, NOW);
    expect(h.adminFind).not.toHaveBeenCalled();
    expect(h.editerMessage.mock.calls[0]![0].texte).toBe("✅ Payé le 13/12 (console)");
  });

  it("déjà noté, pas de ligne de suivi, ou pas de message : aucune édition", async () => {
    h.noterPaye.mockResolvedValueOnce(false);
    await signalerPayeDepuisConsole(["A"], "adm1", NOW);
    h.lireSuivi.mockResolvedValueOnce({ messageId: null, payeAt: NOW });
    await signalerPayeDepuisConsole(["B"], "adm1", NOW);
    h.lireSuivi.mockResolvedValueOnce(null);
    await signalerPayeDepuisConsole(["C"], "adm1", NOW);
    expect(h.editerMessage).not.toHaveBeenCalled();
  });

  it("jamais bloquant : une panne sur un numéro n'empêche pas les suivants", async () => {
    h.noterPaye.mockRejectedValueOnce(new Error("panne"));
    await expect(signalerPayeDepuisConsole(["A", "B"], "adm1", NOW)).resolves.toBeUndefined();
    expect(h.editerMessage).toHaveBeenCalledTimes(1);
    h.editerMessage.mockRejectedValueOnce(new Error("Telegram HS"));
    await expect(signalerPayeDepuisConsole(["C"], "adm1", NOW)).resolves.toBeUndefined();
  });

  it("numéro encore à virer (noterPaye rend false) : l'annonce n'est PAS figée en « Payé »", async () => {
    h.noterPaye.mockResolvedValue(false);
    await signalerPayeDepuisConsole(["AXI-1"], "adm1", NOW);
    expect(h.editerMessage).not.toHaveBeenCalled();
  });
});
