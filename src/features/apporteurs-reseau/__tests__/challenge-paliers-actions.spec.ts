// Brouillon à niveaux : éteint, rôle, une seule transaction, mise à l'écart, publication gardée.
// Montants inventés.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin",
  publies: [] as unknown[],
  reglages: [] as unknown[],
  challenge: vi.fn(async () => ({ id: "00000000-0000-4000-8000-000000000001" })),
  paliers: vi.fn(),
  historique: vi.fn(),
  update: vi.fn(async () => ({ count: 1 })),
  compte: vi.fn(async () => 3),
  publier: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a1", role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const tx = {
    challengeApporteur: { create: h.challenge, updateMany: h.update },
    challengePalier: { createMany: h.paliers },
    challengeHistorique: { create: h.historique },
  };
  return {
    prisma: {
      challengeApporteur: {
        findMany: async () => h.publies,
        findUnique: async () => ({ version: 1 }),
        updateMany: h.update,
      },
      challengePalier: { count: h.compte },
      challengeReglage: { findMany: async () => h.reglages },
      activityLog: { create: vi.fn() },
      $transaction: (f: (t: typeof tx) => unknown) => f(tx),
    },
  };
});
vi.mock("../challenge-donnees", () => ({
  archiverChallenge: vi.fn(),
  creerBrouillon: vi.fn(),
  estLisible: (c: { statut?: string }) => c.statut !== "jamais_en_vigueur",
  modifierBrouillon: vi.fn(),
  publierChallenge: h.publier,
}));

import { creerChallengePaliersAction, ecarterBrouillonAction } from "../actions-challenges-console";
import { genererReglement } from "../challenge-reglement-genere";

const REGLEMENT = genererReglement({
  debutLe: "2031-05-01",
  finLe: "2031-05-31",
  paiementJusquAu: "2031-07-15",
  marches: [
    { seuil: 3, montantHtCents: 11100, typeRecompense: "argent", libelleRecompense: null },
    { seuil: 7, montantHtCents: 44400, typeRecompense: "argent", libelleRecompense: null },
  ],
  prixNetMinimumCents: 77700,
  carenceJours: 30,
});

function formulaire(geste: "generer" | "enregistrer"): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    geste,
    titre: "Mai 2031",
    niveau: "mensuel",
    debutLe: "2031-05-01",
    finLe: "2031-05-31",
    paiementJusquAu: "2031-07-15",
    reglement: geste === "generer" ? "" : REGLEMENT,
  }))
    fd.set(k, v);
  for (const [seuil, montant] of [
    ["3", "111"],
    ["7", "444"],
  ]) {
    fd.append("marche_seuil", seuil!);
    fd.append("marche_montant", montant!);
    fd.append("marche_type", "argent");
    fd.append("marche_libelle", "");
  }
  return fd;
}
const initial = { etat: "initial" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "admin";
  h.publies = [];
  h.reglages = [];
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "77700");
});
afterEach(() => vi.unstubAllEnvs());

describe("créer un challenge à niveaux", () => {
  it("générer écrit le règlement sans rien enregistrer", async () => {
    const r = await creerChallengePaliersAction(initial, formulaire("generer"));
    expect(r.etat === "saisie" && r.textes.reglement).toContain("Chaque montant est un total.");
    expect(h.challenge).not.toHaveBeenCalled();
  });

  it("enregistre challenge, niveaux et trace dans un brouillon", async () => {
    await expect(creerChallengePaliersAction(initial, formulaire("enregistrer"))).rejects.toThrow(
      "?vu=",
    );
    expect(h.challenge).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          statut: "brouillon",
          niveau: "mensuel",
          version: 1,
          seuil: 3,
          primeHtCents: 11100,
          carenceJours: 30,
          prixNetMinimumCents: 77700,
        }),
      }),
    );
    const [{ data }] = h.paliers.mock.calls[0]!;
    expect(data).toHaveLength(2);
    expect(data[1]).toMatchObject({ rang: 2, seuilJournees: 7, montantHtCents: 44400 });
    expect(h.historique).toHaveBeenCalled();
  });

  it("refuse un chevauchement de même niveau (niveau vide = mensuel), pas d'un autre niveau", async () => {
    const periode = { debutLe: new Date("2031-05-10"), finLe: new Date("2031-05-12") };
    h.publies = [{ niveau: null, ...periode }];
    const r = await creerChallengePaliersAction(initial, formulaire("enregistrer"));
    expect(r.etat === "saisie" && r.message).toContain("même type");
    expect(h.challenge).not.toHaveBeenCalled();
    h.publies = [
      { niveau: "temps_fort", ...periode },
      { statut: "jamais_en_vigueur", ...periode },
    ];
    await expect(creerChallengePaliersAction(initial, formulaire("enregistrer"))).rejects.toThrow(
      "?vu=",
    );
  });

  it("prix minimum de la console différent de celui du serveur : refusé avant d'écrire", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "77700");
    h.reglages = [{ cle: "prix_net_minimum_cents", valeur: 70000 }];
    const r = await creerChallengePaliersAction(initial, formulaire("generer"));
    expect(r.etat === "saisie" && r.message).toContain("celui du serveur");
  });

  it.each(["generer", "enregistrer"] as const)(
    "aucun prix minimum réglé : « %s » refusé",
    async (g) => {
      vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "");
      const r = await creerChallengePaliersAction(initial, formulaire(g));
      expect(r.etat === "saisie" && r.message).toContain("n'est pas réglé");
      expect(h.challenge).not.toHaveBeenCalled();
    },
  );

  it("un règlement qui ne dit pas la même chose que la saisie n'est pas enregistré", async () => {
    const fd = formulaire("enregistrer");
    fd.set("paiementJusquAu", "2031-08-15");
    const r = await creerChallengePaliersAction(initial, fd);
    expect(r.etat === "saisie" && r.message).toContain("date limite de paiement");
    expect(h.challenge).not.toHaveBeenCalled();
  });

  it("éteint, ou rôle sans droit : aucune écriture", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    await creerChallengePaliersAction(initial, formulaire("enregistrer"));
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    h.role = "secretaire";
    await creerChallengePaliersAction(initial, formulaire("enregistrer"));
    expect(h.challenge).not.toHaveBeenCalled();
  });
});

describe("mise à l'écart", () => {
  const id = "00000000-0000-4000-8000-000000000001";

  it("écarte un brouillon par son statut, sans suppression", async () => {
    const fd = new FormData();
    fd.set("id", id);
    fd.set("confirmer", "oui");
    await expect(ecarterBrouillonAction(fd)).rejects.toThrow("ecart=oui");
    expect(h.update).toHaveBeenCalledWith({
      where: { id, statut: "brouillon", publieAt: null },
      data: { statut: "archive", archiveAt: expect.any(Date) },
    });
    expect(h.historique).toHaveBeenCalledWith({
      data: expect.objectContaining({ objetId: id, apres: { statut: "archive" }, auteur: "a1" }),
    });
  });

  it("éteint, ou rôle sans droit : rien n'est écarté", async () => {
    const fd = new FormData();
    fd.set("id", id);
    fd.set("confirmer", "oui");
    h.role = "secretaire";
    await expect(ecarterBrouillonAction(fd)).rejects.toThrow("erreur=role");
    h.role = "admin";
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    await expect(ecarterBrouillonAction(fd)).rejects.toThrow("REDIRECT");
    expect(h.update).not.toHaveBeenCalled();
  });
});
