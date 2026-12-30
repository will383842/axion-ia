// @vitest-environment node

/**
 * Pièces d'apporteur servies par la console : la PHOTO exige en plus le droit photo de la fiche
 * (`peutVoirPhotoApporteur`) ; les autres types (RIB…) restent servis comme avant.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  session: null as unknown,
  piece: null as unknown,
  droitPhoto: false,
  verdict: { issue: "sain" } as { issue: string; raison?: string },
  marques: [] as Array<{ targetId: string; action: string }>,
  log: vi.fn(),
  signaler: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/server/auth/habilitations", async (orig) => ({
  ...(await orig<typeof import("@/server/auth/habilitations")>()),
  peutVoirPhotoApporteur: () => d.droitPhoto,
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  lireOctetsPiece: async () => d.piece,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { activityLog: { create: d.log, findMany: async () => d.marques } },
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: d.signaler }));
vi.mock("@/server/careers/clamav", () => ({ analyserOctets: async () => d.verdict }));

import { GET } from "./route";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const PIECE = "7a2a7a2a-7a2a-4a2a-8a2a-7a2a7a2a7a2a";
const ctx = () => ({
  params: Promise.resolve({ locale: "fr", adminPrefix: "gestion", id: ID, pieceId: PIECE }),
});
const pieceDe = (type: string, typeMime: string) => ({
  type,
  typeMime,
  nomFichier: "fichier",
  octets: Buffer.from("octets"),
});

beforeEach(() => {
  d.log.mockReset();
  d.log.mockResolvedValue({});
  d.signaler.mockReset();
  d.session = { user: { id: "u1", role: "admin" } };
  d.droitPhoto = false;
  d.piece = null;
  d.verdict = { issue: "sain" };
  d.marques = [];
});

describe("GET apporteurs/[id]/pieces/[pieceId]", () => {
  it.each(["responsable_qualite", "secretaire"])(
    "%s ouvre une pièce : servie et tracée avec son rôle",
    async (role) => {
      d.session = { user: { id: ID, role } };
      d.piece = pieceDe("rib", "application/pdf");
      const r = await GET(new Request("https://exemple.test"), ctx());
      expect(r.status).toBe(200);
      expect(d.log.mock.calls[0]![0].data).toMatchObject({
        action: "apporteur_reseau.piece_ouverte",
        changes: { type: "rib", role },
      });
    },
  );

  it("photo sans le droit photo : 403", async () => {
    d.piece = pieceDe("photo", "image/jpeg");
    const r = await GET(new Request("https://exemple.test"), ctx());
    expect(r.status).toBe(403);
    expect(await r.text()).toBe("Réservé aux administrateurs.");
  });

  it("photo avec le droit photo : servie", async () => {
    d.droitPhoto = true;
    d.piece = pieceDe("photo", "image/jpeg");
    const r = await GET(new Request("https://exemple.test"), ctx());
    expect(r.status).toBe(200);
  });

  it("RIB sans le droit photo : servi comme avant", async () => {
    d.piece = pieceDe("rib", "application/pdf");
    const r = await GET(new Request("https://exemple.test"), ctx());
    expect(r.status).toBe(200);
  });

  it("trace l'ouverture (pièce et type seulement, aucun nom de fichier)", async () => {
    d.session = { user: { id: ID, role: "admin" } };
    d.piece = pieceDe("rib", "application/pdf");
    const r = await GET(new Request("https://exemple.test"), ctx());
    expect(r.status).toBe(200);
    const data = d.log.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      adminUserId: ID,
      action: "apporteur_reseau.piece_ouverte",
      targetId: ID,
      changes: { pieceId: PIECE, type: "rib", role: "admin" },
    });
    expect(JSON.stringify(data)).not.toContain("fichier");
  });

  it("identifiants en MAJUSCULES : la trace les enregistre en minuscules", async () => {
    d.piece = pieceDe("rib", "application/pdf");
    const r = await GET(new Request("https://exemple.test"), {
      params: Promise.resolve({
        locale: "fr",
        adminPrefix: "gestion",
        id: ID.toUpperCase(),
        pieceId: PIECE.toUpperCase(),
      }),
    });
    expect(r.status).toBe(200);
    const data = d.log.mock.calls[0]![0].data;
    expect(data.targetId).toBe(ID);
    expect(data.changes.pieceId).toBe(PIECE);
  });

  it("l'échec du journal n'empêche pas l'ouverture", async () => {
    d.log.mockRejectedValue(new Error("base indisponible"));
    d.piece = pieceDe("rib", "application/pdf");
    const r = await GET(new Request("https://exemple.test"), ctx());
    expect(r.status).toBe(200);
    expect(d.signaler).toHaveBeenCalled();
  });

  it("pièce refusée (403) : aucune trace", async () => {
    d.piece = pieceDe("photo", "image/jpeg");
    await GET(new Request("https://exemple.test"), ctx());
    expect(d.log).not.toHaveBeenCalled();
  });
});

describe("pièce « à contrôler »", () => {
  it("antivirus muet : 503, rien n'est servi ni tracé", async () => {
    d.piece = pieceDe("rib", "application/pdf");
    d.marques = [{ targetId: PIECE, action: "securite.fichier.a_controler" }];
    d.verdict = { issue: "indisponible", raison: "délai" };
    const r = await GET(new Request("https://exemple.test"), ctx());
    expect(r.status).toBe(503);
    expect(d.log).not.toHaveBeenCalled();
  });

  it("trop grosse pour l'antivirus : 409, demander un fichier plus léger", async () => {
    d.piece = pieceDe("rib", "application/pdf");
    d.marques = [{ targetId: PIECE, action: "securite.fichier.controle_trop_gros" }];
    d.verdict = { issue: "indisponible", raison: "INSTREAM size limit exceeded. ERROR" };
    const r = await GET(new Request("https://exemple.test"), ctx());
    expect(r.status).toBe(409);
    expect(await r.text()).toMatch(/plus léger/);
  });
});
