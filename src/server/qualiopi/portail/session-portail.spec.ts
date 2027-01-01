/**
 * Sessions du portail stagiaire (REFONTE-524) — table `portail_acces` simulée en mémoire, mais qui applique
 * vraiment les filtres : les vraies `verifierToken` et `revoquerAcces` tournent dessus.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = {
  id: string;
  traineeId: string;
  tokenHash: string;
  expiresAt: Date;
  revoked: boolean;
  lastUsedAt: Date | null;
};
type Filtre = { id?: string; tokenHash?: string; traineeId?: string; revoked?: boolean };

const base = vi.hoisted(() => ({
  lignes: [] as unknown[],
  apresCreation: null as null | (() => void),
  pannes: 0,
}));

vi.mock("@/lib/prisma", () => {
  const lignes = () => base.lignes as Ligne[];
  const filtrer = (w: Filtre) =>
    lignes().filter((l) => (Object.keys(w) as (keyof Filtre)[]).every((k) => l[k] === w[k]));
  return {
    prisma: {
      portailAcces: {
        findUnique: async ({ where }: { where: Filtre }) => {
          const l = filtrer(where)[0];
          return l ? { ...l } : null;
        },
        create: async ({ data }: { data: Partial<Ligne> }) => {
          const l = {
            id: `a${lignes().length + 1}`,
            revoked: false,
            lastUsedAt: null,
            ...data,
          } as Ligne;
          lignes().push(l);
          base.apresCreation?.();
          return { id: l.id, expiresAt: l.expiresAt };
        },
        update: async ({ where, data }: { where: Filtre; data: Partial<Ligne> }) =>
          Object.assign(filtrer(where)[0] as Ligne, data),
        updateMany: async ({ where, data }: { where: Filtre; data: Partial<Ligne> }) => {
          if (base.pannes > 0) {
            base.pannes -= 1;
            throw new Error("panne");
          }
          const vues = filtrer(where);
          vues.forEach((l) => Object.assign(l, data));
          return { count: vues.length };
        },
      },
    },
  };
});

import { hacherToken } from "@/server/qualiopi/tokens/hacher-token";
import { creerAcces, revoquerAcces, verifierToken } from "./portail-service";
import {
  PREFIXE_SESSION,
  clePortail,
  estJetonDeSession,
  fermerSessionPortail,
  ouvrirSessionPortail,
} from "./session-portail";

const JOUR = 24 * 60 * 60 * 1000;
const lignes = () => base.lignes as Ligne[];

async function lienEtSession(jours = 90) {
  const lien = await creerAcces("t1", jours);
  const session = await ouvrirSessionPortail(lien.token);
  if (!session) throw new Error("session attendue");
  return { lien, session };
}

beforeEach(() => {
  base.lignes = [];
  base.apresCreation = null;
  base.pannes = 0;
});

describe("sessions du portail stagiaire", () => {
  it("le jeton de session est distinct du lien, et sa clé ne peut pas être celle d'un lien", async () => {
    const { lien, session } = await lienEtSession();

    expect(estJetonDeSession(session.jeton)).toBe(true);
    expect(session.jeton).not.toBe(lien.token);
    const cle = clePortail(session.jeton);
    expect(cle).toHaveLength(64);
    expect(cle.startsWith(PREFIXE_SESSION)).toBe(true);
    expect(cle).not.toBe(hacherToken(session.jeton));
    expect(clePortail(lien.token)).toBe(hacherToken(lien.token));
    // Aucun jeton en clair en base.
    const stocke = JSON.stringify(lignes());
    expect(stocke).not.toContain(session.jeton);
    expect(stocke).not.toContain(session.jeton.slice(2));
    expect(stocke).not.toContain(lien.token);
  });

  it("la session vit 30 jours au plus", async () => {
    const avant = Date.now();
    const { session } = await lienEtSession(90);
    expect(session.expiresAt.getTime()).toBeGreaterThanOrEqual(avant + 30 * JOUR);
    expect(session.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 30 * JOUR);
  });

  it("la session ne dépasse jamais le lien", async () => {
    const { lien, session } = await lienEtSession(7);
    expect(session.expiresAt.getTime()).toBe(lien.expiresAt.getTime());
  });

  it("aucune session à partir d'un lien inconnu, expiré, révoqué ou d'un jeton de session", async () => {
    const { session } = await lienEtSession();
    const expire = await creerAcces("t1", -1);
    const revoque = await creerAcces("t1");
    (lignes().at(-1) as Ligne).revoked = true;
    const avant = lignes().length;

    for (const jeton of ["0".repeat(64), expire.token, revoque.token, session.jeton]) {
      expect(await ouvrirSessionPortail(jeton)).toBeNull();
    }
    expect(lignes()).toHaveLength(avant);
  });

  it("« Quitter » : la copie du cookie est refusée, le lien ouvre toujours, l'autre appareil reste ouvert", async () => {
    const { lien, session } = await lienEtSession();
    const autre = await ouvrirSessionPortail(lien.token);

    await fermerSessionPortail(session.jeton);

    expect(await verifierToken(session.jeton)).toBeNull();
    expect(await verifierToken(lien.token)).toEqual({ traineeId: "t1" });
    expect(await ouvrirSessionPortail(lien.token)).not.toBeNull();
    expect(await verifierToken(autre!.jeton)).toEqual({ traineeId: "t1" });
  });

  it("ancien cookie (jeton du lien) : encore accepté, et « Quitter » n'écrit rien", async () => {
    const lien = await creerAcces("t1");
    expect(await verifierToken(lien.token)).toEqual({ traineeId: "t1" });
    const avant = structuredClone(lignes());

    await fermerSessionPortail(lien.token);

    expect(lignes()).toEqual(avant);
    expect(await verifierToken(lien.token)).toEqual({ traineeId: "t1" });
  });

  it("« Révoquer l'accès » ferme le lien ET les sessions", async () => {
    const { lien, session } = await lienEtSession();

    await revoquerAcces(lien.id);

    expect(await verifierToken(lien.token)).toBeNull();
    expect(await verifierToken(session.jeton)).toBeNull();
  });

  it("lien révoqué entre la lecture et la relecture : aucune session vivante", async () => {
    const lien = await creerAcces("t1");
    base.apresCreation = () => {
      (lignes()[0] as Ligne).revoked = true;
    };

    expect(await ouvrirSessionPortail(lien.token)).toBeNull();
    expect(lignes().filter((l) => !l.revoked)).toHaveLength(0);
  });

  it("une panne de base à la fermeture ne lève pas, et le journal ne porte pas le jeton", async () => {
    const { session } = await lienEtSession();
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    base.pannes = 1;

    await expect(fermerSessionPortail(session.jeton)).resolves.toBeUndefined();

    expect(journal).toHaveBeenCalledOnce();
    expect(JSON.stringify(journal.mock.calls)).not.toContain(session.jeton);
    journal.mockRestore();
  });
});

describe("console, fiche session : « Accès actif » ne montre jamais une session", () => {
  it("la lecture des accès écarte les sessions", () => {
    const page = readFileSync(
      "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/sessions/[id]/page.tsx",
      "utf8",
    );
    expect(page).toContain("where: { revoked: false, ...SANS_SESSIONS }");
  });
});
