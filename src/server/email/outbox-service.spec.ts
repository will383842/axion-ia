// Corbeille de validation — le repli quand la base est muette (lot 2, 2026-09-02).
//
// Avant : une lecture des règles qui échouait rendait « auto », et un devis, une
// convention ou une facture partaient sans relecture — précisément quand
// Postgres était indisponible. Désormais : la politique PAR DÉFAUT du gabarit.

import { describe, it, expect, vi, beforeEach } from "vitest";

const findMany = vi.fn();
const create = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailAutomationSetting: { findMany: (...a: unknown[]) => findMany(...a) },
    emailOutbox: { create: (...a: unknown[]) => create(...a) },
  },
}));

import { resoudreMode, garerPourValidation } from "./outbox-service";

beforeEach(() => {
  findMany.mockReset();
  create.mockReset();
});

describe("resoudreMode — base muette", () => {
  it("🔴 un devis reste « validation » quand les règles sont illisibles", async () => {
    findMany.mockRejectedValue(new Error("ECONNREFUSED"));
    expect(await resoudreMode("devis-envoi")).toBe("validation");
    expect(await resoudreMode("facture-envoi")).toBe("validation");
    expect(await resoudreMode("convention-envoi")).toBe("validation");
  });

  it("la chaîne Qualiopi part seule même base muette", async () => {
    findMany.mockRejectedValue(new Error("ECONNREFUSED"));
    expect(await resoudreMode("qualiopi-convocation")).toBe("auto");
  });

  it("les règles lues priment sur le défaut", async () => {
    findMany.mockResolvedValue([{ scope: "global", template: "devis-envoi", mode: "auto" }]);
    expect(await resoudreMode("devis-envoi")).toBe("auto");
  });
});

describe("garerPourValidation — base muette", () => {
  it("rend null sans lever : c'est l'appelant qui décide de NE PAS envoyer", async () => {
    create.mockRejectedValue(new Error("ECONNREFUSED"));
    const id = await garerPourValidation({
      template: "devis-envoi",
      recipient: "a@b.fr",
      locale: "fr",
      payload: {},
      sujet: "Votre devis",
    });
    expect(id).toBeNull();
  });
});

describe("espace client — un lien d'accès n'est jamais garé", () => {
  // C'est le chemin de l'option `exigerValidation` : `enqueueEmail` gare sans lire aucune règle.
  it.each(["espace-client-invitation", "espace-client-lien"])(
    "%s : rien n'est écrit dans la corbeille, avec ou sans clé",
    async (template) => {
      create.mockResolvedValue({ id: "o-1" });
      const email = {
        template,
        recipient: "a@exemple.invalid",
        locale: "fr" as const,
        payload: {},
        sujet: "Votre accès",
      };
      expect(await garerPourValidation(email)).toBeNull();
      expect(await garerPourValidation({ ...email, jobId: "cle-1" })).toBeNull();
      expect(create).not.toHaveBeenCalled();
    },
  );

  it("une règle générale de relecture ne les retient pas", async () => {
    findMany.mockResolvedValue([
      { scope: "global", template: null, mode: "validation" },
      { scope: "client", template: null, mode: "validation" },
    ]);
    expect(await resoudreMode("espace-client-lien", "c-1")).toBe("auto");
    expect(await resoudreMode("espace-client-invitation", "c-1")).toBe("auto");
  });

  it("un autre e-mail se gare toujours", async () => {
    create.mockResolvedValue({ id: "o-2" });
    const id = await garerPourValidation({
      template: "devis-envoi",
      recipient: "a@exemple.invalid",
      locale: "fr",
      payload: {},
      sujet: "Votre devis",
    });
    expect(id).toBe("o-2");
  });
});
