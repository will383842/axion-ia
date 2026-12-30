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
      // La page lit les contestations à part : la base ne rend chaque message qu'à une des deux lectures.
      findMany: async (a: { where: { subject?: string; NOT?: { subject: string } } }) =>
        h.messages.filter((m) =>
          a.where.subject ? m.subject === a.where.subject : m.subject !== a.where.NOT?.subject,
        ),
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

import { LIBELLE_SUJET_CONTESTATION } from "@/features/apporteurs-reseau/demande-aide-textes";

import Page from "../page";

const rendre = async (vue?: string) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve(vue ? { vue } : {}),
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

  it("contestation : en tête, avec les jours restants ou le retard", async () => {
    allumer();
    const recue = (jours: number) => new Date(Date.now() - jours * 86_400_000 - 60_000);
    const contestation = (id: string, jours: number) => ({
      ...h.messages[0],
      id,
      subject: `Demande d'aide : ${LIBELLE_SUJET_CONTESTATION}`,
      excerpt: `Contestation ${id}`,
      receivedAt: recue(jours),
    });
    h.messages.push(contestation("tard", 33), contestation("tot", 3));
    const texte = (await rendre()).replace(/<[^>]+>/g, "");
    expect(texte).toContain("3 j de retard");
    expect(texte).toContain("27 j restants");
    expect(texte.indexOf("Contestation tard")).toBeLessThan(texte.indexOf("Question inventée"));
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

  it("à répondre : les trois moyens, jamais « sans réponse à donner » sur une contestation", async () => {
    allumer();
    let html = await rendre();
    for (const v of ["email", "telephone", "sans_reponse_a_donner"])
      expect(html).toContain(`value="${v}"`);
    h.messages[0] = {
      ...h.messages[0],
      subject: `Demande d'aide : ${LIBELLE_SUJET_CONTESTATION}`,
    };
    html = await rendre();
    expect(html).toContain(`value="telephone"`);
    expect(html).not.toContain(`value="sans_reponse_a_donner"`);
  });

  it("répondus : le moyen noté se lit ; ancienne valeur vide, rien d'ajouté", async () => {
    allumer();
    const repondu = (id: string, traiteMode: string | null) => ({
      ...h.messages[0],
      id,
      traiteAt: new Date("2026-12-29T09:00:00Z"),
      traiteMode,
    });
    h.messages = [
      repondu("e", "email"),
      repondu("t", "telephone"),
      repondu("s", "sans_reponse_a_donner"),
    ];
    let texte = (await rendre("repondus")).replace(/<[^>]+>|<!-- -->/g, "");
    expect(texte).toContain("Par e-mail");
    expect(texte).toContain("Par téléphone");
    expect(texte).toContain("Sans réponse à donner");

    h.messages = [repondu("v", null)];
    texte = (await rendre("repondus")).replace(/<[^>]+>|<!-- -->/g, "");
    expect(texte).toContain("Noté le");
    expect(texte).not.toMatch(/par e-mail|par téléphone|sans réponse à donner/i);
  });
});
