// @vitest-environment node

/**
 * Parcours E1 — le worker de l'e-mail écrit à la main. Base, relais et Redis SIMULÉS.
 *
 * Verrouillé : seul un e-mail « en_file » part ; le HTML envoyé est le rendu FIGÉ de l'aperçu ;
 * jamais `marketing: true` ; l'opposition est relue AU DÉPART, échange en cours ou non (verdict appelé
 * avec `sollicitation`, `auDepart`) et retient sans envoyer ; une pièce retirée avant l'envoi ne
 * part pas ; une issue incertaine n'est jamais rejouée ; un job rejoué après l'envoi ne renvoie pas.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const h = vi.hoisted(() => ({
  ligne: null as Record<string, any> | null, // eslint-disable-line @typescript-eslint/no-explicit-any
  pieces: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  envoyer: vi.fn(),
  verdict: vi.fn(),
  resoudre: vi.fn(),
  redis: { get: vi.fn(), set: vi.fn() },
}));

vi.mock("@/lib/email/client", () => ({ sendEmail: h.envoyer }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (s: string) => s.replace(/^chiffre:/, ""),
  isDecryptedEmailUsable: (s: string) => /@/.test(s),
}));
vi.mock("@/lib/redis", () => ({ redis: h.redis }));
vi.mock("@/server/email/opposition-jeton", () => ({ jetonOpposition: () => "op1.jeton" }));
vi.mock("@/server/email/pieces-jointes", () => ({ resoudrePiecesJointes: h.resoudre }));
vi.mock("@/server/email/verdict-envoi", () => ({ verdictAvantEnvoi: h.verdict }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailManuel: {
      findUnique: async () => h.ligne,
      updateMany: async ({ where, data }: { where: Ligne; data: Ligne }) => {
        if (
          !h.ligne ||
          h.ligne["id"] !== where["id"] ||
          (where["statut"] && h.ligne["statut"] !== where["statut"])
        )
          return { count: 0 };
        Object.assign(h.ligne, data);
        return { count: 1 };
      },
    },
    emailManuelPieceJointe: {
      findMany: async ({ where }: { where: Ligne }) =>
        h.pieces.filter(
          (p) =>
            where["id"].in.includes(p["id"]) &&
            p["statut"] === where["statut"] &&
            p["antivirus"] === where["antivirus"],
        ),
    },
  },
}));

import { cleMarqueurEmailManuel, traiterEmailManuel } from "../email-manuel-worker";

const ID = "00000000-0000-4000-8000-000000000001";
const P1 = "00000000-0000-4000-8000-0000000001a1";
const P2 = "00000000-0000-4000-8000-0000000001a2";
const MAIL = "alice@exemple-fictif.fr";
const ctx = (essai = 1, essaisMax = 3, classe: "rien_parti" | "ambigu" = "rien_parti") => ({
  essai,
  essaisMax,
  classerEchec: () => classe,
});
const charge = { emailManuelId: ID, piecesIds: [] as string[] };

beforeEach(() => {
  h.ligne = {
    id: ID,
    statut: "en_file",
    destinataireChiffre: `chiffre:${MAIL}`,
    objet: "Suite à notre échange",
    corpsHtml: "<html>rendu figé de l'aperçu</html>",
    corpsTexte: "rendu figé",
    messageId: `<email-manuel-${ID}@axion-ia.com>`,
    expediteurNom: "Axion-IA",
    premierContact: false,
  };
  h.pieces = [];
  h.envoyer.mockReset().mockResolvedValue({ messageId: "id-relais-1" });
  h.verdict.mockReset().mockResolvedValue({ retenu: false });
  h.resoudre.mockReset().mockResolvedValue({ pieces: [], omises: [], empreintes: [] });
  h.redis.get.mockReset().mockResolvedValue(null);
  h.redis.set.mockReset().mockResolvedValue("OK");
});

describe("départ", () => {
  it("envoie le rendu figé tel quel, jamais en marketing, puis écrit « envoyé »", async () => {
    await traiterEmailManuel(charge, ctx());
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    const a = h.envoyer.mock.calls[0]![0] as Ligne;
    expect(a).toMatchObject({
      to: MAIL,
      subject: "Suite à notre échange",
      html: "<html>rendu figé de l'aperçu</html>",
      text: "rendu figé",
      marketing: false,
      messageId: `<email-manuel-${ID}@axion-ia.com>`,
      unsubscribeToken: "op1.jeton",
    });
    expect(h.ligne).toMatchObject({ statut: "envoye", idRelais: "id-relais-1", tentatives: 1 });
    expect(h.ligne!["envoyeLe"]).toBeInstanceOf(Date);
    expect(h.redis.set).toHaveBeenCalledWith(
      cleMarqueurEmailManuel(ID),
      "1",
      "EX",
      expect.any(Number),
    );
  });
  it("une ligne qui n'est pas « en_file » ne part pas (job rejoué, brouillon, déjà envoyée)", async () => {
    for (const statut of ["brouillon", "envoye", "retenu", "echec"]) {
      h.ligne!["statut"] = statut;
      await traiterEmailManuel(charge, ctx());
    }
    expect(h.envoyer).not.toHaveBeenCalled();
  });
  it("marqueur d'envoi déjà posé : l'état est réparé, rien n'est renvoyé", async () => {
    h.redis.get.mockResolvedValue("1");
    await traiterEmailManuel(charge, ctx());
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.ligne!["statut"]).toBe("envoye");
  });
  it("adresse effacée ou illisible : échec sans envoi", async () => {
    h.ligne!["destinataireChiffre"] = "chiffre:erased";
    await traiterEmailManuel(charge, ctx());
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.ligne!["statut"]).toBe("echec");
  });
});

describe("opposition relue AU DÉPART", () => {
  it("premier contact : le verdict est demandé avec sollicitation et auDepart ; retenu = rien n'est envoyé", async () => {
    h.ligne!["premierContact"] = true;
    h.verdict.mockResolvedValue({ retenu: true, motif: "oppose", depuis: null });
    const r = await traiterEmailManuel(charge, ctx());
    expect(h.verdict).toHaveBeenCalledWith(
      MAIL,
      expect.objectContaining({
        template: "email-manuel",
        marketing: false,
        sollicitation: true,
        auDepart: true,
      }),
    );
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(r).toEqual({ retenu: "retenu au départ : oppose" });
    expect(h.ligne!["statut"]).toBe("retenu");
  });
  it("échange en cours avec une personne opposée : retenu aussi (règle QD2)", async () => {
    h.ligne!["premierContact"] = false;
    h.verdict.mockResolvedValue({ retenu: true, motif: "oppose", depuis: null });
    const r = await traiterEmailManuel(charge, ctx());
    expect(h.verdict).toHaveBeenCalledWith(
      MAIL,
      expect.objectContaining({ sollicitation: true, auDepart: true }),
    );
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(r).toEqual({ retenu: "retenu au départ : oppose" });
    expect(h.ligne!["statut"]).toBe("retenu");
  });
  it("lecture impossible au départ : l'erreur remonte (le job réessaie), rien ne part", async () => {
    h.verdict.mockRejectedValue(new Error("base muette"));
    await expect(traiterEmailManuel(charge, ctx())).rejects.toThrow();
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.ligne!["statut"]).toBe("en_file");
  });
});

describe("pièces jointes", () => {
  const piece = (id: string, statut: string) => ({
    id,
    emailManuelId: ID,
    nomFichier: `${id}.pdf`,
    cleStockage: `emails-manuels/${ID}/${id}.pdf`,
    statut,
    antivirus: "sain",
    creeLe: new Date(),
  });
  it("une pièce retirée avant l'envoi ne part pas ; les autres sont résolues en mode strict", async () => {
    h.pieces = [piece(P1, "acceptee"), piece(P2, "refusee")];
    await traiterEmailManuel({ emailManuelId: ID, piecesIds: [P1, P2] }, ctx());
    const [liste] = h.resoudre.mock.calls[0] as [Array<Ligne>];
    expect(liste).toEqual([{ filename: `${P1}.pdf`, r2Key: `emails-manuels/${ID}/${P1}.pdf` }]);
    expect(liste.some((p) => p["facultative"] === true)).toBe(false);
  });
  it("pièce introuvable (R2) : essai non final → le job réessaie, rien n'est parti, le statut reste « en_file »", async () => {
    h.pieces = [piece(P1, "acceptee")];
    h.resoudre.mockRejectedValue(new Error("PJ introuvable"));
    await expect(
      traiterEmailManuel({ emailManuelId: ID, piecesIds: [P1] }, ctx(1, 3)),
    ).rejects.toThrow();
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.ligne!["statut"]).toBe("en_file");
  });
  it("pièce introuvable au dernier essai : échec écrit, sans envoi", async () => {
    h.pieces = [piece(P1, "acceptee")];
    h.resoudre.mockRejectedValue(new Error("PJ introuvable"));
    await traiterEmailManuel({ emailManuelId: ID, piecesIds: [P1] }, ctx(3, 3));
    expect(h.ligne!["statut"]).toBe("echec");
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});

describe("échecs du relais", () => {
  it("issue incertaine : échec écrit, jamais de nouvel essai (pas de doublon)", async () => {
    h.envoyer.mockRejectedValue(new Error("Unexpected socket close"));
    await expect(traiterEmailManuel(charge, ctx(1, 3, "ambigu"))).resolves.toBeUndefined();
    expect(h.ligne!["statut"]).toBe("echec");
    expect(h.ligne!["motif"]).toMatch(/issue incertaine/);
  });
  it("refus net du relais, essai non final : le job réessaie", async () => {
    h.envoyer.mockRejectedValue(new Error("550 refusé"));
    await expect(traiterEmailManuel(charge, ctx(1, 3))).rejects.toThrow();
    expect(h.ligne!["statut"]).toBe("en_file");
  });
  it("refus net au dernier essai : échec écrit", async () => {
    h.envoyer.mockRejectedValue(new Error("550 refusé"));
    await traiterEmailManuel(charge, ctx(3, 3));
    expect(h.ligne!["statut"]).toBe("echec");
  });
});

describe("garde de source", () => {
  it("le worker n'écrit jamais `marketing: true` et n'importe ni suppression.ts ni next-auth", () => {
    const src = readFileSync(
      path.join(process.cwd(), "src/server/queue/workers/email-manuel-worker.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/marketing:\s*true/);
    expect(src).not.toMatch(/from\s+["'][^"']*(suppression|next-auth|next\/headers)["']/);
    expect(src).not.toMatch(/\.delete(Many)?\(/);
  });
});
