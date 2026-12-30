/**
 * REFONTE-492 — programme annexé à une convention, lu par le jeton de signature.
 * La fausse base APPLIQUE les filtres : retirer un filtre de cloisonnement fait rougir.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const m = vi.hoisted(() => ({
  verif: vi.fn(),
  signer: vi.fn(),
  signatures: vi.fn(),
  lignes: [] as Record<string, unknown>[],
}));

function convient(ligne: Ligne, where: Ligne): boolean {
  return Object.entries(where).every(([cle, attendu]) => {
    if (cle === "OR") return (attendu as Ligne[]).some((w) => convient(ligne, w));
    if (attendu !== null && typeof attendu === "object" && "not" in (attendu as Ligne)) {
      return ligne[cle] !== (attendu as Ligne)["not"];
    }
    return ligne[cle] === attendu;
  });
}

/** Trie selon l'`orderBy` REÇU : sans lui, l'ordre reste celui de la base. */
function trier(lignes: Ligne[], orderBy: Record<string, "asc" | "desc">[] = []): Ligne[] {
  return [...lignes].sort((a, b) => {
    for (const regle of orderBy) {
      for (const [cle, sens] of Object.entries(regle)) {
        const ecart = Number(a[cle]) - Number(b[cle]);
        if (ecart !== 0) return sens === "asc" ? ecart : -ecart;
      }
    }
    return 0;
  });
}

vi.mock("@/server/qualiopi/documents/signature/token-document", () => ({
  verifierTokenDocument: (...a: unknown[]) => m.verif(...a),
}));
vi.mock("@/server/qualiopi/documents/signature/devis-signature-queries", () => ({
  lireDevisASigner: async () => ({ statutBloquant: null }),
}));
vi.mock("@/server/qualiopi/documents/signature/parties-requises", () => ({
  circuitPour: () => ({ libelleDefini: "la pièce" }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentGenere: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        m.lignes.find((l) => l["id"] === where.id) ?? null,
      findMany: async ({
        where,
        orderBy,
      }: {
        where: Ligne;
        orderBy?: Record<string, "asc" | "desc">[];
      }) =>
        trier(
          m.lignes.filter((l) => convient(l, where)),
          orderBy,
        ),
    },
    documentSignature: { count: (...a: unknown[]) => m.signatures(...a) },
  },
}));
vi.mock("@/lib/r2-storage", () => ({
  signedDocumentPdfUrl: (...a: unknown[]) => m.signer(...a),
}));

import { GET } from "./route";

const appeler = (locale = "fr") =>
  GET(new Request("http://x/") as never, {
    params: Promise.resolve({ locale, token: "t".repeat(40) }),
  });

const ligne = (id: string, over: Ligne = {}): Ligne => ({
  id,
  type: "programme",
  numero: id,
  pdfUrl: `documents/${id}.pdf`,
  createdAt: new Date("2026-01-10"),
  annuleeAt: null,
  remplaceeParNumero: null,
  sessionId: "s1",
  clientId: null,
  traineeId: null,
  estCopie: false,
  metadata: null,
  session: { clientId: "c1" },
  ...over,
});
const convention = (over: Ligne = {}) =>
  ligne("conv", { type: "convention", clientId: "c1", ...over });

const servi = () => (m.signer.mock.calls[0]?.[0] as { numero: string } | undefined)?.numero;

beforeEach(() => {
  vi.clearAllMocks();
  process.env["DATABASE_URL"] = "postgresql://u:p@db:5432/x";
  m.verif.mockResolvedValue({ ok: true, documentGenereId: "conv", partie: "client" });
  m.signer.mockResolvedValue("https://stockage.example/signe");
  m.signatures.mockResolvedValue(0);
  m.lignes = [convention(), ligne("prog")];
});

describe("GET programme d'une convention", () => {
  it.each(["convention", "convention_tripartite"])(
    "%s : 302, privé et jamais mis en cache",
    async (type) => {
      m.lignes = [convention({ type }), ligne("prog")];
      const r = await appeler();
      expect(r.status).toBe(302);
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect(r.headers.get("referrer-policy")).toBe("no-referrer");
      expect(servi()).toBe("prog");
    },
  );

  it.each(["expire", "revoque", "inconnu", "signature_invalide"])(
    "jeton refusé (%s) : 404 muet, rien n'est signé",
    async (raison) => {
      m.verif.mockResolvedValue({ ok: false, raison });
      const r = await appeler();
      expect(r.status).toBe(404);
      expect(await r.text()).toBe("");
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect(m.signer).not.toHaveBeenCalled();
    },
  );

  it.each(["devis", "contrat", "contrat_sous_traitance", "programme"])(
    "jeton d'une autre pièce (%s) : 404",
    async (type) => {
      m.lignes = [convention({ type, id: "conv" }), ligne("prog")];
      expect((await appeler()).status).toBe(404);
      expect(m.signer).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["convention annulée", { annuleeAt: new Date() }],
    ["convention sans PDF", { pdfUrl: "" }],
    ["convention remplacée, non signée", { remplaceeParNumero: "X" }],
    ["convention sans session", { sessionId: null }],
  ])("%s : 404", async (_n, over) => {
    m.lignes = [convention(over), ligne("prog")];
    expect((await appeler()).status).toBe(404);
    expect(m.signer).not.toHaveBeenCalled();
  });

  it("déjà signée (puis remplacée) : reste lisible par la partie qui a signé", async () => {
    m.lignes = [convention({ remplaceeParNumero: "X" }), ligne("prog")];
    m.signatures.mockResolvedValue(1);
    expect((await appeler()).status).toBe(302);
  });

  it.each([
    ["aucun programme", null],
    ["programme d'une autre session", { sessionId: "s2" }],
    ["programme au nom d'un autre client", { clientId: "c2" }],
    ["programme annulé", { annuleeAt: new Date() }],
    ["programme remplacé", { remplaceeParNumero: "X" }],
    ["programme sans fichier", { pdfUrl: null }],
    ["programme au nom d'un stagiaire", { traineeId: "st1" }],
    ["programme SPÉCIMEN", { metadata: { specimen: true } }],
  ])("%s : 404", async (_n, over) => {
    m.lignes = [convention(), ...(over === null ? [] : [ligne("prog", over)])];
    expect((await appeler()).status).toBe(404);
    expect(m.signer).not.toHaveBeenCalled();
  });

  it("l'original l'emporte sur un duplicata plus récent", async () => {
    m.lignes = [
      convention(),
      ligne("copie", { estCopie: true, createdAt: new Date("2026-02-01") }),
      ligne("original"),
    ];
    await appeler();
    expect(servi()).toBe("original");
  });

  it("deux originaux : le plus récent gagne", async () => {
    m.lignes = [
      convention(),
      ligne("ancien"),
      ligne("recent", { createdAt: new Date("2026-02-01") }),
    ];
    await appeler();
    expect(servi()).toBe("recent");
  });

  it("programme au nom du client de la convention : 302", async () => {
    m.lignes = [convention({ clientId: "c1" }), ligne("prog", { clientId: "c1" })];
    expect((await appeler()).status).toBe(302);
    expect(servi()).toBe("prog");
  });

  it("convention sans client : repli sur le client de la session, 302", async () => {
    m.lignes = [convention({ clientId: null }), ligne("prog", { clientId: "c1" })];
    expect((await appeler()).status).toBe(302);
    expect(servi()).toBe("prog");
  });

  it("stockage indisponible ou erreur : 404 sans fuite", async () => {
    m.signer.mockResolvedValueOnce(null);
    expect((await appeler()).status).toBe(404);
    m.signer.mockRejectedValueOnce(new Error("secret"));
    const r = await appeler();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("");
  });

  it("locale inconnue ou build SSG : 404 avant toute lecture du jeton", async () => {
    expect((await appeler("zz")).status).toBe(404);
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect((await appeler()).status).toBe(404);
    expect(m.verif).not.toHaveBeenCalled();
  });
});
