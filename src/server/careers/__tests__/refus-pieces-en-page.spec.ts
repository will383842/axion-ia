// @vitest-environment node

/** Une pièce ou un RIB non servi par la console : page lisible, mêmes codes que le texte d'avant. */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  suite: "muet" as "infecte" | "muet" | "trop_gros",
  document: "infecte" as "infecte" | "antivirus_indisponible",
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "super_admin" } }) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/server/auth/habilitations", async (orig) => ({
  ...(await orig<typeof import("@/server/auth/habilitations")>()),
  peutLireContratEtPiecesApporteur: () => true,
  peutEngager: () => true,
}));
vi.mock("@/server/careers/clamav", () => ({ analyserOctets: async () => ({ issue: "sain" }) }));
vi.mock("@/server/securite/fichiers-a-controler", async (orig) => ({
  ...(await orig<typeof import("@/server/securite/fichiers-a-controler")>()),
  noterVerdict: async () => d.suite,
  verifierAvantUsage: async () => d.suite,
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  lireOctetsPiece: async () => ({
    type: "rib",
    typeMime: "application/pdf",
    nomFichier: "rib.pdf",
    octets: Buffer.from("octets"),
  }),
}));
vi.mock("@/features/apporteurs-reseau/requetes-changements-iban", () => ({
  lireRibDemande: async () => ({ apporteurId: "a1", octets: Buffer.from("octets") }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurFactureRecue: {
      findUnique: async () => ({
        cleR2: "cle",
        statut: "conforme",
        sha256: createHash("sha256").update("octets").digest("hex"),
        apporteurId: "a1",
      }),
    },
  },
}));
vi.mock("@/lib/r2-storage", () => ({ getObjectBufferR2: async () => Buffer.from("octets") }));
vi.mock("@/features/apporteurs-reseau/pieces-chiffrement", () => ({
  lireContenuPiece: (b: Buffer) => b,
}));
vi.mock("@/server/qualiopi/formateurs-independants/lecture-piece", () => ({
  lirePieceDeposee: async () => ({
    ok: false,
    statut: d.suite === "muet" ? 503 : 409,
    motif: d.suite,
  }),
}));
vi.mock("@/features/dossier-client/acces", () => ({
  AccesRefuse: class extends Error {},
  exigerAccesEchanges: async () => ({ userId: "u1" }),
}));
vi.mock("@/features/dossier-client/documents/telecharger", () => ({
  telechargerDocument: async () => ({ issue: d.document }),
  entetesTelechargement: () => ({}),
}));

const ID = "11111111-1111-4111-8111-111111111111";
const ctx = (p: Record<string, string>) => ({
  params: Promise.resolve({ locale: "fr", adminPrefix: "x", ...p }),
});

/* eslint-disable @typescript-eslint/no-explicit-any */
const ROUTES: Array<[string, () => Promise<Response>]> = [
  [
    "pièce d'apporteur",
    async () => {
      const { GET } =
        await import("../../../app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/pieces/[pieceId]/route");
      return GET(new Request("http://localhost/p"), ctx({ id: ID, pieceId: ID }) as any);
    },
  ],
  [
    "pièce de formateur",
    async () => {
      const { GET } =
        await import("../../../app/[locale]/(admin)/[adminPrefix]/qualiopi/formateurs/[id]/pieces/[docId]/route");
      return GET(new Request("http://localhost/p"), ctx({ id: ID, docId: ID }) as any);
    },
  ],
  [
    "RIB d'une demande",
    async () => {
      const { GET } =
        await import("../../../app/[locale]/(admin)/[adminPrefix]/apporteurs/changements-de-compte/[demandeId]/rib/route");
      return GET(new Request("http://localhost/p"), ctx({ demandeId: ID }) as any);
    },
  ],
  [
    "facture reçue",
    async () => {
      const { GET } =
        await import("../../../app/[locale]/(admin)/[adminPrefix]/apporteurs/commissions/facture-recue/route");
      const { NextRequest } = await import("next/server");
      return GET(new NextRequest(`http://localhost/p?id=${ID}`), ctx({}) as any);
    },
  ],
  [
    "document de projet",
    async () => {
      const { GET } =
        await import("../../../app/[locale]/(admin)/[adminPrefix]/qualiopi/clients/[id]/projets/[projetId]/documents/[documentId]/route");
      return GET(
        new Request("http://localhost/p"),
        ctx({ id: ID, projetId: ID, documentId: ID }) as any,
      );
    },
  ],
];

async function verifier(r: Response, statut: number, titre: string): Promise<void> {
  expect(r.status).toBe(statut);
  expect(r.headers.get("content-type")).toContain("text/html");
  expect(r.headers.get("cache-control")).toContain("no-store");
  expect(r.headers.get("x-robots-tag")).toContain("noindex");
  const html = await r.text();
  expect(html).toContain('name="viewport"');
  expect(html).toContain(`<h1>${titre}</h1>`);
}

beforeEach(() => {
  d.suite = "muet";
  d.document = "infecte";
});

describe.each(ROUTES)("refus d'ouvrir : %s", (nom, appeler) => {
  it("infecté : page lisible, 409", async () => {
    d.suite = "infecte";
    await verifier(await appeler(), 409, "Fichier refusé");
  });

  it("antivirus muet : page lisible, 503", async () => {
    d.document = "antivirus_indisponible";
    await verifier(await appeler(), 503, "Fichier pas encore vérifié");
  });

  it.skipIf(nom === "document de projet")("trop gros : page lisible, 409", async () => {
    d.suite = "trop_gros";
    await verifier(await appeler(), 409, "Fichier bloqué");
  });
});
