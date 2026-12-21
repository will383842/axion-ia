/**
 * Alerte « pièce à contresigner » (signature d'un devis par le client) : salon « Clients »,
 * SONNE (warn), contourne la limite horaire, repli sur le salon d'avant, aucune donnée personnelle.
 */

import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { formatNotificationPlain } from "../format";
import {
  CATEGORIES_SANS_ALERTE,
  estCategorieClient,
  getRouting,
  resetTelegramGroupWarnings,
  resolveTelegramTargetPourCategorie,
  telegramGroupFor,
} from "../routing";
import type { NotificationEvent } from "../types";

const evenement: NotificationEvent = {
  category: "PIECE_A_CONTRESIGNER",
  payload: {
    texte:
      "✍️ Devis AXI-DEV-2026-0042 (n° AXI-DEV-2026-0042) : signature reçue (client). Reste à signer : organisme.",
  },
};

describe("PIECE_A_CONTRESIGNER — routage", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    resetTelegramGroupWarnings();
    for (const k of Object.keys(process.env)) if (k.startsWith("TELEGRAM_")) delete process.env[k];
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("gravité warn (sonne), Telegram, jamais muette", () => {
    expect(getRouting("PIECE_A_CONTRESIGNER")).toMatchObject({
      channels: ["telegram"],
      severity: "warn",
    });
    expect(CATEGORIES_SANS_ALERTE.has("PIECE_A_CONTRESIGNER")).toBe(false);
  });

  it("salon « Clients », sans gabarit client ni doublon privé", () => {
    expect(telegramGroupFor("PIECE_A_CONTRESIGNER")).toBe("clients");
    expect(estCategorieClient("PIECE_A_CONTRESIGNER")).toBe(false);
  });

  it("salon « Clients » posé : il reçoit l'alerte", () => {
    process.env.TELEGRAM_BOT_TOKEN = "bot-principal";
    process.env.TELEGRAM_CHAT_ID_CLIENTS = "-clients";
    expect(resolveTelegramTargetPourCategorie("PIECE_A_CONTRESIGNER")?.chatId).toBe("-clients");
  });

  it("salon « Clients » absent : repli sur le salon Technique actuel", () => {
    process.env.TELEGRAM_BOT_TOKEN = "bot-principal";
    process.env.TELEGRAM_CHAT_ID_SYSTEM = "-system";
    expect(resolveTelegramTargetPourCategorie("PIECE_A_CONTRESIGNER")?.chatId).toBe("-system");
  });
});

describe("PIECE_A_CONTRESIGNER — le message", () => {
  it("🔴 reprend le texte et ajoute « A contresigner dans la console. », sans adresse", () => {
    const { text } = formatNotificationPlain(evenement, "warn");
    expect(text).toContain("signature reçue (client)");
    expect(text).toContain("A contresigner dans la console.");
    expect(text).not.toMatch(/@/);
  });
});
