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
  prisma: { trainingSession: { findUnique: vi.fn() } },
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
  extra: { statut?: string; financementType?: string | null } = {},
) {
  return {
    statut: extra.statut ?? "planifiee",
    clientId,
    financementType: extra.financementType ?? null,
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
  (getOrganismeIdentite as ReturnType<typeof vi.fn>).mockResolvedValue(IDENTITE);
  generer.mockImplementation(async (input: { buildElement: (n: string) => React.ReactElement }) => {
    dernier = input.buildElement("AXI-DOC-TEST") as typeof dernier;
    return { id: "doc-1", numero: "AXI-DOC-TEST" };
  });
});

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

  it("INTER : le montant imprimé n'est pas modifié par ce correctif", async () => {
    findUnique.mockResolvedValue(session());
    await produire("s-1");
    expect(data()["prixHt"]).toBe(1500);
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
  });
});

describe("kit OPCO", () => {
  const noms = () =>
    (data()["ventilation"] as Array<{ nomParticipant: string }>).map((v) => v.nomParticipant);

  it("🔴 INTER : seulement les salariés du client, sans changer la part de chacun", async () => {
    findUnique.mockResolvedValue(session());
    expect((await produireKitOpco("s-1")).ok).toBe(true);
    expect(noms()).toEqual(["Alex Dupont", "Alex Martin"]);
    // 1 500 € partagés entre les TROIS inscrits : 500 € chacun, deux lignes imprimées.
    expect(data()["totalResteAChargeCents"]).toBe(100_000);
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
  });
});
