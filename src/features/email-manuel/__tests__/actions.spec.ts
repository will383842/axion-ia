// @vitest-environment node

/**
 * Parcours E1 — les actions serveur du composeur : refus sans session, refus sans l'acte, refus
 * interrupteur éteint, et le fichier « use server » n'exporte aucun type.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string; name: string } },
  env: {
    EMAIL_MANUEL_ACTIF: "true" as string,
    EMAIL_MANUEL_NOM_EXPEDITEUR: "Axion-IA",
    EMAIL_MANUEL_SIGNATURE: "x",
  },
  lire: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("@/env", () => ({ env: h.env }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    client: { findUnique: h.lire },
    emailManuel: { findUnique: h.lire, findFirst: h.lire },
  },
}));
vi.mock("@/server/email-manuel/pieces-jointes", () => ({
  ouvrirEnvoisPiecesJointesEmail: vi.fn(),
  finaliserPiecesJointesEmail: vi.fn(),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/server/email/opposition", () => ({ estOpposee: vi.fn() }));
vi.mock("@/server/email/verdict-envoi", () => ({ verdictAvantEnvoi: vi.fn() }));

import { apercuAction, envoyerAction, ouvrirComposeurAction } from "../actions";

const CLIENT = "00000000-0000-4000-8000-0000000000c1";
const EMAIL = "00000000-0000-4000-8000-0000000000e1";

beforeEach(() => {
  h.session = {
    user: { id: "00000000-0000-4000-8000-0000000000a1", role: "admin", name: "Admin" },
  };
  h.env.EMAIL_MANUEL_ACTIF = "true";
  h.lire.mockReset().mockResolvedValue(null);
});

describe("actions du composeur", () => {
  it("sans session : refus, aucune lecture de la base", async () => {
    h.session = null;
    expect(
      await ouvrirComposeurAction({ clientId: CLIENT, cleIdempotence: "cle-0123456789abcdef" }),
    ).toMatchObject({ ok: false });
    expect(
      await apercuAction({
        emailManuelId: EMAIL,
        adresseId: EMAIL,
        objet: "x",
        corpsSource: "y",
        tutoiement: false,
      }),
    ).toMatchObject({ ok: false });
    expect(await envoyerAction({ emailManuelId: EMAIL, empreinte: "x" })).toMatchObject({
      ok: false,
    });
    expect(h.lire).not.toHaveBeenCalled();
  });
  it("sans l'acte `ecrire_email_manuel` (rôle éditeur) : refus lisible, aucune lecture", async () => {
    h.session = {
      user: { id: "00000000-0000-4000-8000-0000000000a1", role: "editor", name: "Éditeur" },
    };
    const r = await ouvrirComposeurAction({
      clientId: CLIENT,
      cleIdempotence: "cle-0123456789abcdef",
    });
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/pas le droit/) });
    expect(await envoyerAction({ emailManuelId: EMAIL, empreinte: "x" })).toMatchObject({
      ok: false,
    });
    expect(h.lire).not.toHaveBeenCalled();
  });
  it("interrupteur éteint : refus pour les trois gestes, aucune lecture", async () => {
    h.env.EMAIL_MANUEL_ACTIF = "false";
    expect(
      await ouvrirComposeurAction({ clientId: CLIENT, cleIdempotence: "cle-0123456789abcdef" }),
    ).toMatchObject({ ok: false, message: expect.stringMatching(/pas encore en service/) });
    expect(
      await apercuAction({
        emailManuelId: EMAIL,
        adresseId: EMAIL,
        objet: "x",
        corpsSource: "y",
        tutoiement: false,
      }),
    ).toMatchObject({ ok: false });
    expect(await envoyerAction({ emailManuelId: EMAIL, empreinte: "x" })).toMatchObject({
      ok: false,
    });
    expect(h.lire).not.toHaveBeenCalled();
  });
  it("le fichier « use server » n'exporte que des fonctions asynchrones, jamais un type", () => {
    const src = readFileSync(
      path.join(process.cwd(), "src/features/email-manuel/actions.ts"),
      "utf8",
    );
    expect(src.trimStart().startsWith('"use server"')).toBe(true);
    expect(src).not.toMatch(/export\s+(type|interface|const|let|enum)\b/);
    expect(src).not.toMatch(/export\s+\{[^}]*\btype\b/);
    for (const m of src.matchAll(/^export\s+(\w+)/gm)) expect(m[1]).toBe("async");
  });
});
