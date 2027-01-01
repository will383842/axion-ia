/**
 * « Le lien est-il encore utilisable ? » (page affichée à l'ouverture du lien) : lecture seule.
 * Vrai module, fausse base en mémoire qui applique vraiment les filtres.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

interface Ligne {
  id: string;
  recipientId: string;
  tokenHash: string;
  usedAt: Date | null;
  expiresAt: Date;
}

const h = vi.hoisted(() => ({ lignes: [] as unknown[], ecritures: 0 }));

vi.mock("@/lib/prisma", () => {
  const lignes = () => h.lignes as Ligne[];
  type Filtre = { tokenHash: string; usedAt?: null; expiresAt?: { gt: Date } };
  const garder = (w: Filtre) => (l: Ligne) =>
    l.tokenHash === w.tokenHash &&
    (w.usedAt === undefined || l.usedAt === w.usedAt) &&
    (w.expiresAt === undefined || l.expiresAt > w.expiresAt.gt);
  return {
    prisma: {
      ressourcesMagicLink: {
        deleteMany: async () => {},
        create: async (args: { data: Omit<Ligne, "id" | "usedAt"> }) => {
          h.lignes.push({ id: `l${h.lignes.length}`, usedAt: null, ...args.data });
        },
        findFirst: async (args: { where: Filtre }) => lignes().find(garder(args.where)) ?? null,
        updateMany: async (args: { where: Filtre; data: Partial<Ligne> }) => {
          h.ecritures++;
          const vues = lignes().filter(garder(args.where));
          for (const l of vues) Object.assign(l, args.data);
          return { count: vues.length };
        },
      },
    },
  };
});

import { signMagicToken } from "@/lib/magic-token";
import {
  consumeRessourcesMagicLink,
  createRessourcesMagicLink,
  ressourcesMagicLinkUtilisable,
} from "@/server/ressources/magic-link";

const lignes = () => h.lignes as Ligne[];

beforeAll(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-0123456789abcdef0123456789";
});

beforeEach(() => {
  h.lignes = [];
  h.ecritures = 0;
});

describe("ressourcesMagicLinkUtilisable", () => {
  it("lien valable, appelé deux fois : vrai, rien n'est écrit", async () => {
    const jeton = await createRessourcesMagicLink("sujet-1");
    expect(await ressourcesMagicLinkUtilisable(jeton)).toBe(true);
    expect(await ressourcesMagicLinkUtilisable(jeton)).toBe(true);
    expect(h.ecritures).toBe(0);
    expect(lignes()[0]!.usedAt).toBeNull();
  });

  it("après consommation : faux", async () => {
    const jeton = await createRessourcesMagicLink("sujet-1");
    expect(await consumeRessourcesMagicLink(jeton)).toBe("sujet-1");
    expect(await ressourcesMagicLinkUtilisable(jeton)).toBe(false);
  });

  it("lien expiré en base : faux", async () => {
    const jeton = await createRessourcesMagicLink("sujet-1");
    lignes()[0]!.expiresAt = new Date(Date.now() - 1000);
    expect(await ressourcesMagicLinkUtilisable(jeton)).toBe(false);
  });

  it("lien d'une autre portée, même enregistré : faux", async () => {
    const jeton = await signMagicToken({ scope: "formateur_login", resourceId: "sujet-1" });
    const empreinte = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jeton));
    lignes().push({
      id: "autre",
      recipientId: "sujet-1",
      tokenHash: Buffer.from(empreinte).toString("hex"),
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    expect(await ressourcesMagicLinkUtilisable(jeton)).toBe(false);
  });
});
