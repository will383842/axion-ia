// Page « Messages » (lot 6-H12) : introuvable réglage éteint, fermée au lecteur et au rédacteur,
// « Répondu » proposé aux seuls administrateurs, réponse inconnue dite « non notée ».
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string,
  messages: [] as Record<string, unknown>[],
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: h.role } }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurMessageRecu: {
      findMany: async () => h.messages,
      count: async (a: { where: { traiteAt: unknown } }) =>
        a.where.traiteAt === null ? h.messages.length : 0,
    },
    apporteurReseau: {
      findMany: async () => [{ id: "a1", prenom: "Camille", nom: "Inventée" }],
    },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  encryptPii: (v: string) => v,
  PII_DECRYPT_PLACEHOLDER: "***",
}));
vi.mock("@/features/apporteurs-reseau/actions-messages", () => ({
  marquerMessageReponduAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("introuvable");
  },
  redirect: (u: string) => {
    throw new Error(`redirection ${u}`);
  },
}));

import Page from "../page";

const rendre = async () =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve({}),
    }),
  );

function allumer() {
  process.env.APPORTEUR_CONSOLE_V10_ENABLED = "true";
  process.env.APPORTEUR_CONSOLE_DESSIN_ENABLED = "true";
  h.messages = [
    {
      id: "m1",
      apporteurId: "a1",
      source: "demande_aide",
      receivedAt: new Date("2026-12-28T10:00:00Z"),
      subject: "Mon versement",
      excerpt: "Question inventée",
      traiteAt: null,
    },
  ];
}

afterEach(() => {
  delete process.env.APPORTEUR_CONSOLE_V10_ENABLED;
  delete process.env.APPORTEUR_CONSOLE_DESSIN_ENABLED;
  h.role = "super_admin";
});

describe("/apporteurs/messages", () => {
  it("réglage éteint : introuvable", async () => {
    await expect(rendre()).rejects.toThrow("introuvable");
  });

  it("administrateurs : message, « Réponse non notée » et bouton « Répondu »", async () => {
    allumer();
    for (const role of ["super_admin", "admin"]) {
      h.role = role;
      const html = await rendre();
      expect(html, role).toContain("Camille Inventée");
      expect(html, role).toContain("Réponse non notée");
      expect(html, role).toContain("Marquer « Répondu »");
    }
  });

  it("secrétariat et qualité : lecture seule", async () => {
    allumer();
    for (const role of ["secretaire", "responsable_qualite"]) {
      h.role = role;
      const html = await rendre();
      expect(html, role).toContain("Camille Inventée");
      expect(html, role).not.toContain("Marquer « Répondu »");
    }
  });

  it("lecteur et rédacteur : aucun nom, aucun message", async () => {
    allumer();
    for (const role of ["reader", "editor"]) {
      h.role = role;
      const html = await rendre();
      expect(html, role).not.toContain("Camille");
      expect(html, role).not.toContain("Question inventée");
    }
  });
});
