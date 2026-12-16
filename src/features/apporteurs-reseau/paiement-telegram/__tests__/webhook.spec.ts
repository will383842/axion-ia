import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { extraireEvenement, lireAdmins, secretValide } from "../webhook";
import { genererJeton, lireCallback } from "../jetons";

const UUID = "123e4567-e89b-42d3-a456-426614174000";

describe("secretValide", () => {
  it("accepte le bon secret, refuse faux, absent et vide", () => {
    expect(secretValide("abc", "abc")).toBe(true);
    expect(secretValide("abd", "abc")).toBe(false);
    expect(secretValide(null, "abc")).toBe(false);
    expect(secretValide("", "abc")).toBe(false);
    expect(secretValide("abc", undefined)).toBe(false);
    expect(secretValide("abc", "")).toBe(false);
  });
});

describe("lireAdmins", () => {
  it("lit idTelegram:uuid et ignore le mal formé", () => {
    const m = lireAdmins(`111:${UUID}, 222:pas-un-uuid,abc:${UUID},333:${UUID}:x,,444`);
    expect([...m.entries()]).toEqual([["111", UUID]]);
    expect(lireAdmins(undefined).size).toBe(0);
  });
});

describe("lireCallback et jetons", () => {
  it("le jeton fait 22 caractères base64url ; o: p: n: seulement", () => {
    const j = genererJeton();
    expect(j).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(lireCallback(`p:${j}`)).toEqual({ prefixe: "p", jeton: j });
    expect(lireCallback(`x:${j}`)).toBeNull();
    expect(lireCallback(`o:${j}x`)).toBeNull();
    expect(lireCallback(`o:court`)).toBeNull();
    expect(lireCallback(42)).toBeNull();
    expect(`p:${j}`.length).toBeLessThanOrEqual(64);
  });
});

describe("extraireEvenement", () => {
  it("clic de bouton", () => {
    const e = extraireEvenement({
      update_id: 7,
      callback_query: {
        id: "c1",
        from: { id: 111 },
        data: "p:x",
        message: { message_id: 5, chat: { id: -100 } },
      },
    });
    expect(e).toMatchObject({
      type: "clic",
      updateId: 7,
      chatId: "-100",
      fromId: "111",
      messageId: 5,
    });
  });
  it("réponse à un message", () => {
    const e = extraireEvenement({
      update_id: 8,
      message: {
        message_id: 9,
        from: { id: 111 },
        chat: { id: -100 },
        text: "ab12",
        reply_to_message: { message_id: 4, from: { id: 9, is_bot: true } },
      },
    });
    expect(e).toMatchObject({ type: "reponse", repondAMessageId: 4, texte: "ab12" });
  });
  it("message libre : type « message », sans le texte", () => {
    const e = extraireEvenement({
      update_id: 1,
      message: { message_id: 1, from: { id: 1 }, chat: { id: 1 }, text: "ab12" },
    });
    expect(e).toMatchObject({ type: "message", messageId: 1, fromId: "1", modifie: false });
    expect(JSON.stringify(e)).not.toMatch(/ab12/);
  });
  it("réponse à un message du bot sans texte (photo avec légende) : type « message », pas null", () => {
    const e = extraireEvenement({
      update_id: 4,
      message: {
        message_id: 9,
        from: { id: 111 },
        chat: { id: -100 },
        caption: "ab12",
        photo: [{ file_id: "x" }],
        reply_to_message: { message_id: 4, from: { id: 9, is_bot: true } },
      },
    });
    expect(e).toMatchObject({ type: "message", messageId: 9, modifie: false });
    expect(JSON.stringify(e)).not.toMatch(/ab12/);
  });
  it("réponse à un humain : message simple, pas une réponse au bot", () => {
    const e = extraireEvenement({
      update_id: 2,
      message: {
        message_id: 3,
        from: { id: 1 },
        chat: { id: 1 },
        text: "ab12",
        reply_to_message: { message_id: 2, from: { id: 5 } },
      },
    });
    expect(e).toMatchObject({ type: "message", messageId: 3 });
  });
  it("message MODIFIÉ (même une réponse au bot) : type « message » modifié, jamais « reponse »", () => {
    const e = extraireEvenement({
      update_id: 3,
      edited_message: {
        message_id: 9,
        from: { id: 111 },
        chat: { id: -100 },
        text: "ab12",
        reply_to_message: { message_id: 4, from: { id: 9, is_bot: true } },
      },
    });
    expect(e).toMatchObject({ type: "message", messageId: 9, modifie: true });
    expect(JSON.stringify(e)).not.toMatch(/ab12/);
  });
  it("bot, charge invalide : ignorés", () => {
    expect(
      extraireEvenement({
        update_id: 1,
        message: {
          message_id: 1,
          from: { id: 1, is_bot: true },
          chat: { id: 1 },
          text: "x",
          reply_to_message: { message_id: 2 },
        },
      }),
    ).toBeNull();
    expect(extraireEvenement({ update_id: "1" })).toBeNull();
    expect(extraireEvenement(null)).toBeNull();
    expect(extraireEvenement({ update_id: 1, edited_message: {} })).toBeNull();
  });
});
