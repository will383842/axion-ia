/**
 * L5d — « la session a changé », relu au départ : retenu si la session a changé depuis la
 * préparation ou si une inscription citée en est sortie ; base muette = l'erreur remonte.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  session: null as null | Record<string, unknown>,
  inscriptions: [] as Array<Record<string, unknown>>,
  panne: null as null | "session" | "inscriptions",
  contact: "rh@exemple.fr" as null | string,
  effaces: 0,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainingSession: {
      findUnique: async () => {
        if (etat.panne === "session") throw new Error("base muette");
        return etat.session;
      },
    },
    client: { findUnique: async () => ({ contactEmail: etat.contact }) },
    emailOpposition: {
      findFirst: async () => (etat.effaces > 0 ? { effacementDemandeLe: new Date() } : null),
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

const stagiaire = (over: Record<string, unknown> = {}) => ({
  deletedAt: null,
  email: "rh@exemple.fr",
  prenom: "Dana",
  nom: "Petit",
  ...over,
});

const inscrit = (over: Record<string, unknown> = {}) => ({
  sessionId: "s1",
  statut: "planifiee",
  clientId: "c-a",
  trainee: stagiaire(),
  ...over,
});

const second = (over: Record<string, unknown> = {}) =>
  inscrit({ trainee: stagiaire({ prenom: "Lou", nom: "Roux" }), ...over });

const job = (template: string, payload: Record<string, unknown> = {}) => ({
  template,
  to: "rh@exemple.fr",
  payload: {
    cas: "modification",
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
    etat.inscriptions = nom === ENTREPRISE ? [inscrit(), second()] : [inscrit()];
    etat.panne = null;
    etat.contact = "rh@exemple.fr";
    etat.effaces = 0;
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
    ["date d'une journée", { jours: [JOUR("2026-11-09"), JOUR("2026-11-11")] }],
    [
      "heure de fin d'une journée",
      { jours: [{ ...JOUR("2026-11-10"), heureFin: "18:00" }, JOUR("2026-11-11")] },
    ],
    [
      "formateur d'une journée",
      { jours: [{ ...JOUR("2026-11-10"), trainerId: "f2" }, JOUR("2026-11-11")] },
    ],
    ["journée ajoutée", { jours: [...BASE.jours, JOUR("2026-11-12")] }],
    ["journée retirée", { jours: [JOUR("2026-11-10")] }],
    ["type de lieu", { lieuType: "distanciel" }],
    ["adresse", { lieuAdresse: "1 rue des Iris" }],
    ["code postal", { lieuCodePostal: "69001" }],
    ["ville", { lieuVille: "Lyon" }],
    ["salle", { lieuSalle: "B2" }],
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
    ["stagiaire effacé", { trainee: stagiaire({ deletedAt: new Date() }) }],
  ])("inscription %s : retenu", async (_libelle, over) => {
    etat.inscriptions = [...etat.inscriptions.slice(1), inscrit(over)];
    await expect(lire(job(nom))).resolves.toBe(SORTIE);
  });

  const ADRESSE = "l'adresse du destinataire a changé";
  const viser = (adresse: string) => {
    if (nom === ENTREPRISE) etat.contact = adresse;
    else etat.inscriptions = [inscrit({ trainee: stagiaire({ email: adresse }) })];
  };

  it("adresse du destinataire différente : retenu", async () => {
    viser("autre@exemple.fr");
    await expect(lire(job(nom))).resolves.toBe(ADRESSE);
  });

  it("même adresse, casse et espaces différents : il part", async () => {
    viser(" RH@Exemple.FR ");
    await expect(lire(job(nom))).resolves.toBeNull();
  });

  it("sans destinataire : lève", async () => {
    await expect(lire({ ...job(nom), to: "" })).rejects.toThrow("destinataire absent");
  });

  it("annulation annoncée sur une session non annulée : retenu", async () => {
    await expect(lire(job(nom, { cas: "annulation" }))).resolves.toMatch("statut");
  });

  it("autre annonce sur une session annulée : retenu", async () => {
    etat.session = session({ statut: "annulee" });
    const annulee = empreinteEtatSession({ ...BASE, statut: "annulee" });
    await expect(lire(job(nom, { etat: annulee }))).resolves.toMatch("statut");
    await expect(lire(job(nom, { etat: annulee, cas: "annulation" }))).resolves.toBeNull();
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
    etat.inscriptions = [inscrit(), second({ clientId: "c-b" })];
    etat.panne = null;
    etat.contact = "rh@exemple.fr";
    etat.effaces = 0;
  });

  it("une inscription d'une autre entreprise : retenu", async () => {
    await expect(lire(job(ENTREPRISE))).resolves.toBe(SORTIE);
  });

  it("un stagiaire sans employeur en inter-entreprises n'est rattaché à personne", async () => {
    etat.inscriptions = [inscrit(), second({ clientId: null })];
    await expect(lire(job(ENTREPRISE))).resolves.toBe(SORTIE);
  });

  it("en intra, sans employeur sur l'inscription : l'entreprise de la session", async () => {
    etat.session = session({ interEntreprises: false, clientId: "c-a" });
    etat.inscriptions = [inscrit(), second({ clientId: null })];
    await expect(lire(job(ENTREPRISE))).resolves.toBeNull();
  });

  it("un nom de plus que d'inscriptions vérifiées : lève", async () => {
    await expect(lire(job(ENTREPRISE, { stagiaires: ["A", "B", "C"] }))).rejects.toThrow(
      "en désaccord",
    );
  });

  it("même nombre de noms, mais un autre nom : retenu", async () => {
    etat.inscriptions = [inscrit(), second()];
    await expect(
      lire(job(ENTREPRISE, { stagiaires: ["Dana Petit", "Sam Faure"] })),
    ).resolves.toMatch("nom d'un stagiaire");
  });

  it("l'ordre des noms ne compte pas", async () => {
    etat.inscriptions = [inscrit(), second()];
    await expect(
      lire(job(ENTREPRISE, { stagiaires: ["Lou Roux", "Dana Petit"] })),
    ).resolves.toBeNull();
  });

  it("inscription en double, ou noms non conformes : lève", async () => {
    etat.inscriptions = [inscrit()];
    await expect(lire(job(ENTREPRISE, { inscriptions: ["e1", "e1"] }))).rejects.toThrow(
      "en double",
    );
    await expect(lire(job(ENTREPRISE, { stagiaires: undefined }))).rejects.toThrow("non conformes");
    await expect(lire(job(ENTREPRISE, { stagiaires: ["Dana Petit", 3] }))).rejects.toThrow(
      "non conformes",
    );
  });

  it("un stagiaire nommé a demandé l'effacement : retenu, motif sans nom ni adresse", async () => {
    etat.inscriptions = [inscrit(), second()];
    etat.effaces = 1;
    await expect(lire(job(ENTREPRISE))).resolves.toBe(
      "un stagiaire cité a demandé l'effacement de ses données",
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
