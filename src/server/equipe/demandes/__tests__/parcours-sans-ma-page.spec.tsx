/**
 * @vitest-environment node
 */
// Parcours d'une personne qui n'a PAS rempli « Ma page » (page provisoire) : toute demande écrite depuis sa page
// reste chez Axion-IA.com, que l'interrupteur `equipe.informer_collaborateur` soit allumé ou non. Aucune coordonnée
// transmise, aucun e-mail à la personne, aucune promesse de 4 heures en son nom (page « Écrire à », accusé, FAQ).
import { render } from "@react-email/render";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  create: vi.fn(),
  evenement: vi.fn(),
  avenant: vi.fn(),
  apporteur: vi.fn(),
  interrupteur: vi.fn(),
  information: vi.fn(),
  opposee: vi.fn(),
  libre: vi.fn(),
  informer: vi.fn(),
  reprise: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { create: h.create, findUnique: vi.fn() },
    teamMemberEvent: { create: h.evenement },
    teamPageAvenant: { findFirst: h.avenant },
    apporteurReseau: { findUnique: h.apporteur },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { informerCollaborateur: "equipe.informer_collaborateur" },
  interrupteurEquipeActif: h.interrupteur,
}));
// Dossier actif par défaut : les contrôles de réception sont couverts par `reception-controles.spec.ts`.
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: async () => true,
}));
vi.mock("../reglages", () => ({ lireInformation: h.information }));
vi.mock("@/server/email/opposition", () => ({ estOpposee: h.opposee }));
vi.mock("../entreprise-libre", () => ({ entrepriseLibre: h.libre }));
vi.mock("../informer", () => ({ informerCollaborateur: h.informer }));
vi.mock("../fenetre", () => ({ reprendreSansFenetre: h.reprise }));

import { avecDonneesRendu } from "@/lib/email/templates/_layout";
import { ContactConfirmedEmail } from "@/lib/email/templates/contact-confirmed";
import { etapesApres, mentionTransmission, sousTitreEcrireA } from "@/lib/equipe/ecrire-a";
import { enregistrerDemandePage, type ArgsEnregistrerDemandePage } from "../enregistrer";

const args = (): ArgsEnregistrerDemandePage => ({
  submissionId: "11111111-1111-4111-8111-111111111111",
  membre: {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "marie-isere",
    prenom: "Marie",
    apporteurReseauId: "33333333-3333-4333-8333-333333333333",
    publicationConsentVersion: null,
    provisoire: true,
  },
  siret: "73282932000074",
  rappelSouhaite: true,
  contact: { nom: "Paul Martin", email: "paul@example.invalid", telephone: "0600000000" },
  message: "Bonjour, une question.",
  ville: "Lyon",
  entreprise: "Martin SARL",
});

beforeEach(() => {
  vi.clearAllMocks();
  h.information.mockResolvedValue({ etat: "active", motif: null, depuisAt: null });
  h.apporteur.mockResolvedValue({ email: "marie@example.invalid" });
  h.opposee.mockResolvedValue(false);
  h.libre.mockResolvedValue(true);
  h.avenant.mockResolvedValue({ id: "avenant-1" });
  h.create.mockResolvedValue({ id: "demande-1", transmiseAt: null });
  h.evenement.mockResolvedValue({});
  h.informer.mockResolvedValue({ informe: true, motif: "avec_coordonnees" });
});

describe("demande écrite depuis la page d'une personne sans « Ma page »", () => {
  it.each([true, false])(
    "interrupteur equipe.informer_collaborateur = %s : rien transmis, aucun e-mail à la personne",
    async (allume) => {
      h.interrupteur.mockResolvedValue(allume);
      const r = await enregistrerDemandePage(args());
      expect(r).toEqual({ informe: false, avecCoordonnees: false });
      const data = h.create.mock.calls[0]![0].data;
      expect(data.informe).toBe(allume ? "non_envoye_page_provisoire" : "non_envoye_interrupteur");
      expect(data).not.toHaveProperty("avenantPageId");
      // Aucune information à la personne : ni coordonnées, ni e-mail, ni fenêtre de 4 heures.
      expect(h.informer).not.toHaveBeenCalled();
      expect(h.avenant).not.toHaveBeenCalled();
    },
  );
});

describe("textes publics : aucune promesse au nom de la personne", () => {
  const INTERDIT =
    /4 heures|quatre heures|prévenu|est informé|a été informé|peut en être informé|SIRET/i;

  it("page « Écrire à » : sous-titre, étapes et mention, même si la promesse est permise", () => {
    const tout = [
      sousTitreEcrireA("Marie", "f", true, true),
      ...etapesApres("Marie", "f", true, true),
      mentionTransmission("Marie", true),
    ].join(" ");
    expect(tout).not.toMatch(INTERDIT);
    expect(tout).toMatch(/Axion-IA\.com/);
  });

  it("accusé de réception : Axion-IA.com seule reçoit et répond, aucune promesse de la personne", async () => {
    const payload = {
      contactName: "Paul Martin",
      civilite: "Monsieur",
      prenom: "Paul",
      nomFamille: "Martin",
      submissionId: "11111111-1111-4111-8111-111111111111",
      // Une demande provisoire n'est jamais « informée » (cf. enregistrerDemandePage : informe = false).
      equipe: {
        prenom: "Marie",
        accord: "f",
        informe: false,
        rappelSouhaite: true,
        depuis: "equipe-marie-isere-email",
      },
    };
    const t = await avecDonneesRendu(
      { oppositionHref: "https://axion-ia.com/fr/opposition?jeton=exemple", lienEspace: null },
      async () =>
        await render(<ContactConfirmedEmail locale="fr" payload={payload} />, { plainText: true }),
    );
    expect(t).toContain("Axion-IA.com a bien reçu votre message et vous répond.");
    expect(t).not.toMatch(/Marie|collaboratrice|4 heures|informée/);
  });
});
