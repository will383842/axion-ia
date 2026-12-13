/**
 * Lot L4b — l'alerte « une réponse n'est pas arrivée » : salon « Clients », gabarit ALLÉGÉ, et
 * AUCUNE donnée personnelle (ni adresse, ni nom, ni objet, ni extrait).
 */

import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { formatNotification, formatNotificationPlain, lignesReponseNonRemise } from "../format";
import {
  CATEGORIES_SANS_ALERTE,
  estCategorieClient,
  getRouting,
  resetTelegramGroupWarnings,
  resolveTelegramTargetPourCategorie,
  telegramGroupFor,
} from "../routing";
import type { NatureReponseNonRemise, NotificationEvent } from "../types";

const NATURES: NatureReponseNonRemise[] = [
  "adresse-inexistante",
  "refusee",
  "indesirable",
  "echec",
  "incertain",
  "retardee",
];

function evenement(nature: NatureReponseNonRemise): NotificationEvent {
  return {
    category: "REPONSE_NON_REMISE",
    payload: {
      submissionId: "sub_1",
      typeDemande: "Audit IA",
      nature,
      envoyeeLe: "2026-12-11T09:30:00.000Z",
      recueLe: "2026-12-09T08:00:00.000Z",
    },
  };
}

describe("REPONSE_NON_REMISE — routage", () => {
  const saved = { ...process.env };

  beforeEach(() => {
    resetTelegramGroupWarnings();
    for (const k of Object.keys(process.env)) {
      if (k.startsWith("TELEGRAM_")) delete process.env[k];
    }
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("salon « Clients », avertissement, jamais muette", () => {
    expect(telegramGroupFor("REPONSE_NON_REMISE")).toBe("clients");
    expect(getRouting("REPONSE_NON_REMISE")).toMatchObject({
      channels: ["telegram"],
      severity: "warn",
    });
    expect(CATEGORIES_SANS_ALERTE.has("REPONSE_NON_REMISE")).toBe(false);
  });

  it("🔴 n'est PAS une catégorie client : ni gabarit complet, ni doublon privé", () => {
    expect(estCategorieClient("REPONSE_NON_REMISE")).toBe(false);
  });

  it("salon « Clients » posé : bot historique + salon Clients", () => {
    process.env.TELEGRAM_BOT_TOKEN = "bot-principal";
    process.env.TELEGRAM_CHAT_ID_CLIENTS = "-clients";
    expect(resolveTelegramTargetPourCategorie("REPONSE_NON_REMISE")).toEqual({
      botToken: "bot-principal",
      chatId: "-clients",
      dedicated: true,
    });
  });

  it("salon « Clients » absent : repli sur le salon des messages, rien ne se perd", () => {
    process.env.TELEGRAM_BOT_TOKEN = "bot-principal";
    process.env.TELEGRAM_CHAT_ID_MESSAGES = "-messages";
    expect(resolveTelegramTargetPourCategorie("REPONSE_NON_REMISE")?.chatId).toBe("-messages");
  });
});

describe("REPONSE_NON_REMISE — le message", () => {
  it("dit la demande, les dates (heure de Paris), la nature et le lien console", () => {
    const lignes = lignesReponseNonRemise({
      submissionId: "sub_1",
      typeDemande: "Audit IA",
      nature: "adresse-inexistante",
      envoyeeLe: "2026-12-11T09:30:00.000Z",
      recueLe: "2026-12-09T08:00:00.000Z",
    });
    expect(lignes[0]).toBe("Demande : Audit IA, reçue le 09/12");
    expect(lignes[1]).toBe("Réponse partie le 11/12 à 10:30 : l'adresse n'existe pas");
    expect(lignes[2]).toMatch(/^Ouvrir : https?:\/\/\S+\/contacts\/messages\/sub_1#echanges$/);
  });

  it("l'heure d'été est celle de Paris (UTC+2)", () => {
    const lignes = lignesReponseNonRemise({
      submissionId: "sub_1",
      nature: "echec",
      envoyeeLe: "2026-07-10T08:30:00.000Z",
    });
    expect(lignes[0]).toBe("Demande : non précisée");
    expect(lignes[1]).toBe("Réponse partie le 10/07 à 10:30 : rien n'est parti (échec d'envoi)");
  });

  it("une date illisible ne casse rien", () => {
    const lignes = lignesReponseNonRemise({
      submissionId: "sub_1",
      nature: "refusee",
      envoyeeLe: "pas-une-date",
    });
    expect(lignes[1]).toBe("Réponse : refusée par la messagerie de la personne");
  });

  it.each(NATURES)(
    "🔴 nature %s : le texte complet ne porte aucune donnée personnelle",
    (nature) => {
      const texte = formatNotificationPlain(evenement(nature), "warn").text;
      expect(texte).toContain("Une réponse n'est pas arrivée");
      expect(texte).toContain("Audit IA");
      expect(texte).not.toMatch(/@/);
    },
  );

  it("le message MarkdownV2 s'échappe sans erreur (titre, corps, lien)", () => {
    const { text } = formatNotification(evenement("adresse-inexistante"), "warn");
    expect(text).toContain("REPONSE_NON_REMISE".replace(/_/g, "\\_"));
    expect(text).not.toMatch(/(?<!\\)#echanges/);
  });
});
