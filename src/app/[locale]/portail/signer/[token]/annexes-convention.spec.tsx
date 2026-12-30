/**
 * REFONTE-492 — page de signature d'une convention : les trois pièces jointes, avant de signer.
 * Le VRAI formulaire est rendu.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  verif: vi.fn(),
  lire: vi.fn(),
  piece: vi.fn(),
  devisLie: vi.fn(),
  count: vi.fn(),
  formulaire: vi.fn(),
  mentions: vi.fn(),
  type: vi.fn(),
  programmes: vi.fn(),
}));
// Refonte 2027 : l'interrupteur « portail » est éteint dans ces specs (page actuelle).
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: vi.fn(async () => false) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/server/qualiopi/documents/signature/token-document", () => ({
  verifierTokenDocument: (...a: unknown[]) => m.verif(...a),
  statutDevisDuLien: vi.fn(),
  typePieceDuLien: (...a: unknown[]) => m.type(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentGenere: {
      findUnique: (...a: unknown[]) => m.piece(...a),
      findMany: (...a: unknown[]) => m.programmes(...a),
    },
    documentSignature: { count: (...a: unknown[]) => m.count(...a) },
    devis: { findFirst: (...a: unknown[]) => m.devisLie(...a) },
  },
}));
vi.mock("@/lib/r2-storage", () => ({}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Organisme" }),
}));
vi.mock("@/server/qualiopi/documents/signature/devis-signature-queries", () => ({
  lireDevisASigner: (...a: unknown[]) => m.lire(...a),
}));
vi.mock("@/server/qualiopi/documents/signature/mentions-document", () => ({
  MENTION_VERSION_DOCUMENT: "doc-v2",
  mentionCompleteDocument: (...a: unknown[]) => {
    m.mentions(...a);
    return [];
  },
}));
vi.mock("@/server/qualiopi/devis/choix-signature", () => ({
  devisSignableParFormules: () => true,
}));
vi.mock("@/server/qualiopi/devis/interrupteur-formules", () => ({
  formulesActives: async () => true,
}));
vi.mock("@/server/actions/qualiopi/piece-signature", () => ({
  apercuChoixAction: vi.fn(),
  demanderCodeDevisAction: vi.fn(),
  demanderCodeSignatureAction: vi.fn(),
  signerPieceParJetonAction: vi.fn(),
}));
vi.mock("@/server/qualiopi/documents/signature/contrat-cadre-signature", () => ({
  codeRequis: () => false,
}));
vi.mock("@/lib/content-disposition", () => ({ lienTelechargement: (x: string) => x }));

import SignerDevisPage from "./page";

async function rendu(): Promise<string> {
  const el = await SignerDevisPage({ params: Promise.resolve({ locale: "fr", token: "tok" }) });
  return renderToStaticMarkup(el as never);
}

const piece = (type: string) => ({
  numero: "AXI-DOC-2026-001",
  type,
  pdfUrl: "documents/x.pdf",
  createdAt: new Date(),
  annuleeAt: null,
  remplaceeParNumero: null,
  statutSignature: "en_attente",
  metadata: null,
  sessionId: "s1",
  clientId: "c1",
  client: { raisonSociale: "Entreprise Fictive" },
  trainee: null,
  sousTraitant: null,
  session: { clientId: "c1", client: { raisonSociale: "Entreprise Fictive" } },
});
const PROGRAMME = {
  type: "programme",
  numero: "P",
  pdfUrl: "p.pdf",
  createdAt: new Date(),
  metadata: null,
};
const TITRE = "Les pièces jointes à cette convention";

beforeEach(() => {
  vi.clearAllMocks();
  process.env["DATABASE_URL"] = "postgresql://u:p@db:5432/x";
  m.verif.mockResolvedValue({
    ok: true,
    documentGenereId: "doc1",
    partie: "client",
    signataireNom: "Camille Exemple",
    signataireQualite: null,
  });
  m.piece.mockResolvedValue(piece("convention"));
  m.count.mockResolvedValue(0);
  m.programmes.mockResolvedValue([PROGRAMME]);
  m.lire.mockResolvedValue({
    numero: "AXI-DEV-2026-001",
    statutBloquant: null,
    dateValiditeLisible: "31/12/2026",
    clientRaisonSociale: "Entreprise Fictive",
    lignes: [],
    totalHtLisible: "",
    totalTtcLisible: "",
    mentionTva: null,
    conditionsParticulieres: null,
  });
  m.devisLie.mockResolvedValue(null);
});

describe("pièces jointes d'une convention", () => {
  it.each(["convention", "convention_tripartite"])(
    "%s : trois liens, nouvel onglet, 44 px",
    async (type) => {
      m.piece.mockResolvedValue(piece(type));
      const html = await rendu();
      expect(html).toContain(TITRE);
      for (const href of [
        "/fr/portail/signer/tok/programme",
        "/fr/reglement-interieur",
        "/fr/conditions-generales",
      ]) {
        expect(html).toMatch(
          new RegExp(
            `<a href="${href}" target="_blank" rel="noopener noreferrer" class="[^"]*min-h-11`,
          ),
        );
      }
      expect(html.match(/\(nouvel onglet\)/g)).toHaveLength(3);
    },
  );

  const SANS_LIEN = "Programme de la formation : demandez-le-nous avant de signer.";
  const ACCORD = "Accord de prise en charge OPCO";

  it.each(["convention", "convention_tripartite"])(
    "%s sans programme enregistré : la ligne reste, sans lien",
    async (type) => {
      m.piece.mockResolvedValue(piece(type));
      m.programmes.mockResolvedValue([]);
      const html = await rendu();
      expect(html).toContain(`<li class="flex min-h-11 items-center">${SANS_LIEN}</li>`);
      expect(html).not.toContain("/tok/programme");
      expect(html).toContain('href="/fr/reglement-interieur"');
      expect(html).toContain('href="/fr/conditions-generales"');
      expect(html).toContain("Signer");
    },
  );

  it("programme illisible : la page s'affiche, la ligne reste sans lien", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.programmes.mockRejectedValue(new Error("base"));
    const html = await rendu();
    expect(html).toContain(TITRE);
    expect(html).toContain(SANS_LIEN);
    expect(html).not.toContain("/tok/programme");
  });

  it("tripartite : la 4e annexe, sans lien ; bipartite : trois lignes", async () => {
    m.piece.mockResolvedValue(piece("convention_tripartite"));
    const html = await rendu();
    expect(html).toContain(`<li class="flex min-h-11 items-center">${ACCORD}</li>`);
    m.piece.mockResolvedValue(piece("convention"));
    expect(await rendu()).not.toContain(ACCORD);
  });

  it("devis : aucun bloc, les CGV du devis restent", async () => {
    m.piece.mockResolvedValue(piece("devis"));
    const html = await rendu();
    expect(html).not.toContain(TITRE);
    expect(html).toContain("les conditions générales de vente (nouvel onglet)");
    expect(m.programmes).not.toHaveBeenCalled();
  });

  it("contrat : aucun bloc", async () => {
    m.piece.mockResolvedValue(piece("contrat"));
    expect(await rendu()).not.toContain(TITRE);
  });

  it("déjà signée : écran de fin, aucun bloc", async () => {
    m.count.mockResolvedValue(1);
    const html = await rendu();
    expect(html).toContain("Vous avez déjà signé cette pièce");
    expect(html).not.toContain(TITRE);
  });

  it("jeton expiré : ni bloc ni lecture de pièce", async () => {
    m.verif.mockResolvedValue({ ok: false, raison: "expire" });
    m.type.mockResolvedValue("convention");
    const html = await rendu();
    expect(html).not.toContain(TITRE);
    expect(m.piece).not.toHaveBeenCalled();
  });
});
