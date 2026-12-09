// Le bloc « Après l'échange » de la fiche d'un candidat apporteur (2026-12-08).

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  journal: [] as Array<Record<string, unknown>>,
  lignes: [{ id: "11111111-1111-4111-8111-111111111111" }] as Array<{ id: string }>,
  panne: false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findMany: vi.fn(async () => db.lignes) },
    emailLog: {
      findMany: vi.fn(async () => {
        if (db.panne) throw new Error("base");
        return db.journal;
      }),
    },
  },
}));
vi.mock("@/components/admin/contacts/BoutonApresEchange", () => ({
  BoutonApresEchange: ({ submissionId }: { submissionId: string }) => (
    <button data-testid="bouton-apres-echange" data-id={submissionId}>
      Envoyer l&apos;e-mail après l&apos;échange
    </button>
  ),
}));

import { ApresEchangeApporteur } from "@/components/admin/contacts/ApresEchangeApporteur";

const ID = "11111111-1111-4111-8111-111111111111";
const base = { submissionId: ID, contactEmailHash: "h:x", details: {}, nom: "Camille" };

async function rendre(over: Record<string, unknown> = {}) {
  const el = await ApresEchangeApporteur({ ...base, role: "super_admin", ...over } as never);
  return el === null ? "" : renderToStaticMarkup(el);
}

beforeEach(() => {
  db.journal = [];
  db.panne = false;
});

describe("ApresEchangeApporteur", () => {
  it("rôle sans droit d'engager : rien", async () => {
    expect(await rendre({ role: "editor" })).toBe("");
    expect(await rendre({ role: undefined })).toBe("");
  });

  it("rien d'envoyé : le dit, et propose le geste", async () => {
    const h = await rendre();
    expect(h).toContain("Aucun e-mail envoyé après l&#x27;échange.");
    expect(h).toContain('data-testid="bouton-apres-echange"');
  });

  it("envoyé, rappels, contrat demandé : « Envoyé le JJ/MM », « Rappel J+3 envoyé le… », « Contrat demandé le JJ/MM à HH h MM »", async () => {
    db.journal = [
      {
        jobId: "apporteur-apres-echange-h-x",
        status: "sent",
        sentAt: new Date("2026-12-08T09:00:00Z"),
        createdAt: new Date("2026-12-08T09:00:00Z"),
      },
      {
        jobId: "apporteur-apres-echange-rappel-h-x-log-1-j3",
        status: "sent",
        sentAt: new Date("2026-12-11T09:00:00Z"),
        createdAt: new Date("2026-12-11T09:00:00Z"),
      },
    ];
    const h = await rendre({ details: { contratDemande: { le: "2026-12-12T13:05:00.000Z" } } });
    expect(h).toContain("E-mail envoyé le 08/12");
    expect(h).toContain("Rappel J+3 envoyé le 11/12");
    expect(h).not.toContain("Rappel J+5");
    expect(h).toContain("Contrat demandé le 12/12 à 14 h 05");
  });

  it("un envoi en attente de départ se dit « en attente d'envoi »", async () => {
    db.journal = [
      {
        jobId: "apporteur-apres-echange-h-x",
        status: "pending",
        sentAt: null,
        createdAt: new Date("2026-12-08T09:00:00Z"),
      },
    ];
    expect(await rendre()).toContain("en attente d&#x27;envoi depuis le 08/12");
  });

  it("journal illisible : le geste reste, la fiche ne tombe pas", async () => {
    db.panne = true;
    const h = await rendre();
    expect(h).toContain('data-testid="bouton-apres-echange"');
  });

  it("aucune donnée personnelle dans le bloc", async () => {
    const h = await rendre({
      details: { contratDemande: { le: "2026-12-12T13:05:00.000Z" }, email: "x@y.fr" },
    });
    expect(h).not.toContain("@");
  });
});
