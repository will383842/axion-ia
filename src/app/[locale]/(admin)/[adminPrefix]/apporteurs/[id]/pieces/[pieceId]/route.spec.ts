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
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/server/auth/habilitations", () => ({ peutVoirPhotoApporteur: () => d.droitPhoto }));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  lireOctetsPiece: async () => d.piece,
}));
vi.mock("@/server/careers/clamav", () => ({ analyserOctets: async () => ({ issue: "sain" }) }));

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
  d.session = { user: { id: "u1", role: "admin" } };
  d.droitPhoto = false;
  d.piece = null;
});

describe("GET apporteurs/[id]/pieces/[pieceId]", () => {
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
});
