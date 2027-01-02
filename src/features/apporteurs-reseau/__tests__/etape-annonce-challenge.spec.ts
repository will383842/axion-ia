// Fiche A3 : l'étape du worker qui envoie l'annonce d'un challenge. Éteinte par défaut ; une seule fois
// par personne ; jamais rétroactive. Ces tests portent surtout sur ce qui NE doit PAS partir.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const h = vi.hoisted(() => ({
  challenges: [] as Ligne[],
  paliers: [] as Ligne[],
  apporteurs: [] as Ligne[],
  registre: [] as Ligne[],
  lignes: [] as Ligne[],
  retires: new Set<string>(),
  journal: new Set<string>(),
  envois: [] as Ligne[],
  alertes: [] as Ligne[],
  lectures: 0,
  veilles: 0,
  resultat: new Map<string, string>(),
  opposes: [] as string[],
  erreur: null as null | { code: string },
  erreurOpposition: null as null | { code: string },
  pendantLePassage: null as null | (() => void),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findMany: async () => {
        h.lectures++;
        if (h.erreur) throw h.erreur;
        return h.challenges.filter(
          (c) => c["statut"] === "publie" && c["annonceDecision"] === "a_envoyer",
        );
      },
      findUnique: async (a: { where: { id: string } }) =>
        h.challenges.find((c) => c["id"] === a.where.id) ?? null,
      updateMany: async (a: { where: Ligne; data: Ligne }) => {
        let count = 0;
        for (const c of h.challenges)
          if (c["id"] === a.where["id"] && c["annonceDecision"] === a.where["annonceDecision"]) {
            Object.assign(c, a.data);
            count++;
          }
        return { count };
      },
    },
    apporteurReseau: { findMany: async () => h.apporteurs.filter((a) => a["effaceLe"] === null) },
    apporteurReseauOpposition: {
      findMany: async () => {
        if (h.erreurOpposition) throw h.erreurOpposition;
        return h.opposes.map((apporteurId) => ({ apporteurId }));
      },
    },
    apporteurControleRegistre: {
      findMany: async () => {
        h.pendantLePassage?.();
        return h.registre;
      },
    },
    challengePalier: {
      findMany: async () => h.paliers,
      count: async () => h.paliers.length,
    },
    challengeAnnonce: {
      findMany: async (a: { where: { challengeId?: string } }) =>
        h.lignes.filter((l) => !a.where.challengeId || l["challengeId"] === a.where.challengeId),
      create: async (a: { data: Ligne }) => void h.lignes.push(a.data),
    },
  },
}));
vi.mock("../retrait", () => ({ idsRetires: async () => h.retires }));
vi.mock("../commissions", () => ({ dejaEnvoye: async (k: string) => h.journal.has(k) }));
vi.mock("../envois", () => ({
  envoyer: async (e: Ligne) => {
    h.envois.push(e);
    return h.resultat.get(String(e["entityId"])) ?? "envoye";
  },
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: async (a: Ligne) => void h.alertes.push(a),
}));
// Éteinte, l'étape ne fait qu'appeler la veille : elle est simulée, pour compter les lectures de l'ENVOI.
vi.mock("../challenge-alerte-annonce", async (importOriginal) => {
  const reel = await importOriginal<typeof import("../challenge-alerte-annonce")>();
  return {
    etapeVeilleAnnonce: async (maintenant: Date) => {
      h.veilles++;
      if (process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED === "true")
        await reel.etapeVeilleAnnonce(maintenant);
    },
  };
});
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../jeton", () => ({ urlDossier: (id: string) => `https://exemple.test/dossier/${id}` }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string) => {
    if (v.startsWith("CORROMPU")) throw new Error("tag invalide");
    return v;
  },
}));

import { phrasesDeLEncart } from "../challenge-encart";
import { compterDestinataires, etapeAnnonceChallenge } from "../etape-annonce-challenge";

const C = "c0000000-0000-4000-8000-000000000001";
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
// Challenge de janvier 2027, décidé le 15 décembre : jour d'annonce = 20 décembre 2026.
const BASE = {
  id: C,
  statut: "publie",
  titre: "Prime de janvier",
  debutLe: new Date("2027-01-01T00:00:00Z"),
  finLe: new Date("2027-01-31T00:00:00Z"),
  paiementJusquAu: null,
  produit: "journee-ia",
  critere: "facturees_dans_la_periode",
  seuil: 3,
  primeHtCents: 200_000,
  reglement: "Texte du règlement.",
  annonceDecision: "a_envoyer",
  annonceDecideeAt: new Date("2026-12-15T10:00:00Z"),
  annonceTermineeAt: null,
};
const JOUR_J = new Date("2026-12-20T08:00:00Z");
const APPORTEUR = {
  statut: "signe",
  signeParSocieteAt: new Date("2026-11-01T10:00:00Z"),
  resilieAt: null,
  effaceLe: null,
  siren: "123456789",
  versionLien: 1,
};
const apporteur = (n: number, plus: Ligne = {}): Ligne => ({
  ...APPORTEUR,
  id: id(n),
  prenom: `Prenom${n}`,
  nom: `Nom${n}`,
  noteInterne: null,
  email: `a${n}@exemple.test`,
  ...plus,
});
const challenge = (plus: Ligne = {}) => void h.challenges.push({ ...BASE, ...plus });

beforeEach(() => {
  h.challenges = [];
  h.apporteurs = [];
  h.registre = [];
  h.lignes = [];
  h.retires = new Set();
  h.journal = new Set();
  h.envois = [];
  h.alertes = [];
  h.lectures = 0;
  h.veilles = 0;
  h.resultat = new Map();
  h.erreur = null;
  h.erreurOpposition = null;
  h.opposes = [];
  h.pendantLePassage = null;
  process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED;
});

describe("niveaux dans l'e-mail (réglage allumé)", () => {
  const palier = (rang: number, seuilJournees: number, montantHtCents: number) => ({
    challengeId: C,
    versionReglement: 1,
    rang,
    seuilJournees,
    montantHtCents,
  });
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    challenge({ version: 1, niveau: "mensuel", seuil: 3, primeHtCents: 11_100 });
    h.apporteurs.push(apporteur(1));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    h.paliers = [];
  });
  it("tous les niveaux sont dits, « en tout »", async () => {
    h.paliers = [palier(1, 3, 11_100), palier(2, 7, 44_400)];
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toHaveLength(1);
    const charge = JSON.stringify(h.envois[0]).replace(/\u00a0/g, " ");
    expect(charge).toContain("111 € HT en tout");
    expect(charge).toContain("444 € HT en tout");
  });
  it("niveaux illisibles : aucun e-mail, une alerte", async () => {
    h.paliers = [palier(1, 3, 11_100), palier(3, 7, 44_400)];
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toEqual([]);
    expect(h.alertes.map((a) => a["code"])).toEqual(["challenge_annonce_niveaux"]);
  });
});

describe("clause de non-cumul dans l'e-mail", () => {
  it.each([
    ["Texte du règlement.", false],
    ["Cette prime ne se cumule pas avec une autre prime de challenge sur la même période.", true],
  ])("règlement %j : clause envoyée = %s", async (reglement, attendu) => {
    challenge({ reglement });
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toHaveLength(1);
    // Le texte du règlement n'est pas dans la charge : seule la phrase de l'encart l'est.
    expect(JSON.stringify(h.envois[0]).includes("ne se cumule pas")).toBe(attendu);
  });
});

describe("opposition « réseau »", () => {
  it("un apporteur opposé n'est ni compté ni destinataire", async () => {
    challenge();
    h.apporteurs.push(apporteur(1), apporteur(2));
    h.opposes = [id(1)];
    expect(await compterDestinataires(BASE, JOUR_J)).toBe(1);
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois.map((e) => e["entityId"])).toEqual([id(2)]);
  });
});

describe("lecture de l'opposition « réseau » en échec", () => {
  it("table absente (P2021) : personne n'est opposé, l'annonce part", async () => {
    challenge();
    h.apporteurs.push(apporteur(1), apporteur(2));
    h.erreurOpposition = { code: "P2021" };
    expect(await compterDestinataires(BASE, JOUR_J)).toBe(2);
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois.map((e) => e["entityId"])).toEqual([id(1), id(2)]);
  });
  it("toute autre erreur remonte : rien ne part, rien n'est consigné", async () => {
    challenge();
    h.apporteurs.push(apporteur(1));
    h.erreurOpposition = { code: "P1001" };
    await expect(etapeAnnonceChallenge(JOUR_J)).rejects.toMatchObject({ code: "P1001" });
    expect(h.envois).toEqual([]);
    expect(h.lignes).toEqual([]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("a_envoyer");
  });
});

describe("l'interrupteur", () => {
  it.each([undefined, "", "TRUE", "1", " true", "false"])(
    "valeur %j : aucun appel à la base par l'envoi, aucun envoi, la veille une fois",
    async (valeur) => {
      if (valeur === undefined) delete process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED;
      else process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED = valeur;
      challenge();
      h.apporteurs.push(apporteur(1));
      await etapeAnnonceChallenge(JOUR_J);
      expect(h.veilles).toBe(1);
      expect(h.lectures).toBe(0);
      expect(h.envois).toEqual([]);
      expect(h.lignes).toEqual([]);
      expect(h.challenges[0]!["annonceDecision"]).toBe("a_envoyer");
    },
  );
});

describe("jamais d'annonce sans décision", () => {
  it("rien ne part rétroactivement : décision vide, interrupteur allumé, quelle que soit la date", async () => {
    challenge({ annonceDecision: null, annonceDecideeAt: null });
    h.apporteurs.push(apporteur(1));
    for (const jour of ["2026-12-05", "2026-12-20", "2027-01-02", "2027-01-20"])
      await etapeAnnonceChallenge(new Date(`${jour}T08:00:00Z`));
    expect(h.envois).toEqual([]);
    expect(h.lignes).toEqual([]);
  });
  it.each(["envoyee", "expiree", "annulee"])("décision « %s » : rien", async (d) => {
    challenge({ annonceDecision: d });
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toEqual([]);
  });
  it("challenge archivé entre la publication et le passage : zéro envoi", async () => {
    challenge({ statut: "archive" });
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toEqual([]);
  });
  it("décision « a_envoyer » sans instant de décision : rien", async () => {
    challenge({ annonceDecideeAt: null });
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toEqual([]);
  });
});

describe("suspension pendant la vague", () => {
  it("suspendu pendant le passage : plus aucun envoi", async () => {
    challenge();
    h.apporteurs.push(apporteur(1), apporteur(2));
    h.pendantLePassage = () => {
      h.challenges[0]!["suspenduLe"] = new Date();
    };
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toHaveLength(0);
  });
});

describe("la date", () => {
  it("la veille du jour d'annonce : rien, et la décision reste « a_envoyer »", async () => {
    challenge();
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(new Date("2026-12-19T08:00:00Z"));
    expect(h.envois).toEqual([]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("a_envoyer");
  });
  it("le jour d'annonce : envoi", async () => {
    challenge();
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toHaveLength(1);
  });
  it("publié après le 20 : l'annonce part le jour même de la publication", async () => {
    challenge({ annonceDecideeAt: new Date("2026-12-23T09:00:00Z") });
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(new Date("2026-12-23T11:00:00Z"));
    expect(h.envois).toHaveLength(1);
  });
  it("fenêtre dépassée de 4 jours : « expiree », une alerte, zéro envoi", async () => {
    challenge();
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(new Date("2026-12-24T08:00:00Z"));
    expect(h.envois).toEqual([]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("expiree");
    expect(h.alertes.map((a) => a["code"])).toEqual(["challenge_annonce_expiree"]);
  });
  it("période finie : « expiree », zéro envoi", async () => {
    challenge({
      finLe: new Date("2026-12-21T00:00:00Z"),
      debutLe: new Date("2026-12-10T00:00:00Z"),
    });
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(new Date("2026-12-22T08:00:00Z"));
    expect(h.envois).toEqual([]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("expiree");
  });
});

describe("les destinataires", () => {
  const cas: Array<[string, Ligne, boolean]> = [
    ["non signé", { statut: "dossier_en_cours" }, false],
    ["non contresigné", { signeParSocieteAt: null }, false],
    ["résilié", { resilieAt: new Date("2026-12-01T00:00:00Z") }, false],
    ["fiche effacée", { effaceLe: new Date("2026-12-01T00:00:00Z") }, false],
    ["dossier d'essai", { siren: "108018631" }, false],
    ["dossier ESSAI + adresse +essai", { nom: "ESSAI", email: "marie+essai@exemple.test" }, false],
    [
      "dossier avec la note ESSAI",
      { noteInterne: "ESSAI recette 10/12/2026 : dossier d'essai, à retirer le jour même" },
      false,
    ],
    ["nom ESSAI mais vraie adresse", { nom: "ESSAI", email: "marie@exemple.test" }, true],
    [
      "contresigné le jour d'annonce",
      { signeParSocieteAt: new Date("2026-12-20T05:00:00Z") },
      false,
    ],
    [
      "contresigné à 23 h 30 la veille (jour de Paris : le jour même)",
      { signeParSocieteAt: new Date("2026-12-19T23:30:00Z") },
      false,
    ],
    ["contresigné la veille à midi", { signeParSocieteAt: new Date("2026-12-19T11:00:00Z") }, true],
    ["préavis de résiliation en cours (resilieAt nul)", {}, true],
  ];
  it.each(cas)("%s", async (_n, plus, recoit) => {
    challenge();
    h.apporteurs.push(apporteur(1, plus));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toHaveLength(recoit ? 1 : 0);
  });
  it("retiré du réseau : exclu", async () => {
    challenge();
    h.apporteurs.push(apporteur(1));
    h.retires = new Set([id(1)]);
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toEqual([]);
  });
  it.each(["fermee", "introuvable"])("registre « %s » : exclu", async (etat) => {
    challenge();
    h.apporteurs.push(apporteur(1));
    h.registre = [{ apporteurId: id(1), etat }];
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toEqual([]);
  });
  it("registre « active » ou jamais contrôlé : inclus", async () => {
    challenge();
    h.apporteurs.push(apporteur(1), apporteur(2));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toHaveLength(2);
  });
  it("compterDestinataires rend le même nombre que l'envoi", async () => {
    challenge();
    h.apporteurs.push(apporteur(1), apporteur(2, { statut: "refuse" }), apporteur(3));
    expect(await compterDestinataires(h.challenges[0] as never, JOUR_J)).toBe(2);
  });
  it("compterDestinataires exclut les dossiers d'essai, garde le vrai dossier signé", async () => {
    challenge();
    h.apporteurs.push(
      apporteur(1),
      apporteur(2, { nom: "ESSAI", email: "x+essai@exemple.test" }),
      apporteur(3, {
        noteInterne: "ESSAI recette 10/12/2026 : dossier d'essai, à retirer le jour même",
      }),
    );
    expect(await compterDestinataires(h.challenges[0] as never, JOUR_J)).toBe(1);
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois.map((e) => e["entityId"])).toEqual([id(1)]);
  });
});

describe("une seule fois", () => {
  it("second passage le même jour, puis le lendemain : zéro envoi de plus", async () => {
    challenge();
    h.apporteurs.push(apporteur(1), apporteur(2));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toHaveLength(2);
    h.envois = [];
    await etapeAnnonceChallenge(new Date("2026-12-20T14:00:00Z"));
    await etapeAnnonceChallenge(new Date("2026-12-21T08:00:00Z"));
    expect(h.envois).toEqual([]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("envoyee");
    expect(h.challenges[0]!["annonceTermineeAt"]).toEqual(JOUR_J);
  });
  it("même si la décision n'a pas pu être écrite : les lignes interdisent le second envoi", async () => {
    challenge();
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    h.challenges[0]!["annonceDecision"] = "a_envoyer";
    h.envois = [];
    await etapeAnnonceChallenge(new Date("2026-12-21T08:00:00Z"));
    expect(h.envois).toEqual([]);
  });
  it("ligne absente mais journal déjà porteur de la clé : ligne « deja_au_journal », zéro envoi", async () => {
    challenge();
    h.apporteurs.push(apporteur(1));
    h.journal.add(`apporteur-challenge-annonce-${C}-${id(1)}`);
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toEqual([]);
    expect(h.lignes).toEqual([
      expect.objectContaining({ challengeId: C, apporteurId: id(1), issue: "deja_au_journal" }),
    ]);
  });
  it("« indisponible » : pas de ligne pour cette personne, décision inchangée ; le passage suivant la reprend seule", async () => {
    challenge();
    h.apporteurs.push(apporteur(1), apporteur(2));
    h.resultat.set(id(2), "indisponible");
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.lignes.map((l) => l["apporteurId"])).toEqual([id(1)]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("a_envoyer");
    h.envois = [];
    h.resultat.clear();
    await etapeAnnonceChallenge(new Date("2026-12-20T09:00:00Z"));
    expect(h.envois.map((e) => e["entityId"])).toEqual([id(2)]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("envoyee");
  });
  it.each([
    ["envoye", "envoye"],
    ["en-validation", "en_validation"],
    ["retenu", "retenu"],
    ["fiche-retiree", "fiche_retiree"],
  ])("résultat « %s » : ligne d'issue « %s »", async (resultat, issue) => {
    challenge();
    h.apporteurs.push(apporteur(1));
    h.resultat.set(id(1), resultat);
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.lignes[0]!["issue"]).toBe(issue);
  });
});

describe("la forme de l'envoi", () => {
  it("rangs 0, 1, 2 : délais 0, 120 000, 240 000 ms ; clé, entité et repli sûrs", async () => {
    challenge();
    h.apporteurs.push(apporteur(1), apporteur(2), apporteur(3));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois.map((e) => e["delaiMs"])).toEqual([0, 120_000, 240_000]);
    expect(h.envois[0]).toMatchObject({
      gabarit: "apporteur-challenge-annonce",
      entityType: "ApporteurReseau",
      entityId: id(1),
      jobId: `apporteur-challenge-annonce-${C}-${id(1)}`,
      destinataire: "a1@exemple.test",
    });
  });
  it("la charge porte la règle de l'encart (égalité stricte), le titre et le repli", async () => {
    challenge();
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    const attendu = phrasesDeLEncart({
      produit: "journee-ia",
      seuil: 3,
      primeHtCents: 200_000,
      debutLe: "2027-01-01",
      finLe: "2027-01-31",
      paiementJusquAu: null,
    });
    const p = h.envois[0]!["payload"] as Ligne;
    expect(p["regle"]).toBe(attendu.principale);
    expect(p["rassurance"]).toBe(attendu.rassurance);
    expect(p["titre"]).toBe("Prime de janvier");
    expect(p["gabaritRepli"]).toBe("apporteur-lien-espace");
    expect(p["origine"]).toBe("console");
    expect(p["lien"]).toBe(`https://exemple.test/dossier/${id(1)}`);
    expect(p["prenom"]).toBe("Prenom1");
  });
  it("G5 : accord demandé par le règlement, niveaux allumés : la charge le dit ; sinon, absent", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    challenge({
      reglement: "Vous acceptez ce règlement dans votre espace avant le versement d’une prime.",
    });
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois[0]!["payload"]).toMatchObject({ accordDemande: true });
    vi.unstubAllEnvs();
  });
  it("31 destinataires : 30 envois et une alerte ; le dernier au passage suivant, sans doublon", async () => {
    challenge();
    for (let n = 1; n <= 31; n++) h.apporteurs.push(apporteur(n));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toHaveLength(30);
    expect(h.alertes.map((a) => a["code"])).toEqual(["challenge_annonce_plafond"]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("a_envoyer");
    h.envois = [];
    await etapeAnnonceChallenge(new Date("2026-12-21T08:00:00Z"));
    expect(h.envois.map((e) => e["entityId"])).toEqual([id(31)]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("envoyee");
    expect(new Set(h.lignes.map((l) => l["apporteurId"])).size).toBe(31);
  });
  it("125 destinataires, 5 passages : personne perdue, aucun doublon, alertes exactes", async () => {
    challenge();
    for (let n = 1; n <= 125; n++) h.apporteurs.push(apporteur(n));
    const jours = ["20", "21", "22", "23", "24"];
    for (const j of jours) await etapeAnnonceChallenge(new Date(`2026-12-${j}T08:00:00Z`));
    const ids = h.envois.map((e) => e["entityId"]);
    expect(ids).toHaveLength(125);
    expect(new Set(ids).size).toBe(125);
    expect(new Set(h.lignes.map((l) => l["apporteurId"])).size).toBe(125);
    expect(h.challenges[0]!["annonceDecision"]).toBe("envoyee");
    const codes = h.alertes.map((a) => a["code"]);
    expect(codes.filter((c) => c === "challenge_annonce_plafond")).toHaveLength(4);
    expect(codes).not.toContain("challenge_annonce_expiree");
  });
  it("vague entamée : elle ne passe jamais à « expiree », même hors fenêtre", async () => {
    challenge();
    for (let n = 1; n <= 31; n++) h.apporteurs.push(apporteur(n));
    await etapeAnnonceChallenge(JOUR_J);
    h.envois = [];
    await etapeAnnonceChallenge(new Date("2026-12-28T08:00:00Z"));
    expect(h.envois.map((e) => e["entityId"])).toEqual([id(31)]);
    expect(h.alertes.map((a) => a["code"])).not.toContain("challenge_annonce_expiree");
    expect(h.challenges[0]!["annonceDecision"]).toBe("envoyee");
  });
  it("vague entamée, lendemain de la fin : aucun envoi, vague fermée, une alerte exacte", async () => {
    challenge();
    for (let n = 1; n <= 40; n++) h.apporteurs.push(apporteur(n));
    await etapeAnnonceChallenge(JOUR_J); // 30 envoyés, 10 restent
    h.envois = [];
    h.alertes = [];
    await etapeAnnonceChallenge(new Date("2027-02-01T08:00:00Z"));
    expect(h.envois).toHaveLength(0);
    expect(h.challenges[0]!["annonceDecision"]).toBe("envoyee");
    expect(h.challenges[0]!["annonceTermineeAt"]).not.toBeNull();
    expect(h.alertes).toHaveLength(1);
    expect(h.alertes[0]!["message"]).toBe("10 personnes non informées, challenge terminé.");
    await etapeAnnonceChallenge(new Date("2027-02-02T08:00:00Z"));
    expect(h.envois).toHaveLength(0);
    expect(h.alertes).toHaveLength(1);
  });
  it("fiche au chiffrement illisible : exclue, signalée sans donnée, les autres partent", async () => {
    challenge();
    h.apporteurs.push(apporteur(1, { email: "CORROMPU-x" }), apporteur(2));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois.map((e) => e["entityId"])).toEqual([id(2)]);
    const al = h.alertes.find((a) => a["code"] === "challenge_annonce_fiche_illisible");
    expect(al).toBeDefined();
    expect(JSON.stringify(al)).not.toContain("CORROMPU");
  });
  it("titre refusé par le filtre de formules : alerte, aucun envoi, décision inchangée", async () => {
    challenge({ titre: "Dernière chance, ne ratez pas cette prime" });
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toEqual([]);
    expect(h.alertes.map((a) => a["code"])).toEqual(["challenge_annonce_texte_refuse"]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("a_envoyer");
  });
});

describe("plusieurs challenges : une seule annonce par apporteur et par jour (5-D4)", () => {
  const C2 = "c0000000-0000-4000-8000-000000000002";
  const second = () => challenge({ id: C2, titre: "Autre prime" });
  const paires = () => h.envois.map((e) => [e["entityId"], String(e["jobId"]).includes(C2)]);

  it("deux challenges dus le même jour : un e-mail chacun, le second le lendemain", async () => {
    challenge();
    second();
    h.apporteurs.push(apporteur(1), apporteur(2));
    await etapeAnnonceChallenge(JOUR_J);
    await etapeAnnonceChallenge(new Date("2026-12-20T14:00:00Z"));
    expect(paires()).toEqual([
      [id(1), false],
      [id(2), false],
    ]);
    expect(h.challenges[1]!["annonceDecision"]).toBe("a_envoyer");
    h.envois = [];
    await etapeAnnonceChallenge(new Date("2026-12-21T08:00:00Z"));
    expect(paires()).toEqual([
      [id(1), true],
      [id(2), true],
    ]);
    expect(h.challenges.map((c) => c["annonceDecision"])).toEqual(["envoyee", "envoyee"]);
  });

  it("45 apporteurs : 30 par challenge, personne en double le même jour, envois étalés", async () => {
    challenge();
    second();
    for (let n = 1; n <= 45; n++) h.apporteurs.push(apporteur(n));
    await etapeAnnonceChallenge(JOUR_J);
    const ids = h.envois.map((e) => e["entityId"]);
    expect(ids).toHaveLength(45);
    expect(new Set(ids).size).toBe(45);
    expect(h.envois.map((e) => e["delaiMs"])).toEqual(ids.map((_, i) => i * 120_000));
    for (const j of ["21", "22"]) await etapeAnnonceChallenge(new Date(`2026-12-${j}T08:00:00Z`));
    expect(h.lignes).toHaveLength(90);
    expect(new Set(h.envois.map((e) => e["jobId"])).size).toBe(90);
    expect(h.challenges.map((c) => c["annonceDecision"])).toEqual(["envoyee", "envoyee"]);
  });

  it("le temps fort dû le premier passe devant", async () => {
    challenge();
    challenge({
      id: C2,
      debutLe: new Date("2026-12-22T00:00:00Z"),
      finLe: new Date("2026-12-23T00:00:00Z"),
      annonceDecideeAt: new Date("2026-12-10T10:00:00Z"),
    });
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    expect(paires()).toEqual([[id(1), true]]);
  });

  it("passages manqués trois jours : le second attend son tour, il n'expire pas", async () => {
    challenge();
    second();
    h.apporteurs.push(apporteur(1), apporteur(2));
    await etapeAnnonceChallenge(new Date("2026-12-23T08:00:00Z"));
    await etapeAnnonceChallenge(new Date("2026-12-24T08:00:00Z"));
    expect(h.envois).toHaveLength(4);
    expect(h.challenges.map((c) => c["annonceDecision"])).toEqual(["envoyee", "envoyee"]);
  });

  it("aucun passage pendant quatre jours : la grâce reste de trois jours", async () => {
    challenge();
    second();
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(new Date("2026-12-24T08:00:00Z"));
    expect(h.envois).toEqual([]);
    expect(h.challenges.map((c) => c["annonceDecision"])).toEqual(["expiree", "expiree"]);
  });

  it("un passage concurrent sert une personne en cours de route : pas de seconde annonce ce jour", async () => {
    challenge();
    h.apporteurs.push(apporteur(1), apporteur(2));
    h.pendantLePassage = () => {
      h.pendantLePassage = null;
      h.lignes.push({ challengeId: C2, apporteurId: id(1), issue: "envoye", creeAt: JOUR_J });
    };
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois.map((e) => e["entityId"])).toEqual([id(2)]);
    expect(h.challenges[0]!["annonceDecision"]).toBe("a_envoyer");
  });

  it("interrupteur éteint : zéro e-mail avec plusieurs challenges", async () => {
    delete process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED;
    challenge();
    second();
    h.apporteurs.push(apporteur(1));
    await etapeAnnonceChallenge(JOUR_J);
    expect(h.envois).toEqual([]);
    expect(h.lectures).toBe(0);
  });
});

describe("migration pas encore passée", () => {
  it.each(["P2021", "P2022"])(
    "code Prisma %s à la lecture des challenges : retour silencieux",
    async (code) => {
      h.erreur = { code };
      h.apporteurs.push(apporteur(1));
      await expect(etapeAnnonceChallenge(JOUR_J)).resolves.toBeUndefined();
      expect(h.envois).toEqual([]);
    },
  );
  it("toute autre erreur remonte (l'étape est comptée en erreur par le passage)", async () => {
    h.erreur = { code: "P1001" };
    await expect(etapeAnnonceChallenge(JOUR_J)).rejects.toBeDefined();
  });
});

describe("lecture du code", () => {
  const src = readFileSync(join(__dirname, "..", "etape-annonce-challenge.ts"), "utf8");
  it("aucun update ni delete sur challengeAnnonce, et un seul appel à envoyer(", () => {
    expect(src).not.toMatch(/challengeAnnonce\s*\.\s*(update|updateMany|upsert|delete|deleteMany)/);
    expect(src.match(/\benvoyer\(/g)).toHaveLength(1);
  });
  it("aucun import de server-only (module atteint par le worker)", () => {
    expect(src).not.toMatch(/server-only/);
  });
  it("le passage quotidien appelle l'étape, après « a-verifier-en-retard » et avant « bascule-regle-rendez-vous »", () => {
    const p = readFileSync(join(__dirname, "..", "passage-quotidien.ts"), "utf8");
    const a = p.indexOf('["a-verifier-en-retard"');
    const b = p.indexOf('["annonce-challenge"');
    const c = p.indexOf('["bascule-regle-rendez-vous"');
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });
});
