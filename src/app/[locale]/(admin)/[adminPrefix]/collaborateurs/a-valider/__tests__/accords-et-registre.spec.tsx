/**
 * @vitest-environment node
 */
// Page « fiches à valider » : version de l'accord de publication et dernier contrôle du registre (SIREN).
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  membres: vi.fn(),
  controles: vi.fn(),
  piece: vi.fn(),
  siret: vi.fn(),
}));

vi.mock("@/components/admin/collaborateurs/forcage-autorise", () => ({
  peutForcerPublication: async () => false,
}));
vi.mock("@/server/actions/equipe/examen", () => ({
  relancerExamenAction: async () => {},
  publierQuandMemeAction: async () => {},
  retenirEtPublierAction: async () => {},
}));
vi.mock("server-only", () => ({}));
vi.mock("@/components/admin/collaborateurs/BlocAmeliorationTextes", async (orig) => {
  const m = await orig<typeof import("@/components/admin/collaborateurs/BlocAmeliorationTextes")>();
  return { ...m, BlocAmeliorationTextes: () => null };
});
vi.mock("@/server/actions/equipe/plafonds", () => ({ enregistrerPlafondsAction: async () => {} }));
vi.mock("@/server/actions/equipe/precisions", () => ({ demanderPrecisionsAction: async () => {} }));
vi.mock("@/server/actions/equipe/correction-agents", () => ({
  demanderCorrectionAgentsAction: async () => {},
}));
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async () => ({ autorise: true }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findMany: m.membres },
    teamQuestionnaireSubmission: { findMany: async () => [] },
    apporteurControleRegistre: { findMany: m.controles },
    pieceApporteur: { findMany: m.piece },
    apporteurReseauSiret: { findMany: m.siret },
  },
}));
vi.mock("@/components/admin/collaborateurs/PhotoApporteurDecision", () => ({
  PhotoApporteurDecision: () => null,
}));
vi.mock("@/components/admin/collaborateurs/CollaborateurForm", () => ({
  CollaborateurForm: () => null,
}));
vi.mock("@/components/admin/collaborateurs/fiche-initiale", () => ({ ficheInitiale: () => ({}) }));

import AValiderPage from "../page";

const DOSSIER = "55555555-5555-4555-8555-555555555555";
const membre = (over: Record<string, unknown>) => ({
  id: "11111111-1111-4111-8111-111111111111",
  firstName: "Claire",
  category: "apporteur",
  jobTitle: null,
  bioMd: null,
  languages: [],
  skills: [],
  categoryAnswers: {},
  linkedinConsentAt: null,
  linkedinUrl: null,
  photoConsentAt: null,
  photoUrl: null,
  questionnaireVersion: null,
  websiteUrl: null,
  publicationConsentAt: null,
  linkedinConsentVersion: null,
  photoConsentVersion: null,
  publicationConsentVersion: null,
  locationLabel: null,
  photoKind: null,
  photoUrl256: null,
  photoAlt: null,
  photoEtat: null,
  updatedAt: new Date("2026-12-01T10:00:00Z"),
  status: "a_valider",
  photoValideeAt: null,
  apporteurReseauId: null,
  ...over,
});

async function rendre(over: Record<string, unknown>) {
  m.membres.mockResolvedValue([membre(over)]);
  const el = await AValiderPage({
    params: Promise.resolve({ locale: "fr", adminPrefix: "admin" }),
  });
  return renderToStaticMarkup(el).replace(/&#x27;|&#39;/g, "'");
}

beforeEach(() => {
  vi.clearAllMocks();
  m.controles.mockResolvedValue([]);
  m.piece.mockResolvedValue([]);
  m.siret.mockResolvedValue([]);
});

describe("accord de publication", () => {
  it("v2 : « donné le JJ/MM/AAAA. »", async () => {
    const html = await rendre({
      publicationConsentAt: new Date("2026-12-03T10:00:00Z"),
      publicationConsentVersion: "team-publication-apporteur-v2",
    });
    expect(html).toContain("Accord de publication v2 : donné le 03/12/2026.");
  });
  it("v1 : phrase de refus", async () => {
    const html = await rendre({
      publicationConsentAt: new Date("2026-12-03T10:00:00Z"),
      publicationConsentVersion: "team-publication-v1",
    });
    expect(html).toContain(
      "Accord de publication : version team-publication-v1. La mise en ligne sera refusée tant que la personne n'a pas donné l'accord v2.",
    );
    expect(html).not.toContain("donné le 03/12/2026");
  });
});

describe("registre (SIREN)", () => {
  const lie = { apporteurReseauId: DOSSIER };
  it("aucune ligne de registre pour une fiche sans dossier", async () => {
    const html = await rendre({});
    expect(html).not.toContain("Registre (SIREN)");
    expect(m.controles).not.toHaveBeenCalled();
  });
  it("aucune ligne de contrôle : « aucun contrôle depuis la contresignature »", async () => {
    const html = await rendre(lie);
    expect(html).toContain("Registre (SIREN) : aucun contrôle depuis la contresignature.");
  });
  it("active", async () => {
    m.controles.mockResolvedValue([
      {
        apporteurId: DOSSIER,
        dernierControleAt: new Date("2026-12-02T07:00:00Z"),
        etat: "active",
        etatDepuis: new Date("2026-10-01T07:00:00Z"),
      },
    ]);
    expect(await rendre(lie)).toContain(
      "Registre (SIREN) : dernier contrôle le 02/12/2026 — entreprise active.",
    );
  });
  it("fermée", async () => {
    m.controles.mockResolvedValue([
      {
        apporteurId: DOSSIER,
        dernierControleAt: new Date("2026-12-02T07:00:00Z"),
        etat: "fermee",
        etatDepuis: new Date("2026-11-15T07:00:00Z"),
      },
    ]);
    expect(await rendre(lie)).toContain(
      "Registre (SIREN) : dernier contrôle le 02/12/2026 — entreprise fermée depuis le 15/11/2026.",
    );
  });
  it("introuvable", async () => {
    m.controles.mockResolvedValue([
      {
        apporteurId: DOSSIER,
        dernierControleAt: new Date("2026-12-02T07:00:00Z"),
        etat: "introuvable",
        etatDepuis: new Date("2026-12-02T07:00:00Z"),
      },
    ]);
    expect(await rendre(lie)).toContain(
      "Registre (SIREN) : dernier contrôle le 02/12/2026 — entreprise introuvable.",
    );
  });
  it("introuvable + justificatif conforme : « Validé sur justificatif (date) »", async () => {
    m.controles.mockResolvedValue([
      {
        apporteurId: DOSSIER,
        dernierControleAt: new Date("2026-12-02T07:00:00Z"),
        etat: "introuvable",
        etatDepuis: new Date("2026-12-02T07:00:00Z"),
      },
    ]);
    m.piece.mockResolvedValue([
      { apporteurId: DOSSIER, verifieeAt: new Date("2026-12-04T23:30:00Z") },
    ]);
    const html = await rendre(lie);
    expect(html).toContain("Validé sur justificatif (05/12/2026)");
    expect(html).not.toContain("entreprise introuvable");
  });
});

describe("état « en_apercu »", () => {
  it("la requête de l'écran ne demande que « a_valider » : une fiche en aperçu n'apparaît pas", async () => {
    await rendre({});
    expect(m.membres.mock.calls[0]![0].where).toEqual({
      status: "a_valider",
      erasureRequestedAt: null,
    });
  });
});

describe("registre : justificatif groupé", () => {
  const ctl = (apporteurId: string, etat = "introuvable") => ({
    apporteurId,
    dernierControleAt: new Date("2026-12-02T07:00:00Z"),
    etat,
    etatDepuis: new Date("2026-12-02T07:00:00Z"),
  });
  const AUTRE = "66666666-6666-4666-8666-666666666666";

  it("deux dossiers introuvables, une seule pièce : un seul « Validé », une seule requête", async () => {
    m.membres.mockResolvedValue([
      membre({ apporteurReseauId: DOSSIER }),
      membre({ id: "22222222-2222-4222-8222-222222222222", apporteurReseauId: AUTRE }),
    ]);
    m.controles.mockResolvedValue([ctl(DOSSIER), ctl(AUTRE)]);
    m.piece.mockResolvedValue([
      { apporteurId: DOSSIER, verifieeAt: new Date("2026-12-04T23:30:00Z") },
    ]);
    const el = await AValiderPage({
      params: Promise.resolve({ locale: "fr", adminPrefix: "admin" }),
    });
    const html = renderToStaticMarkup(el);
    expect(html.match(/Validé sur justificatif \(05\/12\/2026\)/g)).toHaveLength(1);
    expect(html.match(/entreprise introuvable/g)).toHaveLength(1);
    expect(m.piece).toHaveBeenCalledTimes(1);
  });

  it("SIRET présent : pas de « Validé », l'état introuvable reste", async () => {
    m.controles.mockResolvedValue([ctl(DOSSIER)]);
    m.piece.mockResolvedValue([
      { apporteurId: DOSSIER, verifieeAt: new Date("2026-12-05T10:00:00Z") },
    ]);
    m.siret.mockResolvedValue([{ apporteurId: DOSSIER, siret: "12345678900012" }]);
    const html = await rendre({ apporteurReseauId: DOSSIER });
    expect(html).not.toContain("Validé sur justificatif");
    expect(html).toContain("entreprise introuvable");
  });
});
