/**
 * @vitest-environment node
 */
// Les résultats d'envoi des e-mails d'appel sont lus et tracés (constats 1 à 3) ; les refus des gestes de l'avenant
// sont tracés (constat 4, fichier voisin). Chaque test rougit si l'on retire la lecture du résultat.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  evenement: vi.fn(async () => ({})),
  alerter: vi.fn(async () => undefined),
  emettreCoordonnees: vi.fn(),
  emettreRappeler: vi.fn(),
  emettreDelaiFini: vi.fn(),
  emettreAttribuee: vi.fn(),
  emettreReponseClient: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: {
      findFirst: vi.fn(async () => ({ id: "d1", memberId: "m1" })),
      findUnique: vi.fn(async () => null),
    },
    teamMemberEvent: { create: m.evenement },
    submission: { findUnique: vi.fn(async () => null) },
  },
}));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({ alerterUrgent: m.alerter }));
vi.mock("@/server/queue/queues", () => ({ emailsQueue: null, enqueueEmail: vi.fn() }));
vi.mock("../reception-en-service", () => ({
  emissionAppelPermise: vi.fn(async () => true),
  receptionAppelEnService: vi.fn(async () => true),
}));
vi.mock("../emetteurs-appel", () => ({
  REGIME_APPEL: "appel_v4",
  emettreCoordonnees: m.emettreCoordonnees,
  emettreRappeler: m.emettreRappeler,
  emettreDelaiFini: m.emettreDelaiFini,
  emettreReservee: vi.fn(),
  emettreAttribuee: m.emettreAttribuee,
  emettreReponseClient: m.emettreReponseClient,
  mettreEnFileMessageClient: vi.fn(),
}));

import { apresEssai, apresPrise, apresReprise } from "../messages-gestes-appel";
import { ACTION_EMAIL_NON_PARTI, tracerIssueEmission } from "../trace-emission";

beforeEach(() => vi.clearAllMocks());

const prise = {
  demandeId: "d1",
  apporteurId: "a1",
  submissionId: "s1",
  limite: new Date(),
  maintenant: new Date(),
};

describe("constat 3 : les gestes de l'appel gardent le résultat de l'émetteur", () => {
  it("« indisponible » laisse une ligne de fiche et une alerte", async () => {
    m.emettreCoordonnees.mockResolvedValue("indisponible");
    await apresPrise(prise);
    expect(m.evenement).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: ACTION_EMAIL_NON_PARTI,
        details: {
          demandeId: "d1",
          gabarit: "demande-appel-coordonnees",
          resultat: "indisponible",
        },
      }),
    });
    expect(m.alerter).toHaveBeenCalled();
  });
  it("une exception de l'émetteur est tracée « echec » sans changer le geste", async () => {
    m.emettreRappeler.mockRejectedValue(new Error("x"));
    await expect(apresEssai({ ...prise, numero: 1 })).resolves.toBeUndefined();
    expect(m.evenement).toHaveBeenCalledWith({
      data: expect.objectContaining({
        details: expect.objectContaining({ gabarit: "demande-appel-rappeler", resultat: "echec" }),
      }),
    });
  });
  it("« mis en file » ne laisse rien", async () => {
    m.emettreDelaiFini.mockResolvedValue("mis-en-file");
    await apresReprise("d1");
    expect(m.evenement).not.toHaveBeenCalled();
    expect(m.alerter).not.toHaveBeenCalled();
  });
});

describe("trace d'une issue d'émission", () => {
  it("« ignore » est tracé sans alerte (règle ou interrupteur éteint)", async () => {
    await tracerIssueEmission({
      demandeId: "d1",
      gabarit: "demande-appel-attribuee",
      issue: "ignore",
    });
    expect(m.evenement).toHaveBeenCalledTimes(1);
    expect(m.alerter).not.toHaveBeenCalled();
  });
  it("constat 2 : la réponse du client garde son identifiant sur la ligne", async () => {
    await tracerIssueEmission({
      submissionId: "s1",
      gabarit: "demande-appel-reponse",
      issue: "indisponible",
      replyId: "r1",
    });
    expect(m.evenement).toHaveBeenCalledWith({
      data: expect.objectContaining({ details: expect.objectContaining({ replyId: "r1" }) }),
    });
  });
  it("ne lève jamais, même si la base échoue", async () => {
    m.evenement.mockRejectedValueOnce(new Error("base"));
    await expect(
      tracerIssueEmission({ demandeId: "d1", gabarit: "g", issue: "echec" }),
    ).resolves.toBeUndefined();
  });
});

describe("constat 1 : l'attribution depuis la console lit le résultat de l'e-mail", () => {
  it("le résultat de emettreAttribuee est gardé et tracé", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/features/apporteurs-reseau/affectation-forcee.ts", "utf8");
    expect(src).toMatch(/issue = await emettreAttribuee\(/);
    expect(src).toMatch(/tracerIssueEmission\(\{[^}]*demande-appel-attribuee/s);
    expect(src).toMatch(/phraseIssueEmission\(issue\)/);
  });
});

describe("constat 2 : la réponse du client à l'apporteur lit le résultat", () => {
  it("le résultat de emettreReponseClient est gardé et tracé, avec l'identifiant de la réponse", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(
      "src/features/admin-submissions/reponses-entrantes-contact.ts",
      "utf8",
    );
    expect(src).toMatch(/const issue = await emettreReponseClient\(/);
    expect(src).toMatch(/tracerIssueEmission\(\{[^}]*replyId: idReponse/s);
  });
});
