/**
 * REFONTE-429 — page de signature : pièce remplacée, textes accordés au type de pièce.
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
    documentGenere: { findUnique: (...a: unknown[]) => m.piece(...a) },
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
vi.mock("@/components/portail/PieceSignatureForm", () => ({
  PieceSignatureForm: (p: unknown) => {
    m.formulaire(p);
    return "FORMULAIRE_SIGNATURE";
  },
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
  const el = await SignerDevisPage({ params: Promise.resolve({ locale: "fr", token: "t" }) });
  // Les numéros de pièce sont gardés sur une ligne par un `<span>` : on le retire pour lire la phrase.
  return renderToStaticMarkup(el as never).replace(
    /<span class="whitespace-nowrap">([^<]*)<\/span>/g,
    "$1",
  );
}

const DEVIS = {
  devisId: "d1",
  numero: "AXI-DEV-2026-014",
  dateValiditeLisible: "31/12/2026",
  clientRaisonSociale: "C",
  lignes: [],
  totalHtLisible: "",
  totalTtcLisible: "",
  mentionTva: null,
  conditionsParticulieres: "Acompte de 30 %.",
  chiffrageIndisponible: false,
  statutBloquant: null,
};

const piece = (over: Record<string, unknown> = {}) => ({
  numero: "AXI-DOC-2026-077",
  type: "devis",
  pdfUrl: null,
  createdAt: new Date(),
  annuleeAt: null,
  metadata: null,
  client: null,
  trainee: null,
  sousTraitant: null,
  session: null,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env["DATABASE_URL"] = "postgresql://u:p@db:5432/x";
  m.verif.mockResolvedValue({
    ok: true,
    documentGenereId: "doc1",
    partie: "client",
    signataireNom: "S",
    signataireQualite: "Q",
  });
  m.piece.mockResolvedValue(piece());
  m.count.mockResolvedValue(0);
  m.lire.mockResolvedValue(DEVIS);
  m.devisLie.mockResolvedValue({
    numero: DEVIS.numero,
    offre: null,
    offreSha256: null,
    dateValidite: new Date(),
  });
});

const convention = (over: Record<string, unknown> = {}) =>
  piece({ type: "convention", numero: "AXI-DOC-2026-039", ...over });

describe("pièce remplacée", () => {
  it("le dit, sans formulaire et sans donner le numéro de la nouvelle", async () => {
    m.piece.mockResolvedValue(convention({ remplaceeParNumero: "AXI-DOC-2026-040" }));
    const html = await rendu();
    expect(html).toContain("Ce document a été remplacé par une version plus récente.");
    expect(html).not.toContain("AXI-DOC-2026-040");
    expect(html).not.toContain("FORMULAIRE_SIGNATURE");
  });

  it("qui a déjà signé garde son écran, qui dit le remplacement sans numéro neuf", async () => {
    m.piece.mockResolvedValue(
      convention({ remplaceeParNumero: "AXI-DOC-2026-040", statutSignature: "partielle" }),
    );
    m.count.mockResolvedValue(1);
    const html = await rendu();
    expect(html).toContain("Vous avez déjà signé cette pièce");
    expect(html).toContain(
      "Votre signature sur la convention de formation AXI-DOC-2026-039 est enregistrée. Ce document a depuis été remplacé par une version plus récente : Organisme vous l&#x27;adressera pour signature.",
    );
    expect(html).not.toContain("contresigné");
    expect(html).not.toContain("AXI-DOC-2026-040");
    expect(html).not.toContain("FORMULAIRE_SIGNATURE");
  });

  it.each([
    ["entièrement signée puis remplacée", "AXI-DOC-2026-040", "signee"],
    ["non remplacée", null, "partielle"],
  ])("pièce %s : le texte d'avant", async (_cas, remplaceeParNumero, statutSignature) => {
    m.piece.mockResolvedValue(convention({ remplaceeParNumero, statutSignature }));
    m.count.mockResolvedValue(1);
    const html = await rendu();
    expect(html).toContain("vous adressera l&#x27;exemplaire contresigné.");
    expect(html).not.toContain("remplacé");
  });
});

describe("lien refusé : textes accordés au type de pièce", () => {
  it.each(["expire", "revoque"])("convention, lien %s : aucun « devis »", async (raison) => {
    m.verif.mockResolvedValue({ ok: false, raison });
    m.type.mockResolvedValue("convention");
    const html = await rendu();
    expect(html.toLowerCase()).toContain("la convention de formation");
    expect(html.toLowerCase()).not.toContain("devis");
  });

  it("devis expiré : le texte reste celui du devis", async () => {
    m.verif.mockResolvedValue({ ok: false, raison: "expire" });
    m.type.mockResolvedValue("devis");
    expect(await rendu()).toContain("Le devis n&#x27;est peut-être plus valable");
  });

  it("type illisible : texte neutre", async () => {
    m.verif.mockResolvedValue({ ok: false, raison: "revoque" });
    m.type.mockRejectedValue(new Error("base indisponible"));
    expect(await rendu()).toContain("Une version révisée du document");
  });
});
