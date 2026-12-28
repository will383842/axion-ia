/**
 * Dossier prêt à déposer, périmètre par entreprise : le VRAI ZIP, composé depuis le registre
 * d'une session. Chaque PDF de test contient les noms qu'il imprime ; on ouvre l'archive et on lit.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";

const db = vi.hoisted(() => ({
  trainingSession: { findUnique: vi.fn() },
  enrollment: { findMany: vi.fn() },
  clientFusion: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/r2-storage", () => ({
  documentPdfKey: (d: { numero: string }) => `${d.numero}.pdf`,
  getObjectBufferR2: vi.fn(),
  isR2Configured: () => true,
  existsInR2: async () => true,
}));
vi.mock("./regime-paiement-session", () => ({
  regimePaiementDeSession: async () => ({ regime: "inconnu" }),
}));
vi.mock("./etat-fonds-opco-lecture", () => ({ etatFondsDuClient: async () => null }));

import { chargerDossierPretADeposer } from "./dossier-pret-a-deposer-lecture";
import { construireZipPretADeposer } from "./dossier-pret-a-deposer-zip";

const EMPLOYEURS: Record<string, string | null> = {
  "i-alpha": "client-a",
  "i-beta": "client-b",
  "i-sans": null,
};
/** Ce que chaque PDF imprime. */
const CONTENU: Record<string, string> = {
  KIT: "Salarié Alpha",
  "CONV-A": "Entreprise A, Salarié Alpha",
  "CONV-B": "Entreprise B, Salarié Beta",
  "CONV-TOUS": "Entreprise A, Salarié Alpha, Salarié Beta",
  "DEVIS-A": "Entreprise A",
  "DEVIS-B": "Entreprise B",
  PROG: "Programme commun",
};
const KIT = { type: "kit_opco" as const, numero: "KIT", createdAt: new Date("2026-12-01") };

function doc(
  numero: string,
  type: string,
  clientId: string | null,
  inscriptions: string[] | null,
  jour = "2026-11-01",
) {
  return {
    id: numero,
    type,
    numero,
    createdAt: new Date(jour),
    annuleeAt: null,
    statutSignature: type === "convention" ? "signee" : "non_requise",
    exemplaireSigneKey: type === "convention" ? `${numero}.pdf` : null,
    clientId,
    metadata: inscriptions ? { perimetreEntreprise: { clientId, inscriptions } } : {},
  };
}

const PROG = doc("PROG", "programme", null, null);
const CONV_A = doc("CONV-A", "convention", "client-a", ["i-alpha"]);
/** Plus récente que celle de A. */
const CONV_B = doc("CONV-B", "convention", "client-b", ["i-beta"], "2026-11-20");

function session(clientId: string, documents: unknown[], over: Record<string, unknown> = {}) {
  db.trainingSession.findUnique.mockResolvedValue({
    numero: "SESS-1",
    titreSession: "IA au quotidien",
    dateDebut: new Date("2027-01-11"),
    clientId,
    interEntreprises: true,
    client: {
      raisonSociale: clientId === "client-a" ? "Entreprise A" : "Entreprise B",
      opco: "atlas",
      opcoIdentifie: null,
      idcc: null,
      effectif: null,
    },
    devis: null,
    documents,
    ...over,
  });
}

/** Le dossier, et tout ce qu'une personne lirait en ouvrant l'archive (noms de fichiers compris). */
async function composer() {
  const dossier = (await chargerDossierPretADeposer("s-1"))!;
  const lire = async (cle: string) => Buffer.from(CONTENU[cle.replace(".pdf", "")]!);
  const r = await construireZipPretADeposer({ kit: KIT, dossier }, lire);
  const zip = await JSZip.loadAsync(r.base64, { base64: true });
  const textes = await Promise.all(Object.values(zip.files).map((f) => f.async("string")));
  return {
    joints: r.joints,
    manquantes: r.manquantes,
    lu: [...Object.keys(zip.files), ...textes].join("\n"),
    convention: dossier.pieces.find((p) => p.cle === "convention")!,
  };
}

beforeEach(() => {
  db.enrollment.findMany.mockImplementation(async (q: { where: { id: { in: string[] } } }) =>
    q.where.id.in
      .filter((id) => id in EMPLOYEURS)
      .map((id) => ({ id, clientId: EMPLOYEURS[id] ?? null })),
  );
  db.clientFusion.findMany.mockReset().mockResolvedValue([]);
});

describe("deux entreprises dans une session", () => {
  it("🔴 chez A : rien de B, même si la convention de B est plus récente", async () => {
    session("client-a", [CONV_B, CONV_A, PROG]);
    const r = await composer();
    expect(r.joints).toEqual(["KIT", "CONV-A", "PROG"]);
    expect(r.lu).not.toMatch(/Entreprise B|Beta|CONV-B/);
  });

  it("🔴 chez B : rien de A, même si la convention de A est plus récente", async () => {
    session("client-b", [{ ...CONV_A, createdAt: new Date("2026-12-01") }, CONV_B, PROG]);
    const r = await composer();
    // Le kit, passé en paramètre ici, est couvert par `pieces-inter-salaries-du-client.spec.ts`.
    expect(r.joints).toEqual(["KIT", "CONV-B", "PROG"]);
    expect(r.lu).not.toMatch(/Entreprise A|CONV-A/);
  });

  it("🔴 seule la convention de B existe : A n'a pas de convention, l'équipe lit pourquoi", async () => {
    session("client-a", [CONV_B, PROG]);
    const r = await composer();
    expect(r.manquantes).toContain("Convention de formation signée");
    expect(r.lu).not.toMatch(/Entreprise B|Beta|CONV-B/);
    expect(r.convention.raisonEquipe).toBe("CONV-B non jointe : rattachée à une autre entreprise");
  });

  it.each([
    ["sans entreprise en colonne", doc("CONV-A", "convention", null, null)],
    ["sans la liste des salariés", doc("CONV-A", "convention", "client-a", null)],
    [
      "nomme aussi un salarié de B",
      doc("CONV-TOUS", "convention", "client-a", ["i-alpha", "i-beta"]),
    ],
    ["nomme un inscrit sans employeur", doc("CONV-A", "convention", "client-a", ["i-sans"])],
    ["nomme une inscription introuvable", doc("CONV-A", "convention", "client-a", ["i-perdue"])],
  ])("🔴 convention douteuse (%s) → pas jointe, avec une raison", async (_nom, convention) => {
    session("client-a", [convention, PROG]);
    const r = await composer();
    expect(r.joints).toEqual(["KIT", "PROG"]);
    expect(r.convention.presente).toBe(false);
    expect(r.convention.raisonEquipe).toContain("non jointe");
    expect(r.lu).not.toContain("Beta");
  });

  it("🔴 le devis d'une autre entreprise n'est pas joint ; le sien l'est", async () => {
    const devis = (n: string, c: string) => ({
      devis: { documentGenere: doc(n, "devis", c, null) },
    });
    session("client-a", [CONV_A], devis("DEVIS-B", "client-b"));
    expect((await composer()).lu).not.toMatch(/DEVIS-B|Entreprise B/);
    session("client-a", [CONV_A], devis("DEVIS-A", "client-a"));
    expect((await composer()).joints).toContain("DEVIS-A");
  });

  it("deux fiches fusionnées sont la même entreprise", async () => {
    db.clientFusion.findMany.mockImplementation(
      async (q: { where: { absorbeId: { in: string[] } } }) =>
        q.where.absorbeId.in.includes("ancienne-a")
          ? [{ absorbeId: "ancienne-a", absorbantId: "client-a" }]
          : [],
    );
    session("client-a", [doc("CONV-A", "convention", "ancienne-a", ["i-alpha"])]);
    expect((await composer()).joints).toContain("CONV-A");
  });
});

describe("une seule entreprise : résultat inchangé", () => {
  it.each([
    ["convention au nom du client", "client-a"],
    ["ancienne convention sans entreprise en colonne", null],
  ])("%s → jointe, sans lecture de plus", async (_nom, clientId) => {
    db.enrollment.findMany.mockClear();
    session("client-a", [doc("CONV-A", "convention", clientId, null), PROG], {
      interEntreprises: false,
    });
    const r = await composer();
    expect(r.joints).toEqual(["KIT", "CONV-A", "PROG"]);
    expect(r.convention.raisonEquipe).toBeUndefined();
    expect(db.enrollment.findMany).not.toHaveBeenCalled();
    expect(db.clientFusion.findMany).not.toHaveBeenCalled();
  });
});
