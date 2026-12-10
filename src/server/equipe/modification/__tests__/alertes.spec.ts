import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

const envoi = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/server/notifications/channels/telegram", () => ({ sendTelegramRaw: envoi }));
vi.mock("@/server/notifications/dedup", () => ({
  isDuplicate: async () => false,
  libererDedup: async () => undefined,
}));
vi.mock("@/server/notifications/routing", () => ({
  resolveTelegramTarget: () => ({ chatId: "c", botToken: "b" }),
}));

import { alerterModificationBloquee, alerterModificationPrete } from "../../chef/alertes";

describe("alertes de modification (lot 7)", () => {
  it("la modification prête dit que la page en ligne reste en place, sans nom", async () => {
    await alerterModificationPrete("m1");
    const t = (envoi.mock.calls.at(-1) as unknown as [{ text: string }])[0].text;
    expect(t).toContain("La page actuelle reste en ligne");
    expect(t).not.toMatch(/@/);
  });

  it("la modification bloquée ne porte qu'un code court", async () => {
    await alerterModificationBloquee("m1", "examen_refuse Prénom Nom!");
    const t = (envoi.mock.calls.at(-1) as unknown as [{ text: string }])[0].text;
    expect(t).toContain("(examen_refuse");
    expect(t).not.toContain("Prénom");
  });

  it("le module est atteint par le worker : jamais `server-only`", () => {
    expect(readFileSync("src/server/equipe/chef/alertes.ts", "utf8")).not.toMatch(
      /import\s+["']server-only["']/,
    );
    expect(readFileSync("src/server/equipe/modification/executer.ts", "utf8")).not.toContain(
      "apporteurs-reseau/alerte-telegram",
    );
  });
});
