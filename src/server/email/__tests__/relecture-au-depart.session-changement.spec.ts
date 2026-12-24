/**
 * L5d — « la session a changé », relu au départ : retenu si la session a changé depuis la
 * préparation ou si une inscription citée en est sortie ; base muette = l'erreur remonte.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  session: null as null | Record<string, unknown>,
  inscriptions: [] as Array<Record<string, unknown>>,
  panne: null as null | "session" | "inscriptions",
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainingSession: {
      findUnique: async () => {
        if (etat.panne === "session") throw new Error("base muette");
        return etat.session;
      },
    },
    enrollment: {
      findMany: async () => {
        if (etat.panne === "inscriptions") throw new Error("base muette");
        return etat.inscriptions;
      },
    },
  },
}));

import { RELECTURES_AU_DEPART } from "@/server/email/relecture-au-depart";
import {
  empreinteEtatSession,
  type EtatSessionAnnonce,
} from "@/server/qualiopi/sessions/etat-annonce";

const JOUR = (date: string, heureDebut = "09:00") => ({
  date: new Date(date),
  heureDebut,
  heureFin: "17:00",
  trainerId: null,
});

const BASE: EtatSessionAnnonce = {
  statut: "planifiee",
  dateDebut: new Date("2026-11-10T08:00:00Z"),
  dateFin: new Date("2026-11-11T16:00:00Z"),
  jours: [JOUR("2026-11-10"), JOUR("2026-11-11")],
  lieuType: null,
  lieuIntitule: "Salle des Lilas",
  lieuAdresse: null,
  lieuCodePostal: null,
  lieuVille: null,
  lieuSalle: null,
  lieuVisioUrl: null,
  formateurPrincipalId: "f1",
};

const session = (over: Record<string, unknown> = {}) => ({
  ...BASE,
  interEntreprises: true,
  clientId: null,
  ...over,
});

const inscrit = (over: Record<string, unknown> = {}) => ({
  sessionId: "s1",
  statut: "planifiee",
  clientId: "c-a",
  trainee: { deletedAt: null },
  ...over,
});

const job = (template: string, payload: Record<string, unknown> = {}) => ({
  template,
  to: "rh@exemple.fr",
  payload: {
    sessionId: "s1",
    etat: empreinteEtatSession(BASE),
    inscriptions: template.endsWith("entreprise") ? ["e1", "e2"] : ["e1"],
    ...(template.endsWith("entreprise")
      ? { entrepriseId: "c-a", stagiaires: ["Dana Petit", "Lou Roux"] }
      : {}),
    ...payload,
  },
});

const STAGIAIRE = "session-changement-stagiaire";
const ENTREPRISE = "session-changement-entreprise";

const lire = (j: ReturnType<typeof job>) => RELECTURES_AU_DEPART.get(j.template)!(j);

const CHANGEE = "la session a changé depuis la préparation";
const SORTIE = "une inscription citée n'est plus à cette session";

describe.each([STAGIAIRE, ENTREPRISE])("%s relu au départ", (nom) => {
  beforeEach(() => {
    etat.session = session();
    etat.inscriptions = nom === ENTREPRISE ? [inscrit(), inscrit()] : [inscrit()];
    etat.panne = null;
  });

  it("rien n'a bougé : il part", async () => {
    await expect(lire(job(nom))).resolves.toBeNull();
  });

  it.each([
    ["statut", { statut: "annulee" }],
    ["date de début", { dateDebut: new Date("2026-11-12T08:00:00Z") }],
    ["date de fin", { dateFin: new Date("2026-11-12T16:00:00Z") }],
    ["horaire d'une journée", { jours: [JOUR("2026-11-10", "10:00"), JOUR("2026-11-11")] }],
    ["lieu", { lieuIntitule: "Salle des Iris" }],
    ["lien de visio", { lieuVisioUrl: "https://visio.exemple.invalid/a" }],
    ["formateur", { formateurPrincipalId: "f2" }],
  ])("session changée (%s) : retenu", async (_libelle, over) => {
    etat.session = session(over);
    await expect(lire(job(nom))).resolves.toBe(CHANGEE);
  });

  it("session disparue : retenu", async () => {
    etat.session = null;
    await expect(lire(job(nom))).resolves.toBe("la session n'existe plus");
  });

  it.each([
    ["sortie (abandon)", { statut: "abandon" }],
    ["exclue", { statut: "exclu" }],
    ["déplacée", { sessionId: "s2" }],
    ["stagiaire effacé", { trainee: { deletedAt: new Date() } }],
  ])("inscription %s : retenu", async (_libelle, over) => {
    etat.inscriptions = [...etat.inscriptions.slice(1), inscrit(over)];
    await expect(lire(job(nom))).resolves.toBe(SORTIE);
  });

  it("inscription supprimée : retenu", async () => {
    etat.inscriptions = etat.inscriptions.slice(1);
    await expect(lire(job(nom))).resolves.toBe(SORTIE);
  });

  it.each(["session", "inscriptions"] as const)(
    "base muette (%s) : l'erreur remonte, aucun motif de retenue",
    async (panne) => {
      etat.panne = panne;
      await expect(lire(job(nom))).rejects.toThrow("base muette");
    },
  );

  it.each([
    ["sans session", { sessionId: undefined }],
    ["sans état", { etat: undefined }],
    ["sans inscription", { inscriptions: [] }],
  ])("charge incomplète (%s) : lève, ne laisse pas partir", async (_libelle, payload) => {
    await expect(lire(job(nom, payload))).rejects.toThrow("charge inconnue");
  });
});

describe("un client ne voit jamais les stagiaires d'un autre", () => {
  beforeEach(() => {
    etat.session = session();
    etat.inscriptions = [inscrit(), inscrit({ clientId: "c-b" })];
    etat.panne = null;
  });

  it("une inscription d'une autre entreprise : retenu", async () => {
    await expect(lire(job(ENTREPRISE))).resolves.toBe(SORTIE);
  });

  it("un stagiaire sans employeur en inter-entreprises n'est rattaché à personne", async () => {
    etat.inscriptions = [inscrit(), inscrit({ clientId: null })];
    await expect(lire(job(ENTREPRISE))).resolves.toBe(SORTIE);
  });

  it("en intra, sans employeur sur l'inscription : l'entreprise de la session", async () => {
    etat.session = session({ interEntreprises: false, clientId: "c-a" });
    etat.inscriptions = [inscrit(), inscrit({ clientId: null })];
    await expect(lire(job(ENTREPRISE))).resolves.toBeNull();
  });

  it("un nom de plus que d'inscriptions vérifiées : lève", async () => {
    await expect(lire(job(ENTREPRISE, { stagiaires: ["A", "B", "C"] }))).rejects.toThrow(
      "en désaccord",
    );
  });

  it("charge sans entreprise, ou stagiaire avec deux inscriptions : lève", async () => {
    await expect(lire(job(ENTREPRISE, { entrepriseId: undefined }))).rejects.toThrow();
    await expect(lire(job(STAGIAIRE, { inscriptions: ["e1", "e2"] }))).rejects.toThrow();
  });
});

describe("empreinte de l'état annoncé", () => {
  it("ne dépend ni de l'ordre des journées lues, ni d'un champ vide contre absent", () => {
    expect(
      empreinteEtatSession({ ...BASE, jours: [...BASE.jours].reverse(), lieuVille: "  " }),
    ).toBe(empreinteEtatSession(BASE));
    expect(empreinteEtatSession(BASE)).toMatch(/^[0-9a-f]{16}$/);
  });
});
