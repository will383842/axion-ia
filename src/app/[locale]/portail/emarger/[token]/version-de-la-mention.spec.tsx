/** La page d'émargement donne au formulaire, avec chaque mention, la version de CE texte. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ formulaire: vi.fn() }));

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("@/server/qualiopi/emargement/token-service", () => ({
  verifierToken: async () => ({ ok: true, enrollmentId: "e", tokenId: "t" }),
}));
vi.mock("@/server/qualiopi/emargement/portail-queries", () => ({
  lireFeuilleStagiaire: async () => ({
    enrollmentId: "e",
    stagiaireNom: "Noa Essai",
    formationIntitule: "Formation d'essai",
    organisme: "Organisme d'essai",
    creneaux: ["matin", "apres_midi"].map((demiJournee) => ({
      id: demiJournee,
      date: "2026-06-10",
      demiJournee,
      jourHeureDebut: "09:00",
      jourHeureFin: "17:00",
      jourLisible: "10 juin 2026",
      demiJourneeLisible: demiJournee,
      horaires: "09:00–17:00",
      formateurNom: "",
      dejaSigne: false,
    })),
  }),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Organisme d'essai" }),
}));
vi.mock("@/server/actions/qualiopi/emargement-public", () => ({
  signerDepuisPortailAction: vi.fn(),
}));
vi.mock("@/server/qualiopi/emargement/demi-journee/activation", () => ({
  emargementParDemiJourneePour: async () => false,
}));
vi.mock("@/server/qualiopi/emargement/demi-journee/lecture", () => ({
  inscriptionPorteUneAdaptation: async () => false,
}));
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => false }));
vi.mock("@/components/portail/EmargementForm", () => ({
  EmargementForm: (props: unknown) => {
    m.formulaire(props);
    return null;
  },
}));

import { mentionComplete, type VersionMention } from "@/server/qualiopi/emargement/mentions";
import EmargerPage from "./page";

beforeEach(() => vi.clearAllMocks());

it("chaque créneau porte la version qui rend exactement le texte affiché", async () => {
  renderToStaticMarkup(
    (await EmargerPage({ params: Promise.resolve({ locale: "fr", token: "t" }) })) as never,
  );
  const { creneaux } = m.formulaire.mock.calls[0]![0] as {
    creneaux: Array<{ demiJourneeLisible: string; mentions: string[]; mentionVersion: string }>;
  };
  expect(creneaux).toHaveLength(2);
  for (const c of creneaux) {
    expect(c.mentionVersion).toBe("v3");
    expect(c.mentions).toStrictEqual(
      mentionComplete(
        {
          formationIntitule: "Formation d'essai",
          jourLisible: "10 juin 2026",
          demiJourneeLisible: c.demiJourneeLisible,
          horaires: "09:00–17:00",
          organisme: "Organisme d'essai",
        },
        c.mentionVersion as VersionMention,
      ),
    );
  }
});
