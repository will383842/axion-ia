/**
 * Page de signature : conditions particulières transmises au formulaire, numéro du DEVIS dans
 * l'attestation, articles des libellés (« le devis », « la convention de formation »).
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
  ecriture: vi.fn(),
  statut: vi.fn(),
}));
// Refonte 2027 : l'interrupteur « portail » est éteint dans ces specs (page actuelle).
const cle = vi.hoisted(() => ({ allumee: false }));
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: vi.fn(async () => cle.allumee) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/server/qualiopi/documents/signature/token-document", () => ({
  verifierTokenDocument: (...a: unknown[]) => m.verif(...a),
  statutDevisDuLien: (...a: unknown[]) => m.statut(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentGenere: { findUnique: (...a: unknown[]) => m.piece(...a) },
    documentSignature: {
      count: (...a: unknown[]) => m.count(...a),
      create: m.ecriture,
      update: m.ecriture,
    },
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
  apercuChoixAction: m.ecriture,
  demanderCodeDevisAction: m.ecriture,
  demanderCodeSignatureAction: m.ecriture,
  signerPieceParJetonAction: m.ecriture,
}));
vi.mock("@/server/qualiopi/documents/signature/contrat-cadre-signature", () => ({
  codeRequis: () => false,
}));
vi.mock("@/lib/content-disposition", () => ({ lienTelechargement: (x: string) => x }));

import SignerDevisPage from "./page";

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
  statutBloquant: null as string | null,
};
const PIECE = {
  numero: "AXI-DOC-2026-077",
  type: "devis",
  pdfUrl: "documents/x.pdf",
  createdAt: new Date("2026-12-01"),
  annuleeAt: null,
  metadata: null,
  client: null,
  trainee: null,
  sousTraitant: null,
  session: null,
};

type Cas = { nom: string; prepare: () => void };
const CAS: Cas[] = [
  { nom: "jeton valide", prepare: () => {} },
  { nom: "déjà signé", prepare: () => m.count.mockResolvedValue(1) },
  {
    nom: "expiré",
    prepare: () => m.verif.mockResolvedValue({ ok: false, raison: "expire" }),
  },
  {
    nom: "refusé",
    prepare: () => {
      m.verif.mockResolvedValue({ ok: false, raison: "revoque" });
      m.statut.mockResolvedValue("refuse");
    },
  },
  {
    nom: "devis refusé (statut bloquant)",
    prepare: () => m.lire.mockResolvedValue({ ...DEVIS, statutBloquant: "refuse" }),
  },
];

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
  m.piece.mockResolvedValue(PIECE);
  m.count.mockResolvedValue(0);
  m.lire.mockResolvedValue(DEVIS);
  m.statut.mockResolvedValue(null);
  m.devisLie.mockResolvedValue({
    numero: DEVIS.numero,
    offre: null,
    offreSha256: null,
    dateValidite: new Date(),
  });
});

/** Rend la page et rend ce qui compte pour l'enregistrement : props du formulaire, écritures, lectures. */
async function jouer(allumee: boolean, cas: Cas) {
  vi.clearAllMocks();
  cle.allumee = allumee;
  m.verif.mockResolvedValue({
    ok: true,
    documentGenereId: "doc1",
    partie: "client",
    signataireNom: "S",
    signataireQualite: "Q",
  });
  m.count.mockResolvedValue(0);
  m.lire.mockResolvedValue(DEVIS);
  m.statut.mockResolvedValue(null);
  cas.prepare();
  const el = await SignerDevisPage({ params: Promise.resolve({ locale: "fr", token: "t" }) });
  const html = renderToStaticMarkup(el as never);
  return {
    html,
    formulaire: m.formulaire.mock.calls.map((c) => c[0]),
    ecritures: m.ecriture.mock.calls.length,
    lectures: [m.verif, m.piece, m.count, m.lire, m.statut].map((f) => f.mock.calls.length),
  };
}

const texte = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

describe("signer/[token] : clé « portail » éteinte puis allumée, même enregistrement", () => {
  it.each(CAS)("$nom", async (cas) => {
    const eteint = await jouer(false, cas);
    const allume = await jouer(true, cas);
    // Ce qui est enregistré ou lu en base : strictement identique.
    expect(allume.ecritures).toBe(0);
    expect(eteint.ecritures).toBe(0);
    expect(allume.lectures).toEqual(eteint.lectures);
    // Le formulaire (donc l'écriture de la signature) reçoit les mêmes données.
    expect(allume.formulaire).toEqual(eteint.formulaire);
    // Les titres et phrases de chaque écran de fin sont conservés.
    if (eteint.formulaire.length === 0) {
      for (const phrase of [
        "Vous avez déjà signé",
        "Ce lien a expiré",
        "Ce devis a été refusé",
      ].filter((p) => texte(eteint.html).includes(p))) {
        expect(texte(allume.html)).toContain(phrase);
      }
    }
  });
});
