// La marque « à contrôler » : rien n'est ouvert, transmis ni utilisé sans verdict sain.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  lignes: [] as Array<{
    action: string;
    targetType: string;
    targetId: string;
    createdAt: Date;
  }>,
  analyser: vi.fn(),
  envoyer: vi.fn(async () => true),
  poser: vi.fn(async () => true),
  contenus: new Map<string, Uint8Array>(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: async () => {
      const closes = new Set(
        m.lignes
          .filter((l) => l.action !== "securite.fichier.a_controler")
          .map((l) => `${l.targetType}:${l.targetId}`),
      );
      return m.lignes.filter(
        (l) =>
          l.action === "securite.fichier.a_controler" &&
          !closes.has(`${l.targetType}:${l.targetId}`),
      );
    },
    activityLog: {
      create: async ({ data }: { data: Record<string, string> }) => {
        m.lignes.push({ ...(data as never as (typeof m.lignes)[0]), createdAt: new Date() });
      },
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        const w = where as {
          action: string | { in: string[] };
          targetType?: string;
          targetId?: { in: string[] };
        };
        return m.lignes.filter(
          (l) =>
            (typeof w.action === "string"
              ? l.action === w.action
              : w.action.in.includes(l.action)) &&
            (!w.targetType || l.targetType === w.targetType) &&
            (!w.targetId || w.targetId.in.includes(l.targetId)),
        );
      },
    },
    pieceApporteurContenu: {
      findUnique: async ({ where }: { where: { pieceId: string } }) => {
        const octets = m.contenus.get(where.pieceId);
        return octets ? { octets } : null;
      },
    },
  },
}));
vi.mock("@/server/careers/clamav", () => ({
  analyserOctets: (...a: unknown[]) => m.analyser(...a),
}));
vi.mock("@/server/securite/alertes", () => ({ actives: () => true, envoyer: m.envoyer }));
vi.mock("@/server/securite/compteurs", () => ({ poserUneFois: m.poser, raccourcir: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/pieces-chiffrement", () => ({
  lireContenuPiece: (o: Uint8Array) => o,
}));
vi.mock("@/lib/r2-storage", () => ({ getObjectBufferR2: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ dechiffrerOctetsPii: (b: Buffer) => b }));

import {
  etatControle,
  marquerAControler,
  messageControle,
  noterVerdict,
  prevenirFichierAControler,
  verifierAvantUsage,
} from "../fichiers-a-controler";
import { reprendreFichiersAControler } from "../reprise-fichiers-a-controler";
import { prisma } from "@/lib/prisma";

const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const octets = new Uint8Array([1]);
const lire = async () => octets;
const marquer = (id = ID) => marquerAControler(prisma, "PieceApporteur", id);

beforeEach(() => {
  vi.clearAllMocks();
  m.lignes.length = 0;
  m.contenus.clear();
  m.analyser.mockResolvedValue({ issue: "sain" });
  m.poser.mockResolvedValue(true);
});

describe("marque « à contrôler »", () => {
  it("un fichier jamais marqué s'ouvre sans analyse", async () => {
    expect(await verifierAvantUsage("PieceApporteur", ID, lire)).toBe("ok");
    expect(m.analyser).not.toHaveBeenCalled();
  });

  it("antivirus toujours muet : rien ne s'ouvre, la marque reste", async () => {
    await marquer();
    m.analyser.mockResolvedValue({ issue: "indisponible", raison: "délai" });
    expect(await verifierAvantUsage("PieceApporteur", ID, lire)).toBe("muet");
    expect(await etatControle("PieceApporteur", ID)).toBe("a_controler");
  });

  it("verdict sain : la marque se retire seule", async () => {
    await marquer();
    expect(await verifierAvantUsage("PieceApporteur", ID, lire)).toBe("ok");
    expect(await etatControle("PieceApporteur", ID)).toBe("sain");
    expect(await verifierAvantUsage("PieceApporteur", ID, lire)).toBe("ok");
    expect(m.analyser).toHaveBeenCalledTimes(1);
  });

  it("infecté à la reprise : bloqué pour toujours, l'équipe prévenue par le circuit", async () => {
    await marquer();
    m.analyser.mockResolvedValue({ issue: "infecte", signature: "Eicar" });
    expect(await verifierAvantUsage("PieceApporteur", ID, lire)).toBe("infecte");
    expect(m.analyser.mock.calls[0]![2]).toMatchObject({ conserve: true });
    expect(await noterVerdict("PieceApporteur", ID, { issue: "sain" })).toBe("infecte");
    expect(await etatControle("PieceApporteur", ID)).toBe("infecte");
  });

  it("trop gros pour l'antivirus : noté une fois, plus jamais analysé, toujours bloqué", async () => {
    await marquer();
    m.contenus.set(ID, octets);
    m.analyser.mockResolvedValue({
      issue: "indisponible",
      raison: "INSTREAM size limit exceeded. ERROR",
    });
    expect(await verifierAvantUsage("PieceApporteur", ID, lire)).toBe("trop_gros");
    expect(await etatControle("PieceApporteur", ID)).toBe("trop_gros");
    expect(await verifierAvantUsage("PieceApporteur", ID, lire)).toBe("trop_gros");
    expect(await reprendreFichiersAControler()).toEqual({ sains: 0, infectes: 0, muets: 0 });
    expect(m.analyser).toHaveBeenCalledTimes(1);
    expect(messageControle("trop_gros")).toMatch(/plus léger/);
  });

  it("le verdict infecté d'un fichier gardé nomme le dossier", async () => {
    await marquer();
    await verifierAvantUsage("PieceApporteur", ID, lire);
    expect(m.analyser.mock.calls[0]![2]).toMatchObject({
      conserve: true,
      dossier: { type: "PieceApporteur", id: ID },
      nommerDossier: true,
    });
  });

  it("contenu introuvable ou antivirus qui lève : pas de verdict", async () => {
    await marquer();
    expect(await verifierAvantUsage("PieceApporteur", ID, async () => null)).toBe("muet");
    m.analyser.mockRejectedValue(new Error("socket"));
    expect(await verifierAvantUsage("PieceApporteur", ID, lire)).toBe("muet");
  });

  it("l'équipe est prévenue une fois, sans rafale", async () => {
    m.poser.mockResolvedValueOnce(true).mockResolvedValue(false);
    for (let i = 0; i < 5; i++) await prevenirFichierAControler("PieceApporteur");
    expect(m.envoyer).toHaveBeenCalledTimes(1);
  });
});

describe("reprise automatique", () => {
  it("retire la marque des fichiers sains et laisse les autres", async () => {
    await marquer(ID);
    await marquer(ID2);
    m.contenus.set(ID, octets);
    expect(await reprendreFichiersAControler()).toEqual({ sains: 1, infectes: 0, muets: 1 });
    expect(await etatControle("PieceApporteur", ID)).toBe("sain");
    expect(await etatControle("PieceApporteur", ID2)).toBe("a_controler");
    // Rien n'est retiré du journal.
    expect(m.lignes.filter((l) => l.action === "securite.fichier.a_controler")).toHaveLength(2);
  });

  it("des fichiers effacés ne font pas abandonner les autres", async () => {
    const absents = ["3", "4", "5", "6", "7"].map(
      (n) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`,
    );
    for (const id of [...absents, ID]) await marquer(id);
    m.contenus.set(ID, octets);
    expect(await reprendreFichiersAControler()).toMatchObject({ sains: 1 });
  });
});
