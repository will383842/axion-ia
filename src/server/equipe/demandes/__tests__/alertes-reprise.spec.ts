/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  actif: true,
  lignes: [] as Array<Record<string, unknown>>,
  signaler: vi.fn(),
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: async () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterDemandeNonRappelee: vi.fn(),
  alerterRegistreApporteurInconnu: vi.fn(async () => "envoye"),
}));

vi.mock("@/features/apporteurs-reseau/signaler", () => ({
  signalerErreurReseau: (...a: unknown[]) => h.signaler(...a),
}));
vi.mock("../suivi-echecs-alertes", () => ({
  suivreEchecsAlertes: vi.fn(),
  cloreEchecsAlertes: vi.fn(),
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

  it("interrupteur éteint : l'état d'incident est clos en silence, sans suivi ; une clôture qui lève ne bloque pas", async () => {
    h.actif = false;
    const suivre = vi.fn();
    const clore = vi.fn().mockRejectedValue(new Error("redis"));
    await expect(
      passerAlertesDemandes(UNE_HEURE_APRES, db(), vi.fn(), suivre, clore),
    ).resolves.toEqual({ reprise: 0, nonRecontacte: 0 });
    expect(clore).toHaveBeenCalledTimes(1);
    expect(suivre).not.toHaveBeenCalled();
  });

  it("la lecture exclut rappelées, visio, issues closes et motifs autres que échéance / e-mail non remis", async () => {
    await passerAlertesDemandes(UNE_HEURE_APRES, db(), vi.fn());
    expect(findMany.mock.calls[0]![0].where).toMatchObject({
      repriseMotif: { in: ["echeance", "email_non_remis", "sans_fenetre"] },
      rappelPersonneAt: null,
      rappelAxionAt: null,
      calendlyEventId: null,
      issue: "en_cours",
    });
  });
});

describe("long week-end férié : la seconde alerte part quand même (B1)", () => {
  /** Base factice qui applique la fenêtre de `repriseAt` comme le ferait Prisma. */
  function dbFiltre(lignes: Array<Record<string, unknown>>) {
    return {
      teamMemberDemande: {
        findMany: (a: { where: { repriseAt: { gte: Date; lte: Date } } }) =>
          Promise.resolve(
            lignes.filter((l) => {
              const t = (l.repriseAt as Date).getTime();
              return t >= a.where.repriseAt.gte.getTime() && t <= a.where.repriseAt.lte.getTime();
            }),
          ),
      },
      submission: { findMany: async () => [{ id: "s1", companyName: "Boulangerie Martin" }] },
      teamMember: { findMany: async () => [{ id: "m1", firstName: "Camille" }] },
    } as never;
  }

  it("veille de Noël 2026 : reprise jeu. 24/12 18 h, 2 h ouvrées plus tard = lun. 28/12 10 h → exactement une alerte non_recontacte", async () => {
    // 24/12/2026 18:00 Paris (UTC+1) = 17:00Z ; 25/12 férié, 26-27 week-end ; 28/12 10:00 Paris = 09:00Z.
    const reprise = new Date("2026-12-24T17:00:00.000Z");
    const lignes = [ligne({ repriseAt: reprise, fenetreRappelFinAt: reprise })];
    const dejaParties = new Set<string>();
    const alerter = vi.fn(async (e: { demandeId: string; etape: string }) => {
      const cle = `${e.etape}-${e.demandeId}`;
      if (dejaParties.has(cle)) return "deja_envoye";
      dejaParties.add(cle);
      return "envoye";
    });
    // Passages toutes les 5 minutes sur l'heure qui suit l'échéance.
    for (
      let t = Date.parse("2026-12-28T08:30:00.000Z");
      t <= Date.parse("2026-12-28T10:30:00.000Z");
      t += 5 * 60_000
    ) {
      await passerAlertesDemandes(new Date(t), dbFiltre(lignes), alerter as never);
    }
    const etapes = alerter.mock.calls.map((c) => c[0].etape);
    expect(dejaParties.has("non_recontacte-d1")).toBe(true);
    expect(etapes.filter((e) => e === "non_recontacte").length).toBeGreaterThan(0);
    expect([...dejaParties].filter((c) => c.startsWith("non_recontacte"))).toHaveLength(1);
  });

  it("la lecture couvre au moins 5 jours civils (la clé Redis en dure 7 : aucun doublon)", async () => {
    await passerAlertesDemandes(UNE_HEURE_APRES, db(), vi.fn());
    const { gte } = findMany.mock.calls[0]![0].where.repriseAt;
    expect(UNE_HEURE_APRES.getTime() - gte.getTime()).toBeGreaterThanOrEqual(5 * 86_400_000);
    expect(UNE_HEURE_APRES.getTime() - gte.getTime()).toBeLessThan(7 * 86_400_000);
  });
});

describe("motif transmis à l'alerte (C2)", () => {
  it("reprise `email_non_remis` : le motif est passé", async () => {
    h.lignes = [ligne({ repriseMotif: "email_non_remis" })];
    const alerter = vi.fn().mockResolvedValue("envoye");
    await passerAlertesDemandes(UNE_HEURE_APRES, db(), alerter);
    expect(alerter.mock.calls[0]![0]).toMatchObject({ etape: "reprise", motif: "email_non_remis" });
  });
  it("reprise `echeance` : motif « echeance »", async () => {
    const alerter = vi.fn().mockResolvedValue("envoye");
    await passerAlertesDemandes(UNE_HEURE_APRES, db(), alerter);
    expect(alerter.mock.calls[0]![0]).toMatchObject({ motif: "echeance" });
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

describe("demande sans fenêtre de rappel (B2)", () => {
  // Réception lundi 14/12/2026 10 h Paris = 09:00Z (reprise = réception).
  const sans = () => [ligne({ repriseMotif: "sans_fenetre", creeAt: REPRISE })];
  it("2 h 01 ouvrées après la réception : 1 non_recontacte, 0 reprise", async () => {
    h.lignes = sans();
    const alerter = vi.fn().mockResolvedValue("envoye");
    const r = await passerAlertesDemandes(new Date("2026-12-14T11:01:00.000Z"), db(), alerter);
    expect(r).toEqual({ reprise: 0, nonRecontacte: 1 });
    expect(alerter.mock.calls.map((c) => c[0].etape)).toEqual(["non_recontacte"]);
  });
  it("1 h 59 après la réception : aucune alerte", async () => {
    h.lignes = sans();
    const alerter = vi.fn().mockResolvedValue("envoye");
    const r = await passerAlertesDemandes(new Date("2026-12-14T10:59:00.000Z"), db(), alerter);
    expect(r).toEqual({ reprise: 0, nonRecontacte: 0 });
    expect(alerter).not.toHaveBeenCalled();
  });
});

describe("erreurs signalées à Sentry, sans donnée personnelle, sans bloquer", () => {
  it("un envoi qui lève : étape nommée, aucun nom d'entreprise ni de personne dans le signalement", async () => {
    const alerter = vi.fn().mockRejectedValue(new Error("Boulangerie Martin Camille a@b.fr"));
    await passerAlertesDemandes(UNE_HEURE_APRES, db(), alerter);
    expect(h.signaler).toHaveBeenCalledWith("demandes-alertes : ligne", expect.any(Error));
    expect(h.signaler.mock.calls[0]![0]).not.toMatch(/Martin|Camille|@/);
  });
  it("lecture en erreur : signalée (étape « passage »), résultat vide", async () => {
    const faux = {
      teamMemberDemande: { findMany: () => Promise.reject(new Error("base HS")) },
    } as never;
    await passerAlertesDemandes(UNE_HEURE_APRES, faux, vi.fn());
    expect(h.signaler).toHaveBeenCalledWith("demandes-alertes : passage", expect.any(Error));
  });
  it("table absente (P2021) : sans bruit", async () => {
    const faux = {
      teamMemberDemande: {
        findMany: () => Promise.reject(Object.assign(new Error("x"), { code: "P2021" })),
      },
    } as never;
    await passerAlertesDemandes(UNE_HEURE_APRES, faux, vi.fn());
    expect(h.signaler).not.toHaveBeenCalled();
  });
  it("le suivi reçoit les issues du passage (envoyé, échec)", async () => {
    const suivre = vi.fn();
    const alerter = vi.fn().mockResolvedValueOnce("echec").mockResolvedValue("envoye");
    await passerAlertesDemandes(TROIS_HEURES_APRES, db(), alerter, suivre);
    expect(suivre.mock.calls[0]![0]).toEqual(["echec", "envoye"]);
  });
  it("un suivi qui lève ne bloque pas le passage", async () => {
    const suivre = vi.fn().mockRejectedValue(new Error("redis"));
    const alerter = vi.fn().mockResolvedValue("envoye");
    await expect(passerAlertesDemandes(UNE_HEURE_APRES, db(), alerter, suivre)).resolves.toEqual({
      reprise: 1,
      nonRecontacte: 0,
    });
  });
});
