// Lot A9 : la veille de l'annonce d'un challenge (préavis, veille, bilan, fin de série, état du passage).
// Messages internes seulement. Noms, dates et nombres INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const h = vi.hoisted(() => ({
  challenges: [] as Ligne[],
  apporteurs: [] as Ligne[],
  lignes: [] as Ligne[],
  journal: [] as Array<{ jobId: string; status: string }>,
  internes: [] as Array<{ gabarit: string; a: string; jobId: string; p: Record<string, string> }>,
  envois: [] as Ligne[],
  panne: new Set<string>(),
}));

const casse = (quoi: string) => {
  if (h.panne.has(quoi)) throw new Error("base injoignable");
};

vi.mock("@/lib/prisma", () => {
  type Where = Record<string, unknown> & { statut?: string | { in: string[] } };
  const filtre = (w: Where = {}) =>
    h.challenges.filter((c) => {
      const s = w.statut;
      if (typeof s === "string" && c["statut"] !== s) return false;
      if (typeof s === "object" && !s.in.includes(String(c["statut"]))) return false;
      const d = w["annonceDecision"];
      return d === undefined || c["annonceDecision"] === d;
    });
  return {
    prisma: {
      challengeApporteur: {
        findMany: async (a: { where?: Where }) => {
          // Les lectures de la veille seules : celle de l'envoi demande `a_envoyer`.
          if (a.where?.["annonceDecision"] !== "a_envoyer") casse("veille");
          return filtre(a.where);
        },
        findFirst: async () => {
          casse("veille");
          return (
            filtre({ statut: "publie" })
              .filter((c) => !c["suspenduLe"] && c["niveau"] !== "demarrage")
              .sort((a, b) => Number(b["finLe"]) - Number(a["finLe"]))[0] ?? null
          );
        },
        findUnique: async (a: { where: { id: string } }) =>
          h.challenges.find((c) => c["id"] === a.where.id) ?? null,
        updateMany: async (a: { where: Ligne; data: Ligne }) => {
          const c = h.challenges.find((x) => x["id"] === a.where["id"]);
          if (c) Object.assign(c, a.data);
          return { count: c ? 1 : 0 };
        },
      },
      apporteurReseau: {
        findMany: async () => {
          casse("apporteurs");
          return h.apporteurs;
        },
      },
      apporteurReseauOpposition: { findMany: async () => [] },
      apporteurControleRegistre: { findMany: async () => [] },
      challengePalier: { findMany: async () => [], count: async () => 0 },
      challengeAnnonce: {
        findMany: async (a: { where: { challengeId?: string } }) =>
          h.lignes.filter((l) => !a.where.challengeId || l["challengeId"] === a.where.challengeId),
        create: async (a: { data: Ligne }) => void h.lignes.push(a.data),
      },
      emailLog: {
        findMany: async (a: { where: { jobId: { in: string[] } } }) => {
          casse("journal");
          return h.journal.filter((j) => a.where.jobId.in.includes(j.jobId));
        },
      },
    },
  };
});
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: async (
    gabarit: string,
    a: string,
    _l: string,
    p: Record<string, string>,
    o: { jobId: string },
  ) => {
    h.internes.push({ gabarit, a, jobId: o.jobId, p });
    return { enqueued: true };
  },
}));
vi.mock("../commissions", () => ({
  dejaEnvoye: async (k: string) => h.internes.some((i) => i.jobId === k),
}));
vi.mock("../envois", () => ({
  envoyer: async (e: Ligne) => {
    h.envois.push(e);
    return "envoye";
  },
}));
vi.mock("../retrait", () => ({ idsRetires: async () => new Set() }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../jeton", () => ({ urlDossier: () => "https://exemple.test/dossier" }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));

import { etapeVeilleAnnonce } from "../challenge-alerte-annonce";
import { compterDestinataires, etapeAnnonceChallenge } from "../etape-annonce-challenge";
import { etatDuPassage } from "../veille-annonce";

const jour = (j: string) => new Date(`${j}T00:00:00.000Z`);
const matin = (j: string) => new Date(`${j}T07:00:00.000Z`);
const challenge = (id: string, plus: Ligne = {}): Ligne => ({
  id,
  titre: `Challenge ${id}`,
  statut: "publie",
  niveau: null,
  version: null,
  seuil: 1,
  primeHtCents: 11_000,
  produit: "journee-ia",
  debutLe: jour("2031-06-01"),
  finLe: jour("2031-06-30"),
  paiementJusquAu: null,
  reglement: "Règlement d'essai.",
  reserveApresId: null,
  accrocheEmail: null,
  annonceDecision: "a_envoyer",
  annonceDecideeAt: new Date("2031-04-02T10:00:00Z"),
  annonceTermineeAt: null,
  publicationProgrammeeLe: null,
  suspenduLe: null,
  ...plus,
});
/** Publié plus tard, annoncé en août : la série ne s'arrête pas après le challenge de juin. */
const SUITE = challenge("B", { debutLe: jour("2031-09-01"), finLe: jour("2031-09-30") });
const apporteur = (n: number): Ligne => ({
  id: `p${n}`,
  statut: "signe",
  prenom: `Prenom${n}`,
  nom: `Nom${n}`,
  email: `p${n}@exemple.test`,
  noteInterne: null,
  siren: "123456789",
  signeParSocieteAt: new Date("2031-01-10T10:00:00Z"),
  resilieAt: null,
  effaceLe: null,
  versionLien: 1,
});
const passage = (j: string) => etapeVeilleAnnonce(matin(j));
const recus = () => h.internes.map((i) => i.p["code"]);
const messageDe = (code: string) =>
  h.internes.find((i) => i.p["code"] === code)?.p["message"] ?? "";

beforeEach(() => {
  h.challenges = [challenge("A"), { ...SUITE }];
  h.apporteurs = Array.from({ length: 12 }, (_, i) => apporteur(i + 1));
  h.lignes = [];
  h.journal = [];
  h.internes = [];
  h.envois = [];
  h.panne = new Set();
  for (const nom of ["ANNONCE", "PRIMES", "PALIERS"])
    vi.stubEnv(`APPORTEUR_CHALLENGES_${nom}_ENABLED`, "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("préavis, le 10", () => {
  it("tout est bon : un préavis, « 12 personnes », et comment arrêter", async () => {
    await passage("2031-05-10");
    expect(recus()).toEqual(["challenge_veille_preavis"]);
    const m = messageDe("challenge_veille_preavis");
    expect(m).toContain("Destinataires : 12 personnes.");
    expect(m).toContain("annonce attendue le 20 mai 2031");
    expect(m).toContain("Pour arrêter : dépublier avant le jour de l'annonce.");
    expect(m).not.toMatch(/à corriger|inconnu|exemple\.test|Prenom/);
  });

  it("rien avant le 10 ; deux passages le même jour : une seule alerte", async () => {
    await passage("2031-05-09");
    expect(recus()).toEqual([]);
    await passage("2031-05-10");
    await passage("2031-05-10");
    await passage("2031-05-11");
    expect(h.internes.map((i) => i.jobId)).toEqual(["challenge-veille-preavis-A"]);
  });

  it("passage du 10 manqué : rattrapé au suivant", async () => {
    await passage("2031-05-13");
    expect(recus()).toEqual(["challenge_veille_preavis"]);
  });

  it("réglage de l'annonce éteint : il part quand même, la ligne en défaut", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "");
    await passage("2031-05-10");
    expect(messageDe("challenge_veille_preavis")).toContain(
      "Réglage de l'annonce dans le worker : ÉTEINT (à corriger).",
    );
  });

  it("brouillon : « Publié : NON »", async () => {
    h.challenges[0] = challenge("A", {
      statut: "brouillon",
      annonceDecision: null,
      annonceDecideeAt: null,
    });
    await passage("2031-05-10");
    const m = messageDe("challenge_veille_preavis");
    expect(m).toContain("Publié : NON (à corriger).");
    expect(m).toContain("Annonce décidée : NON (à corriger).");
  });

  it("lecture des apporteurs en panne : « inconnu », jamais « prêt »", async () => {
    h.panne.add("apporteurs");
    await passage("2031-05-10");
    expect(messageDe("challenge_veille_preavis")).toContain(
      "Destinataires : inconnu (à vérifier).",
    );
  });

  it("réservé dont « Premiers pas » ne se lit pas : « inconnu », pas « 0 personne »", async () => {
    h.challenges[0] = challenge("A", { reserveApresId: "absent" });
    await passage("2031-05-10");
    expect(messageDe("challenge_veille_preavis")).toContain(
      "Destinataires : inconnu (à vérifier).",
    );
  });

  it.each([
    ["Premiers pas", { niveau: "demarrage" }],
    ["suspendu", { suspenduLe: jour("2031-05-01") }],
    ["commencé", { debutLe: jour("2031-05-10") }],
    ["annonce annulée", { annonceDecision: "annulee" }],
  ])("jamais pour : %s", async (_nom, plus) => {
    h.challenges[0] = challenge("A", plus);
    await passage("2031-05-10");
    expect(recus()).toEqual([]);
  });

  it("le compte est celui que donne le lecteur de l'envoi", async () => {
    h.lignes = [{ challengeId: "A", apporteurId: "p1", issue: "envoye", creeAt: new Date() }];
    await passage("2031-05-10");
    const n = await compterDestinataires(h.challenges[0] as never, matin("2031-05-10"));
    expect(n).toBe(11);
    expect(messageDe("challenge_veille_preavis")).toContain(`${n} personnes`);
  });
});

describe("veille, le 18", () => {
  it("tout est bon : rien de plus", async () => {
    await passage("2031-05-10");
    await passage("2031-05-18");
    expect(recus()).toEqual(["challenge_veille_preavis"]);
  });

  it("annonce pas décidée : une alerte, une ligne en défaut, une seule fois", async () => {
    h.challenges[0] = challenge("A", { annonceDecision: null, annonceDecideeAt: null });
    await passage("2031-05-10");
    await passage("2031-05-18");
    await passage("2031-05-19");
    expect(recus()).toEqual(["challenge_veille_preavis", "challenge_veille_defaut"]);
    const defauts = messageDe("challenge_veille_defaut")
      .split("\n")
      .filter((l) => l.includes("à corriger"));
    expect(defauts).toEqual(["• Annonce décidée : NON (à corriger)."]);
  });

  it("challenge de janvier, pas décidé : l'alerte part le 18 décembre de l'année d'avant", async () => {
    h.challenges[0] = challenge("A", {
      debutLe: jour("2032-01-01"),
      finLe: jour("2032-01-31"),
      annonceDecision: null,
      annonceDecideeAt: null,
    });
    await passage("2031-12-18");
    expect(recus()).toContain("challenge_veille_defaut");
  });
});

describe("bilan, le lendemain", () => {
  const cle = (n: number) => `apporteur-challenge-annonce-A-p${n}`;
  beforeEach(() => {
    h.challenges[0] = challenge("A", {
      annonceDecision: "envoyee",
      annonceTermineeAt: matin("2031-05-23"),
    });
    h.lignes = h.apporteurs.map((a) => ({
      challengeId: "A",
      apporteurId: a["id"],
      issue: "envoye",
    }));
    h.journal = h.apporteurs.map((_, i) => ({
      jobId: cle(i + 1),
      status: i === 0 ? "failed" : "sent",
    }));
  });

  it("11 partis, 1 refusé, reste 0, sans aucun nom ; une seule fois", async () => {
    await passage("2031-05-23");
    expect(recus()).toEqual([]);
    await passage("2031-05-24");
    await passage("2031-05-25");
    expect(recus()).toEqual(["challenge_veille_bilan"]);
    const m = messageDe("challenge_veille_bilan");
    expect(m).toContain("Parti à 11 personnes. Refusé pour 1. Reste 0.");
    expect(m).not.toMatch(/Prenom|Nom\d|exemple\.test|p1\b/);
  });

  it("le bilan peut suivre le début du challenge", async () => {
    await passage("2031-06-03");
    expect(recus()).toContain("challenge_veille_bilan");
  });

  it("journal illisible : « inconnu »", async () => {
    h.panne.add("journal");
    await passage("2031-05-24");
    expect(messageDe("challenge_veille_bilan")).toContain(
      "Parti à inconnu. Refusé pour inconnu. Reste inconnu.",
    );
  });

  it("suspendu : rien", async () => {
    h.challenges[0]!["suspenduLe"] = jour("2031-05-23");
    await passage("2031-05-24");
    expect(recus()).toEqual([]);
  });
});

describe("silence et fin de série", () => {
  it("tous les réglages éteints, aucun challenge attendu : silence", async () => {
    for (const nom of ["ANNONCE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${nom}_ENABLED`, "");
    // Aucun challenge, puis seulement un « Premiers pas » et un suspendu.
    for (const liste of [
      [],
      [challenge("A", { niveau: "demarrage" }), challenge("C", { suspenduLe: jour("2031-05-01") })],
    ]) {
      h.challenges = liste;
      for (const j of ["2031-05-10", "2031-05-18", "2031-05-24"])
        await etapeAnnonceChallenge(matin(j));
    }
    expect(h.internes).toEqual([]);
    expect(h.envois).toEqual([]);
  });

  it("10 juillet, aucun challenge dû : rien", async () => {
    await passage("2031-07-10");
    expect(recus()).toEqual([]);
  });

  it("le dernier publié finit dans moins de 45 jours : une alerte, une fois", async () => {
    h.challenges = [challenge("A", { annonceDecision: "envoyee" })];
    await passage("2031-05-16");
    expect(recus()).toEqual([]);
    await passage("2031-05-18");
    await passage("2031-05-19");
    expect(recus()).toEqual(["challenge_veille_fin_de_serie"]);
  });
});

describe("l'envoi", () => {
  it("la veille en panne n'empêche aucun envoi", async () => {
    h.panne.add("veille");
    await etapeAnnonceChallenge(matin("2031-05-20"));
    expect(h.envois).toHaveLength(12);
    expect(h.challenges[0]!["annonceDecision"]).toBe("envoyee");
    expect(h.internes).toEqual([]);
  });

  it("l'étape appelle la veille ; ses messages vont à l'équipe, jamais à un apporteur", async () => {
    await etapeAnnonceChallenge(matin("2031-05-10"));
    expect(h.envois).toEqual([]);
    expect(recus()).toEqual(["challenge_veille_preavis"]);
    expect(h.internes.map((i) => i.gabarit)).toEqual(["qualiopi-alerte-interne"]);
    expect(h.apporteurs.map((a) => a["email"])).not.toContain(h.internes[0]!.a);
  });

  it("annonce éteinte, le 10 puis le 18 : « ÉTEINT (à corriger) », aucun e-mail à un apporteur", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "");
    await etapeAnnonceChallenge(matin("2031-05-10"));
    await etapeAnnonceChallenge(matin("2031-05-18"));
    // Le jour d'annonce venu : toujours aucun envoi, aucune ligne, aucune décision modifiée.
    await etapeAnnonceChallenge(matin("2031-05-20"));
    expect(recus()).toEqual(["challenge_veille_preavis", "challenge_veille_defaut"]);
    for (const code of recus())
      expect(messageDe(String(code))).toContain(
        "Réglage de l'annonce dans le worker : ÉTEINT (à corriger).",
      );
    expect(h.internes.map((i) => i.gabarit)).toEqual(Array(2).fill("qualiopi-alerte-interne"));
    const adresses = h.apporteurs.map((a) => a["email"]);
    expect(h.internes.filter((i) => adresses.includes(i.a))).toEqual([]);
    expect(h.envois).toEqual([]);
    expect(h.lignes).toEqual([]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("a_envoyer");
  });
});

describe("état du passage", () => {
  const maintenant = new Date("2031-05-10T12:00:00Z");
  it.each([
    [null, "inconnu", false],
    ["2031-05-10T07:00:00Z", "aujourd'hui", false],
    ["2031-05-09T07:00:00Z", "il y a 1 jour", false],
    ["2031-05-07T07:00:00Z", "il y a 3 jours", true],
  ])("%s : %s", (dernier, dit, orange) => {
    expect(etatDuPassage(dernier ? new Date(dernier) : null, maintenant)).toEqual({
      texte: `Dernier passage du matin : ${dit}`,
      orange,
    });
  });
});
