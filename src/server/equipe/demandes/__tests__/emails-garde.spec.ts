// Émetteurs des e-mails garde (lot L5) : interrupteurs éteints = aucun envoi, aucune écriture.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  actif: vi.fn(),
  envoyer: vi.fn(),
  enqueue: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    gardeDemandes: "equipe.garde_demandes",
    gardeTemoinClient: "equipe.garde_temoin_client",
  },
  interrupteurEquipeActif: m.actif,
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: m.envoyer }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMemberDemande: { updateMany: m.updateMany } } }));

import { envoyerEmailApporteurGarde, envoyerEmailClientGarde } from "../emails-garde";

const ID = "11111111-2222-4333-8444-555555555555";
const donnees = {
  entreprise: "Atelier Démo",
  contact: "Camille Démo",
  limite: "18 h 00",
  dateFin: "14 février 2027",
  creneauCourt: "jeudi matin",
  creneauLong: "jeudi matin (17 décembre)",
};

function interrupteurs(garde: boolean, temoin: boolean) {
  m.actif.mockImplementation(async (cle: string) =>
    cle === "equipe.garde_demandes" ? garde : temoin,
  );
}

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "secret-de-test-assez-long");
  for (const f of Object.values(m)) f.mockReset();
  m.envoyer.mockResolvedValue("envoye");
  m.enqueue.mockResolvedValue({ enqueued: true });
  m.updateMany.mockResolvedValue({ count: 1 });
  interrupteurs(true, true);
});

describe("e-mails du collaborateur", () => {
  it("tout éteint : aucun e-mail, aucune écriture", async () => {
    interrupteurs(false, false);
    for (const gabarit of [
      "garde-collaborateur-arrivee",
      "garde-collaborateur-rappel",
      "garde-collaborateur-reprise",
      "garde-collaborateur-creneau",
      "garde-collaborateur-derogation",
      "garde-collaborateur-annulee",
    ] as const) {
      expect(
        await envoyerEmailApporteurGarde({
          gabarit,
          apporteurId: ID,
          destinataire: "a@b.fr",
          demandeId: ID,
          donnees,
        }),
      ).toBe("interrupteur-eteint");
    }
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("allumé : un job par gabarit et par demande, sans donnée personnelle dans l'identifiant", async () => {
    const r = await envoyerEmailApporteurGarde({
      gabarit: "garde-collaborateur-arrivee",
      apporteurId: ID,
      destinataire: "a@b.fr",
      demandeId: ID,
      donnees,
    });
    expect(r).toBe("envoye");
    expect(m.envoyer.mock.calls[0]![0].jobId).toBe(`garde-collaborateur-arrivee-${ID}`);
  });

  it("« créneau choisi » suit aussi l'interrupteur du client", async () => {
    interrupteurs(true, false);
    expect(
      await envoyerEmailApporteurGarde({
        gabarit: "garde-collaborateur-creneau",
        apporteurId: ID,
        destinataire: "a@b.fr",
        demandeId: ID,
        donnees,
      }),
    ).toBe("interrupteur-eteint");
  });

  it("données manquantes : rien ne part", async () => {
    expect(
      await envoyerEmailApporteurGarde({
        gabarit: "garde-collaborateur-reprise",
        apporteurId: ID,
        destinataire: "a@b.fr",
        demandeId: ID,
        donnees: { entreprise: "X" },
      }),
    ).toBe("donnees-manquantes");
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("réservation annulée : ne part pas tant que l'article d'avenant n'est pas fixé", async () => {
    expect(
      await envoyerEmailApporteurGarde({
        gabarit: "garde-collaborateur-annulee",
        apporteurId: ID,
        destinataire: "a@b.fr",
        demandeId: ID,
        donnees,
      }),
    ).toBe("article-a-fixer");
    expect(m.envoyer).not.toHaveBeenCalled();
  });
});

describe("e-mails du client", () => {
  const e = {
    demandeId: ID,
    destinataire: "client@exemple.invalid",
    recueAt: new Date(),
    donnees: { prenom: "Camille", collaborateur: "Dominique", appelLe: "aujourd'hui à 14 h 20" },
  };

  it("éteint : ni lien, ni écriture, ni envoi", async () => {
    interrupteurs(true, false);
    expect(await envoyerEmailClientGarde({ gabarit: "garde-client-temoin", ...e })).toBe(
      "interrupteur-eteint",
    );
    interrupteurs(false, true);
    expect(await envoyerEmailClientGarde({ gabarit: "garde-client-message", ...e })).toBe(
      "interrupteur-eteint",
    );
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("témoin : marqueur posé sous condition, lien signé « rien_recu », rejeu = « deja »", async () => {
    expect(await envoyerEmailClientGarde({ gabarit: "garde-client-temoin", ...e })).toBe("envoye");
    expect(m.updateMany.mock.calls[0]![0].where).toMatchObject({
      id: ID,
      clientTemoinEnvoyeAt: null,
    });
    const [gabarit, , , charge, options] = m.enqueue.mock.calls[0]!;
    expect(gabarit).toBe("garde-client-temoin");
    expect(charge.lien).toMatch(
      new RegExp(`^https?://[^/]+/fr/demande/${ID}/\\d+\\.[A-Za-z0-9_-]{43}$`),
    );
    expect(JSON.stringify(options)).not.toContain("client@exemple");
    m.updateMany.mockResolvedValue({ count: 0 });
    m.enqueue.mockClear();
    expect(await envoyerEmailClientGarde({ gabarit: "garde-client-temoin", ...e })).toBe("deja");
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("témoin non mis en file : le marqueur est retiré", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false });
    expect(await envoyerEmailClientGarde({ gabarit: "garde-client-temoin", ...e })).toBe(
      "indisponible",
    );
    expect(m.updateMany).toHaveBeenLastCalledWith({
      where: { id: ID },
      data: { clientTemoinEnvoyeAt: null },
    });
  });

  it("message laissé : lien « creneau », aucune écriture en base", async () => {
    expect(await envoyerEmailClientGarde({ gabarit: "garde-client-message", ...e })).toBe("envoye");
    expect(m.updateMany).not.toHaveBeenCalled();
    expect(m.enqueue.mock.calls[0]![3].lien).toContain(`/fr/demande/${ID}/`);
  });
});
