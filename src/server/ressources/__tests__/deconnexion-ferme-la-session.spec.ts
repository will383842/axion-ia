/**
 * « Se déconnecter » de l'espace ressources ferme la session côté serveur : une copie du cookie
 * n'est plus acceptée, les autres sessions de la personne restent ouvertes.
 * Fausse base en mémoire qui applique vraiment les filtres.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

interface Ligne {
  id: string;
  recipientId: string;
  tokenHash: string;
  usedAt: Date | null;
  expiresAt: Date;
}

const h = vi.hoisted(() => ({
  lignes: [] as unknown[],
  cookie: null as string | null,
  panne: false,
  effacer: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const lignes = () => h.lignes as Ligne[];
  return {
    prisma: {
      documentRecipient: {
        findUnique: async (args: {
          where: { id: string };
          select: { ressourcesMagicLinks?: { where: { tokenHash: string } } };
        }) => {
          const id = args.where.id;
          const filtre = args.select.ressourcesMagicLinks;
          const fiche = {
            id,
            email: "camille@exemple.test",
            nom: "Camille",
            role: "formateur",
            famille: null,
            interventionSlug: null,
            actif: true,
          };
          // Comme Prisma : la relation n'est rendue que si elle est demandée.
          if (!filtre) return fiche;
          const trouvees = lignes().filter(
            (l) => l.recipientId === id && l.tokenHash === filtre.where.tokenHash,
          );
          return { ...fiche, ressourcesMagicLinks: trouvees.slice(0, 1) };
        },
      },
      ressourcesMagicLink: {
        upsert: async (args: { where: { tokenHash: string }; create: Omit<Ligne, "id"> }) => {
          if (h.panne) throw new Error("base indisponible");
          if (!lignes().some((l) => l.tokenHash === args.where.tokenHash)) {
            h.lignes.push({ id: `l${h.lignes.length}`, ...args.create });
          }
        },
        create: async (args: { data: Omit<Ligne, "id" | "usedAt"> }) => {
          h.lignes.push({ id: `l${h.lignes.length}`, usedAt: null, ...args.data });
        },
        // Applique le filtre de la purge : propriétaire, puis `expiresAt` ou `OR`.
        deleteMany: async (args: {
          where: {
            recipientId: string;
            expiresAt?: { lt: Date };
            OR?: { usedAt?: unknown; expiresAt?: { lt: Date } }[];
          };
        }) => {
          const w = args.where;
          h.lignes = lignes().filter((l) => {
            if (l.recipientId !== w.recipientId) return true;
            const clauses: { usedAt?: unknown; expiresAt?: { lt: Date } | undefined }[] = w.OR ?? [
              { expiresAt: w.expiresAt },
            ];
            return !clauses.some((c) =>
              c.usedAt ? l.usedAt !== null : !!c.expiresAt && l.expiresAt < c.expiresAt.lt,
            );
          });
        },
      },
    },
  };
});
vi.mock("@/server/ressources/cookie", () => ({
  getRessourcesToken: async () => h.cookie,
  clearRessourcesCookie: h.effacer,
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { signFormateurSession, verifyFormateurSession } from "@/lib/formateur-session";
import { logoutRessourcesAction } from "@/server/actions/ressources/auth.actions";
import { getRecipientSession } from "../guard";
import { createRessourcesMagicLink } from "../magic-link";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const lignes = () => h.lignes as Ligne[];
const ouvrir = (ttl?: number) => signFormateurSession("sujet-1", "ressources", ttl);

beforeAll(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-0123456789abcdef0123456789";
});

beforeEach(() => {
  vi.clearAllMocks();
  h.lignes = [];
  h.cookie = null;
  h.panne = false;
});

describe("déconnexion de l'espace ressources", () => {
  it("écrit une ligne de fermeture qui ne peut pas servir de lien", async () => {
    h.cookie = await ouvrir();
    await logoutRessourcesAction();
    expect(lignes()).toHaveLength(1);
    expect(lignes()[0]!.usedAt).not.toBeNull();
    expect(lignes()[0]!.recipientId).toBe("sujet-1");
    expect(h.effacer).toHaveBeenCalledTimes(1);
  });

  it("la copie du cookie est refusée, une autre session de la même personne reste ouverte", async () => {
    const copie = await ouvrir();
    const autre = await ouvrir(3600);
    h.cookie = copie;
    expect(await getRecipientSession()).not.toBeNull();
    await logoutRessourcesAction();
    h.cookie = copie;
    expect(await getRecipientSession()).toBeNull();
    h.cookie = autre;
    expect(await getRecipientSession()).not.toBeNull();
  });

  it("une autre écriture de la même signature est refusée aussi", async () => {
    const jeton = await ouvrir();
    h.cookie = jeton;
    await logoutRessourcesAction();
    let variante: string | null = null;
    for (const c of ALPHABET) {
      const essai = jeton.slice(0, -1) + c;
      if (essai !== jeton && (await verifyFormateurSession(essai, "ressources")).ok) {
        variante = essai;
        break;
      }
    }
    expect(variante).not.toBeNull();
    h.cookie = variante;
    expect(await getRecipientSession()).toBeNull();
  });

  it("demander un nouveau lien ne rouvre pas la session fermée", async () => {
    const copie = await ouvrir();
    h.cookie = copie;
    await logoutRessourcesAction();
    await createRessourcesMagicLink("sujet-1");
    h.cookie = copie;
    expect(await getRecipientSession()).toBeNull();
  });

  it("jeton faux ou de l'autre espace : rien d'écrit", async () => {
    for (const jeton of ["faux.jeton", await signFormateurSession("sujet-1", "formateur")]) {
      h.cookie = jeton;
      await logoutRessourcesAction();
    }
    expect(lignes()).toHaveLength(0);
    expect(h.effacer).toHaveBeenCalledTimes(2);
  });

  it("panne de base : le cookie est quand même effacé", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    h.panne = true;
    h.cookie = await ouvrir();
    await logoutRessourcesAction();
    expect(h.effacer).toHaveBeenCalledTimes(1);
    expect(journal).toHaveBeenCalled();
    expect(JSON.stringify(journal.mock.calls)).not.toContain(h.cookie);
    journal.mockRestore();
  });
});
