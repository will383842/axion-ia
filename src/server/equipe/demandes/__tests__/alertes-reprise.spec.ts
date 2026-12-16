/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ actif: true, lignes: [] as Array<Record<string, unknown>> }));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: async () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterDemandeNonRappelee: vi.fn(),
}));

import { passerAlertesDemandes } from "../alertes-reprise";

// Lundi 14/12/2026, Paris.
const REPRISE = new Date("2026-12-14T09:00:00.000Z");
const UNE_HEURE_APRES = new Date("2026-12-14T10:00:00.000Z");
const TROIS_HEURES_APRES = new Date("2026-12-14T12:00:00.000Z");

function ligne(extra: Record<string, unknown> = {}) {
  return {
    id: "d1",
    submissionId: "s1",
    memberId: "m1",
    informe: "avec_coordonnees",
    creeAt: new Date("2026-12-14T03:00:00.000Z"),
    transmiseAt: null,
    fenetreRappelFinAt: REPRISE,
    rappelPersonneAt: null,
    repriseAt: REPRISE,
    repriseMotif: "echeance",
    rappelAxionAt: null,
    rappelAxionIssue: null,
    relance1At: null,
    relance2At: null,
    relancesMotif: null,
    calendlyEventId: null,
    issue: "en_cours",
    ...extra,
  };
}

const findMany = vi.fn();
function db() {
  return {
    teamMemberDemande: {
      findMany: (a: unknown) => {
        findMany(a);
        return Promise.resolve(h.lignes);
      },
    },
    submission: { findMany: async () => [{ id: "s1", companyName: "Boulangerie Martin" }] },
    teamMember: { findMany: async () => [{ id: "m1", firstName: "Camille" }] },
  } as never;
}

beforeEach(() => {
  h.actif = true;
  h.lignes = [ligne()];
  vi.clearAllMocks();
});

describe("alertes Telegram d'une demande non rappelée", () => {
  it("à l'échéance : une alerte « reprise », prénom + entreprise + lien, aucune coordonnée", async () => {
    const alerter = vi.fn().mockResolvedValue("envoye");
    const r = await passerAlertesDemandes(UNE_HEURE_APRES, db(), alerter);
    expect(r).toEqual({ reprise: 1, nonRecontacte: 0 });
    expect(alerter).toHaveBeenCalledTimes(1);
    const arg = alerter.mock.calls[0]![0];
    expect(arg).toMatchObject({
      demandeId: "d1",
      etape: "reprise",
      prenomPersonne: "Camille",
      entreprise: "Boulangerie Martin",
    });
    expect(arg.lienConsole).toContain("collaborateurs/demandes/d1");
    expect(JSON.stringify(arg)).not.toMatch(/@|\+33|tel|siret/i);
  });

  it("2 h ouvrées après la reprise, toujours pas recontactée : seconde alerte", async () => {
    const alerter = vi.fn().mockResolvedValue("envoye");
    const r = await passerAlertesDemandes(TROIS_HEURES_APRES, db(), alerter);
    expect(r).toEqual({ reprise: 1, nonRecontacte: 1 });
    expect(alerter.mock.calls.map((c) => c[0].etape)).toEqual(["reprise", "non_recontacte"]);
  });

  it("idempotent : une alerte déjà partie (deja_envoye) n'est pas recomptée", async () => {
    const alerter = vi.fn().mockResolvedValue("deja_envoye");
    const r = await passerAlertesDemandes(TROIS_HEURES_APRES, db(), alerter);
    expect(r).toEqual({ reprise: 0, nonRecontacte: 0 });
  });

  it("jamais bloquant : un envoi qui lève n'interrompt ni les autres lignes ni le passage", async () => {
    h.lignes = [ligne({ id: "d1" }), ligne({ id: "d2" })];
    const alerter = vi
      .fn()
      .mockRejectedValueOnce(new Error("Telegram HS"))
      .mockResolvedValue("envoye");
    await expect(passerAlertesDemandes(UNE_HEURE_APRES, db(), alerter)).resolves.toEqual({
      reprise: 1,
      nonRecontacte: 0,
    });
  });

  it("base en erreur : résultat vide, aucune exception", async () => {
    const faux = {
      teamMemberDemande: { findMany: () => Promise.reject(new Error("base HS")) },
    } as never;
    await expect(passerAlertesDemandes(UNE_HEURE_APRES, faux, vi.fn())).resolves.toEqual({
      reprise: 0,
      nonRecontacte: 0,
    });
  });

  it("interrupteur fenêtre de rappel éteint : aucune lecture", async () => {
    h.actif = false;
    const alerter = vi.fn();
    await passerAlertesDemandes(UNE_HEURE_APRES, db(), alerter);
    expect(findMany).not.toHaveBeenCalled();
    expect(alerter).not.toHaveBeenCalled();
  });

  it("la lecture exclut rappelées, visio, issues closes et motifs autres que échéance / e-mail non remis", async () => {
    await passerAlertesDemandes(UNE_HEURE_APRES, db(), vi.fn());
    expect(findMany.mock.calls[0]![0].where).toMatchObject({
      repriseMotif: { in: ["echeance", "email_non_remis"] },
      rappelPersonneAt: null,
      rappelAxionAt: null,
      calendlyEventId: null,
      issue: "en_cours",
    });
  });
});

describe("le worker lance les alertes après la reprise", () => {
  it("passerReprise appelle passerAlertesDemandes", () => {
    const w = readFileSync(
      join(process.cwd(), "src/server/queue/workers/apporteur-crons-worker.ts"),
      "utf8",
    );
    expect(w.indexOf("passerAlertesDemandes(")).toBeGreaterThan(
      w.indexOf("passerRepriseDemandes("),
    );
  });
});
