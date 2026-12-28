/**
 * Session INTER-entreprises : les pièces remises au client (convention bipartite, convention
 * tripartite, kit OPCO) ne nomment que SES salariés. Avant ce correctif, elles nommaient tous les
 * inscrits de la session, donc aussi ceux d'une autre entreprise.
 *
 * Session INTRA : rien ne change, quelle que soit la valeur portée par l'inscription.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type React from "react";

vi.mock("@/lib/prisma", () => ({
  prisma: { trainingSession: { findUnique: vi.fn() }, clientFusion: { findMany: vi.fn() } },
}));
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/qualiopi/documents/organisme", () => ({ getOrganismeIdentite: vi.fn() }));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({ generateDocument: vi.fn() }));
vi.mock("@/server/qualiopi/financements/dossier-pret-a-deposer-lecture", () => ({
  chargerDossierPretADeposer: vi.fn(async () => null),
}));

import { prisma } from "@/lib/prisma";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { generateDocument } from "@/server/qualiopi/documents/documents-service";
import { produireConvention, produireConventionTripartite, produireKitOpco } from "./producteurs";

const findUnique = (
  prisma as unknown as { trainingSession: { findUnique: ReturnType<typeof vi.fn> } }
).trainingSession.findUnique;
const fusions = (prisma as unknown as { clientFusion: { findMany: ReturnType<typeof vi.fn> } })
  .clientFusion.findMany;
const generer = generateDocument as ReturnType<typeof vi.fn>;

const IDENTITE = {
  raisonSociale: "Organisme test",
  nda: "00000000000",
  qualiopi: "",
  siret: "00000000000000",
  adresseSiege: "1 rue de l'Exemple, 00000 Ville",
  adresseExercice: "1 rue de l'Exemple, 00000 Ville",
  email: "contact@exemple.test",
  telephone: "00 00 00 00 00",
  site: "https://exemple.test",
};

const CLIENT = "client-a";
const AUTRE = "client-b";

function inscrit(
  nom: string,
  clientId: string | null,
  extra: { statut?: string; financementType?: string | null; montantHtCents?: number | null } = {},
) {
  return {
    id: `inscription-${nom}`,
    statut: extra.statut ?? "planifiee",
    clientId,
    financementType: extra.financementType ?? null,
    montantHtCents: extra.montantHtCents ?? null,
    trainee: { nom, prenom: "Alex", fonction: "Assistant" },
    session: {
      dureeReelleHeures: 7,
      formationSnapshot: null,
      formation: { dureeHeures: 7 },
    },
  };
}

function session(over: Record<string, unknown> = {}) {
  return {
    id: "s-1",
    clientId: CLIENT,
    interEntreprises: true,
    financementType: "opco",
    titreSession: "IA pour bien commencer",
    dateDebut: new Date("2027-01-11T08:00:00Z"),
    dateFin: new Date("2027-01-11T16:00:00Z"),
    modalite: "presentiel",
    lieuType: "sur_site",
    lieuIntitule: "Salle de test",
    lieuAdresse: "2 avenue de l'Exemple",
    lieuCodePostal: "00000",
    lieuVille: "Ville",
    lieuSalle: null,
    lieuVisioUrl: null,
    nbParticipantsPrevus: 8,
    enrollments: [inscrit("Dupont", CLIENT), inscrit("Martin", CLIENT), inscrit("Durand", AUTRE)],
    montantHtCents: 150_000,
    opcoSubrogation: true,
    numeroDossierOpco: "D-1",
    priseEnChargeMontantCents: null,
    priseEnChargeUnite: null,
    priseEnChargePlafondFormationCents: null,
    priseEnChargePlafondAnnuelCents: null,
    devis: null,
    formationSnapshot: null,
    formation: {
      objectifsPedagogiques: ["Utiliser l'IA"],
      dureeHeures: 7,
      offreSite: { publicViseFr: "Dirigeants" },
    },
    client: {
      raisonSociale: "Entreprise A",
      siret: "00000000000001",
      adresse: "3 rue du Client",
      contactNom: "Contact A",
      contactEmail: null,
      opco: null,
      opcoIdentifie: null,
      opcoNumeroAdherent: null,
    },
    ...over,
  };
}

let dernier: React.ReactElement<{ data: Record<string, unknown> }> | null = null;
const data = (): Record<string, unknown> => {
  if (dernier === null) throw new Error("aucune pièce construite");
  return dernier.props.data;
};

beforeEach(() => {
  vi.clearAllMocks();
  dernier = null;
  fusions.mockResolvedValue([]);
  (getOrganismeIdentite as ReturnType<typeof vi.fn>).mockResolvedValue(IDENTITE);
  generer.mockImplementation(async (input: { buildElement: (n: string) => React.ReactElement }) => {
    dernier = input.buildElement("AXI-DOC-TEST") as typeof dernier;
    return { id: "doc-1", numero: "AXI-DOC-TEST" };
  });
});

/** Des identifiants d'inscription, jamais un nom : ceux des seuls salariés du client. */
const PERIMETRE = {
  perimetreEntreprise: {
    clientId: CLIENT,
    inscriptions: ["inscription-Dupont", "inscription-Martin"],
  },
};

describe.each([
  ["bipartite", produireConvention],
  ["tripartite", produireConventionTripartite],
])("convention %s", (_nom, produire) => {
  it("🔴 INTER : ne nomme que les salariés du client, avec leur seul effectif", async () => {
    findUnique.mockResolvedValue(session());
    expect((await produire("s-1")).ok).toBe(true);
    expect(data()["stagiairesNommes"]).toEqual([
      "DUPONT Alex (Assistant)",
      "MARTIN Alex (Assistant)",
    ]);
    expect(data()["effectif"]).toBe(2);
    expect(data()["ecartEffectif"]).toBeNull();
    expect(JSON.stringify(data())).not.toContain("DURAND");
    expect(generer.mock.calls[0]![0].metadata).toEqual(PERIMETRE);
  });

  it("🔴 INTER : un inscrit sans entreprise fait refuser, avec quoi saisir", async () => {
    findUnique.mockResolvedValue(
      session({ enrollments: [inscrit("Dupont", CLIENT), inscrit("Petit", null)] }),
    );
    const r = await produire("s-1");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.motif).toContain("Indiquez l'entreprise de : Alex Petit");
    // Le journal du worker ne porte aucun nom de personne.
    expect(r.motifJournal).toBeDefined();
    expect(r.motifJournal).not.toContain("Petit");
    expect(generer).not.toHaveBeenCalled();
  });

  it("INTER : un inscrit sorti, ou qui finance lui-même, ne bloque pas et n'est pas nommé", async () => {
    findUnique.mockResolvedValue(
      session({
        enrollments: [
          inscrit("Dupont", CLIENT),
          inscrit("Petit", null, { statut: "abandon" }),
          inscrit("Moreau", null, { financementType: "cpf" }),
        ],
      }),
    );
    expect((await produire("s-1")).ok).toBe(true);
    expect(data()["stagiairesNommes"]).toEqual(["DUPONT Alex (Assistant)"]);
    expect(data()["effectif"]).toBe(1);
  });

  it("INTER : aucun salarié du client inscrit → refus, jamais l'effectif de la session", async () => {
    findUnique.mockResolvedValue(session({ enrollments: [inscrit("Durand", AUTRE)] }));
    const r = await produire("s-1");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.motif).toContain("Entreprise A");
    expect(r.motif).not.toContain("Durand");
    expect(generer).not.toHaveBeenCalled();
  });

  it("🔴 INTER : le prix est la somme des sièges des salariés actifs du client", async () => {
    findUnique.mockResolvedValue(
      session({
        enrollments: [
          inscrit("Dupont", CLIENT),
          inscrit("Martin", CLIENT, { montantHtCents: 120_000 }),
          inscrit("Sorti", CLIENT, { statut: "abandon" }),
          inscrit("Durand", AUTRE),
        ],
      }),
    );
    await produire("s-1");
    // 1 500 € (prix de siège de la session) + 1 200 € (siège saisi sur l'inscription).
    expect(data()["prixHt"]).toBe(2700);
  });

  it("🔴 INTER : une fiche fusionnée est la même entreprise, dans les deux sens", async () => {
    fusions.mockImplementation(async (q: { where: { absorbeId: { in: string[] } } }) =>
      q.where.absorbeId.in.includes("ancienne-a")
        ? [{ absorbeId: "ancienne-a", absorbantId: CLIENT }]
        : [],
    );
    findUnique.mockResolvedValue(
      session({ enrollments: [inscrit("Dupont", CLIENT), inscrit("Martin", "ancienne-a")] }),
    );
    expect((await produire("s-1")).ok).toBe(true);
    expect(data()["effectif"]).toBe(2);

    findUnique.mockResolvedValue(
      session({ clientId: "ancienne-a", enrollments: [inscrit("Dupont", CLIENT)] }),
    );
    expect((await produire("s-1")).ok).toBe(true);
    // La pièce reste rattachée à la fiche d'origine de la session.
    expect(generer.mock.lastCall![0].refs.clientId).toBe("ancienne-a");
  });

  it("🔴 INTER : fusions incohérentes → refus motivé, rien n'est produit", async () => {
    fusions.mockImplementation(async (q: { where: { absorbeId: { in: string[] } } }) =>
      [
        { absorbeId: CLIENT, absorbantId: AUTRE },
        { absorbeId: AUTRE, absorbantId: CLIENT },
      ].filter((f) => q.where.absorbeId.in.includes(f.absorbeId)),
    );
    findUnique.mockResolvedValue(session());
    const r = await produire("s-1");
    expect(!r.ok && r.motif).toContain("fusions");
    expect(generer).not.toHaveBeenCalled();
  });

  it("INTRA : le montant de la session, sans lire les fusions", async () => {
    findUnique.mockResolvedValue(
      session({
        interEntreprises: false,
        enrollments: [inscrit("Dupont", null, { montantHtCents: 1 }), inscrit("Durand", AUTRE)],
      }),
    );
    await produire("s-1");
    expect(data()["prixHt"]).toBe(1500);
    expect(generer.mock.calls[0]![0].metadata).toBeUndefined();
    expect(fusions).not.toHaveBeenCalled();
  });

  it("INTRA : tous les inscrits, l'effectif prévu et l'écart, comme avant", async () => {
    findUnique.mockResolvedValue(
      session({
        interEntreprises: false,
        enrollments: [inscrit("Dupont", null), inscrit("Durand", AUTRE)],
      }),
    );
    expect((await produire("s-1")).ok).toBe(true);
    expect(data()["stagiairesNommes"]).toEqual([
      "DUPONT Alex (Assistant)",
      "DURAND Alex (Assistant)",
    ]);
    expect(data()["effectif"]).toBe(8);
    expect(data()["ecartEffectif"]).toContain("Effectif prévu : 8. 2 stagiaires");
  });

  it("INTRA sans inscrit : la phrase « à désigner » reste imprimée", async () => {
    findUnique.mockResolvedValue(session({ interEntreprises: false, enrollments: [] }));
    expect((await produire("s-1")).ok).toBe(true);
    expect(data()["stagiairesADesigner"]).toContain("à désigner par le client");
    expect(data()["effectif"]).toBe(8);
  });

  it("la requête lit l'employeur de l'inscription et le caractère inter", async () => {
    findUnique.mockResolvedValue(session());
    await produire("s-1");
    const { select } = findUnique.mock.calls[0]![0];
    expect(select.interEntreprises).toBe(true);
    expect(select.financementType).toBe(true);
    expect(select.enrollments.select.clientId).toBe(true);
    expect(select.enrollments.select.financementType).toBe(true);
    expect(select.enrollments.select.montantHtCents).toBe(true);
  });
});

describe("convention tripartite : prise en charge et reste à charge", () => {
  const bareme = { priseEnChargeMontantCents: 50_000, priseEnChargeUnite: "euro_formation" };

  it("🔴 INTER : sur les seuls salariés du client, jamais l'effectif de la session", async () => {
    findUnique.mockResolvedValue(session(bareme));
    await produireConventionTripartite("s-1");
    expect(data()["prixHt"]).toBe(3000);
    expect(data()["montantPrisEnCharge"]).toBe(1000);
    expect(data()["resteAChargeClient"]).toBe(2000);
  });

  it("INTRA : sur l'effectif prévu, comme avant", async () => {
    findUnique.mockResolvedValue(
      session({ ...bareme, montantHtCents: 500_000, interEntreprises: false }),
    );
    await produireConventionTripartite("s-1");
    expect(data()["montantPrisEnCharge"]).toBe(4000);
    expect(data()["resteAChargeClient"]).toBe(1000);
  });
});

describe("kit OPCO", () => {
  const noms = () =>
    (data()["ventilation"] as Array<{ nomParticipant: string }>).map((v) => v.nomParticipant);

  it("🔴 INTER : seulement les salariés du client, chacun à son prix de siège", async () => {
    findUnique.mockResolvedValue(session());
    expect((await produireKitOpco("s-1")).ok).toBe(true);
    expect(noms()).toEqual(["Alex Dupont", "Alex Martin"]);
    // 1 500 € est un prix de SIÈGE : deux sièges, sans division par l'effectif.
    expect(data()["totalResteAChargeCents"]).toBe(300_000);
    // Périmètre relu avant tout envoi du kit à l'entreprise.
    expect(generer.mock.calls[0]![0].metadata).toEqual(PERIMETRE);
  });

  it("🔴 INTER : un inscrit sans entreprise fait refuser", async () => {
    findUnique.mockResolvedValue(
      session({ enrollments: [inscrit("Dupont", CLIENT), inscrit("Petit", null)] }),
    );
    const r = await produireKitOpco("s-1");
    expect(r.ok).toBe(false);
    expect(generer).not.toHaveBeenCalled();
  });

  it("INTRA : toutes les lignes, comme avant", async () => {
    findUnique.mockResolvedValue(session({ interEntreprises: false }));
    expect((await produireKitOpco("s-1")).ok).toBe(true);
    expect(noms()).toEqual(["Alex Dupont", "Alex Martin", "Alex Durand"]);
    expect(data()["totalResteAChargeCents"]).toBe(150_000);
    expect(generer.mock.calls[0]![0].metadata).toBeUndefined();
  });
});
