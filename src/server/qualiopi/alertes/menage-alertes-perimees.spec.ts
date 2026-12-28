/**
 * Ménage des alertes périmées : ce qui se ferme, et surtout ce qui ne se ferme pas.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  alertes: vi.fn(),
  updateMany: vi.fn(),
  update: vi.fn(),
  count: vi.fn(),
  dossiers: vi.fn(),
  origines: vi.fn(),
  pieces: vi.fn(),
  evaluer: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    alerteSysteme: {
      findMany: h.alertes,
      updateMany: h.updateMany,
      update: h.update,
      count: h.count,
      createMany: async () => ({ count: 0 }),
    },
    apporteurReseau: { findMany: h.dossiers },
    documentGenere: { findMany: h.pieces },
    siteSetting: { upsert: async () => ({}) },
  },
}));
vi.mock("@/features/apporteurs-reseau/expiration-lien", () => ({
  origineEnBaseGroupee: h.origines,
}));
vi.mock("./evaluateur", () => ({ evaluerAlertesDetaille: h.evaluer }));

import { countNonLues, resoudreAlertesParCode, synchroniserAlertes } from "./alertes-service";
import { fermerAvecMotif } from "./fermer-avec-motif";
import { fermerDemandesDeContratServies } from "./fermeture-contrat-demande";
import { motifFermeture } from "@/lib/alertes/motif-fermeture";
import { retirerPiecesSansObjet } from "./pieces-sans-objet";

const J = 86_400_000;
const T0 = new Date("2026-12-01T10:00:00Z");
const SUB = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.resetAllMocks();
  h.alertes.mockResolvedValue([]);
  h.updateMany.mockImplementation(async (a: { where: { id: { in: string[] } } }) => ({
    count: a.where.id.in.length,
  }));
  h.update.mockResolvedValue({});
  h.dossiers.mockResolvedValue([]);
  h.pieces.mockResolvedValue([]);
  h.origines.mockResolvedValue(new Map());
  h.evaluer.mockResolvedValue({
    candidates: [],
    reglesEnEchec: [],
    reglesTronquees: [],
    codesTronques: [],
  });
});

describe("fermeture automatique : le motif est écrit", () => {
  const ouvertes = (lignes: object[]) =>
    h.alertes.mockImplementation(async (a: { where: { code?: { in?: string[] } } }) =>
      a.where.code?.in ? lignes : [],
    );

  it("condition disparue : motif posé", async () => {
    ouvertes([{ id: "a", code: "veille_inactive_j45", cibleId: null, metadata: {} }]);
    expect((await synchroniserAlertes()).resolues).toBe(1);
    const data = h.updateMany.mock.calls[0]![0].data;
    expect(data.resolue).toBe(true);
    expect(data.metadata.motifResolution).toMatch(/condition/i);
  });

  it("des métadonnées existantes ne sont jamais écrasées", async () => {
    ouvertes([
      { id: "a", code: "veille_inactive_j45", cibleId: null, metadata: { cibleIdOrigine: "x" } },
    ]);
    expect((await synchroniserAlertes()).resolues).toBe(1);
    expect(h.update.mock.calls[0]![0].data.metadata).toMatchObject({
      cibleIdOrigine: "x",
      motifResolution: expect.any(String),
    });
  });

  it("offres : les anciennes alertes par offre se ferment, avec le motif du regroupement", async () => {
    h.evaluer.mockResolvedValue({
      candidates: [
        { code: "offres_site_non_verifiees", niveau: "info", titre: "2 offres", message: "m" },
      ],
      reglesEnEchec: [],
      reglesTronquees: [],
      codesTronques: [],
    });
    ouvertes([
      { id: "o1", code: "offres_site_non_verifiees", cibleId: SUB, metadata: {} },
      {
        id: "groupe",
        code: "offres_site_non_verifiees",
        cibleId: null,
        metadata: {},
        titre: "2 offres",
        message: "m",
        niveau: "info",
      },
    ]);
    await synchroniserAlertes();
    expect(h.updateMany.mock.calls[0]![0].where.id.in).toEqual(["o1"]);
    expect(h.updateMany.mock.calls[0]![0].data.metadata.motifResolution).toMatch(/regroup/i);
  });
});

describe("motif affiché", () => {
  it("lit le motif enregistré, sinon ne l'invente pas", () => {
    expect(motifFermeture({ metadata: { motifResolution: "Raison" } })).toBe("Raison");
    expect(motifFermeture({ metadata: {} })).toMatch(/non enregistré/i);
    expect(motifFermeture({ metadata: null })).toMatch(/non enregistré/i);
    expect(motifFermeture({ metadata: {}, message: "X. Rétabli le 28/12." })).toMatch(
      /plus constaté/i,
    );
  });
});

describe("« un candidat demande son contrat »", () => {
  const demande = {
    id: "al",
    code: "apporteur_contrat_demande",
    cibleId: SUB,
    createdAt: T0,
    metadata: {},
  };
  beforeEach(() => h.alertes.mockResolvedValue([demande]));
  const dossier = (d: object) =>
    h.dossiers.mockResolvedValue([
      {
        id: "dos",
        submissionId: SUB,
        statut: "dossier_en_cours",
        signeParApporteurAt: null,
        ...d,
      },
    ]);

  it("reste ouverte sans dossier, même très ancienne", async () => {
    expect(await fermerDemandesDeContratServies()).toBe(0);
    expect(h.updateMany).not.toHaveBeenCalled();
  });
  it("reste ouverte si le dossier existe mais que rien n'est parti", async () => {
    dossier({});
    h.origines.mockResolvedValue(new Map([["dos", null]]));
    expect(await fermerDemandesDeContratServies()).toBe(0);
  });
  it("reste ouverte si le seul envoi est antérieur à la demande", async () => {
    dossier({});
    h.origines.mockResolvedValue(new Map([["dos", new Date(T0.getTime() - J)]]));
    expect(await fermerDemandesDeContratServies()).toBe(0);
  });
  it("se ferme quand le contrat est parti après la demande", async () => {
    dossier({});
    h.origines.mockResolvedValue(new Map([["dos", new Date(T0.getTime() + J)]]));
    expect(await fermerDemandesDeContratServies()).toBe(1);
    expect(h.origines).toHaveBeenCalledWith(expect.anything(), { partisSeulement: true });
  });
  it("se ferme quand le contrat est signé", async () => {
    dossier({ statut: "a_verifier", signeParApporteurAt: T0 });
    expect(await fermerDemandesDeContratServies()).toBe(1);
  });
  it("une panne ne ferme rien", async () => {
    h.dossiers.mockRejectedValue(new Error("base"));
    expect(await fermerDemandesDeContratServies()).toBe(0);
    expect(h.updateMany).not.toHaveBeenCalled();
  });
});

describe("signatures : pièces sans objet", () => {
  const piece = (p: object = {}) => ({
    id: "p",
    type: "convention" as const,
    numero: "N",
    createdAt: T0,
    sessionId: "s",
    clientId: "c1",
    traineeId: null,
    trainerId: null,
    sousTraitantId: null,
    signatures: [] as { partie: string }[],
    devisPortes: [] as { statut: string }[],
    ...p,
  });
  const signee = (p: object = {}) => ({
    ...piece(),
    id: "ok",
    statutSignature: "signee",
    createdAt: new Date(T0.getTime() + J),
    ...p,
  });

  it("devis refusé, ou périmé sans signature du client : retiré", async () => {
    for (const statut of ["refuse", "expire"]) {
      const p = piece({ type: "devis", sessionId: null, devisPortes: [{ statut }] });
      expect(await retirerPiecesSansObjet([p])).toEqual([]);
    }
  });
  it("devis encore ouvert, ou périmé mais signé par le client : gardé", async () => {
    const ouvert = piece({ type: "devis", sessionId: null, devisPortes: [{ statut: "envoye" }] });
    const signeClient = piece({
      type: "devis",
      sessionId: null,
      devisPortes: [{ statut: "expire" }],
      signatures: [{ partie: "client" }],
    });
    expect(await retirerPiecesSansObjet([ouvert, signeClient])).toHaveLength(2);
  });
  it("remplacée par une version signée plus récente, pour la même partie : retirée", async () => {
    h.pieces.mockResolvedValue([signee()]);
    expect(await retirerPiecesSansObjet([piece()])).toEqual([]);
  });
  it("la version signée concerne un AUTRE client de la session : gardée", async () => {
    h.pieces.mockResolvedValue([signee({ clientId: "c2" })]);
    expect(await retirerPiecesSansObjet([piece()])).toHaveLength(1);
  });
  it("la version signée est PLUS ANCIENNE : la nouvelle attend vraiment, gardée", async () => {
    h.pieces.mockResolvedValue([signee({ createdAt: new Date(T0.getTime() - J) })]);
    expect(await retirerPiecesSansObjet([piece()])).toHaveLength(1);
  });
  it("deux relevés de connexion, un seul signé : l'autre est gardé", async () => {
    // Un relevé par import : la session seule ne dit pas lequel remplace lequel.
    const releve = { type: "releve_connexion" as const, clientId: null };
    h.pieces.mockResolvedValue([signee(releve)]);
    expect(await retirerPiecesSansObjet([piece(releve)])).toHaveLength(1);
  });
  it("lecture en panne : tout est gardé", async () => {
    h.pieces.mockRejectedValue(new Error("base"));
    expect(await retirerPiecesSansObjet([piece()])).toHaveLength(1);
  });
});

describe("compteur des alertes non lues", () => {
  it("peut écarter des codes déjà comptés ailleurs", async () => {
    h.count.mockResolvedValue(2);
    await countNonLues({ sauf: ["x"] });
    expect(h.count).toHaveBeenCalledWith({
      where: { lu: false, resolue: false, code: { notIn: ["x"] } },
    });
  });
});

describe("offres : la liste regroupée qui s'allonge repasse non lue", () => {
  const message = (codes: string[]) => `Vérifier : ${codes.map((c) => `${c} « T »`).join(" ; ")}.`;
  const passer = async (avant: string[], apres: string[]) => {
    const base = { code: "offres_site_non_verifiees", niveau: "info" };
    h.evaluer.mockResolvedValue({
      candidates: [{ ...base, titre: `${apres.length} offres`, message: message(apres) }],
      reglesEnEchec: [],
      reglesTronquees: [],
      codesTronques: [],
    });
    h.alertes.mockImplementation(async (a: { where: { code?: { in?: string[] } } }) =>
      a.where.code?.in
        ? [
            {
              ...base,
              id: "g",
              cibleId: null,
              metadata: {},
              titre: `${avant.length} offres`,
              message: message(avant),
            },
          ]
        : [],
    );
    await synchroniserAlertes();
    return h.update.mock.calls[0]![0].data;
  };

  it("une offre de plus, ou une offre remplacée par une autre : non lue", async () => {
    expect(await passer(["A"], ["A", "B"])).toMatchObject({ lu: false });
    h.update.mockClear();
    expect(await passer(["A"], ["B"])).toMatchObject({ lu: false });
  });
  it("une offre de moins : la lecture n'est pas touchée", async () => {
    expect(await passer(["A", "B"], ["A"])).not.toHaveProperty("lu");
  });
});

describe("fermeture concurrente d'une alerte à la main", () => {
  it("ne réécrit ni la date ni le motif d'une alerte déjà fermée", async () => {
    h.update.mockRejectedValueOnce(Object.assign(new Error("absente"), { code: "P2025" }));
    const lignes = [
      { id: "a", metadata: { x: 1 } },
      { id: "b", metadata: { x: 2 } },
    ];
    expect(await fermerAvecMotif(lignes, "M")).toBe(1);
    expect(h.update.mock.calls[0]![0].where).toEqual({ id: "a", resolue: false });
  });
  it("une autre panne remonte", async () => {
    h.update.mockRejectedValueOnce(new Error("base"));
    await expect(fermerAvecMotif([{ id: "a", metadata: { x: 1 } }], "M")).rejects.toThrow("base");
  });
});

describe("fermeture par l'émetteur", () => {
  it("écrit un motif sans écraser les métadonnées", async () => {
    h.alertes.mockResolvedValue([{ id: "a", metadata: { chaine: 3 } }]);
    h.updateMany.mockResolvedValue({ count: 1 });
    expect(await resoudreAlertesParCode(["emails_echecs_consecutifs"])).toBe(2);
    expect(h.update.mock.calls[0]![0].data.metadata).toMatchObject({
      chaine: 3,
      motifResolution: expect.stringMatching(/plus constaté/),
    });
    expect(h.updateMany.mock.calls[0]![0].data.metadata).toMatchObject({
      motifResolution: expect.stringMatching(/plus constaté/),
    });
  });
});
