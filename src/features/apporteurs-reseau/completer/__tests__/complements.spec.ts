import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  apporteur: vi.fn(),
  presentation: vi.fn(),
  create: vi.fn(),
  attente: vi.fn(),
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  journal: vi.fn(),
  findMany: vi.fn(),
  commune: vi.fn(),
  role: { valeur: "admin" as string },
  nomVerrouille: { valeur: "enc:Exemple" },
  compte: vi.fn(),
  presentations: vi.fn(async (): Promise<unknown[]> => []),
  etablissements: vi.fn(async (): Promise<unknown[]> => []),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    apporteurReseau: { findFirst: h.apporteur },
    presentationEntreprise: { findFirst: h.presentation, findMany: h.presentations },
    presentationEtablissement: { findMany: h.etablissements },
    presentationComplement: {
      create: h.create,
      findFirst: h.attente,
      findUnique: h.findUnique,
      findMany: h.findMany,
      updateMany: h.updateMany,
      count: h.compte,
    },
    communeGeo: { findFirst: h.commune },
    emailOpposition: { findMany: async () => [] },
    $executeRaw: async () => 0,
    $queryRaw: async () => [{ personne_nom: h.nomVerrouille.valeur }],
    activityLog: { create: h.journal },
    $transaction: async (f: (tx: unknown) => unknown) => f(prisma),
  };
  return { prisma };
});
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string) => `enc:${v}`,
  decryptPii: (v: string | null) => {
    if (v === "enc:abime") throw new Error("illisible");
    return v ? v.replace(/^enc:/, "") : null;
  },
}));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "admin-1", role: h.role.valeur } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { refuserComplementAction, validerComplementAction } from "../actions";
import {
  lireComplementsATraiter,
  lireComplementsNonTransmis,
  lireMesComplements,
  proposerComplement,
} from "../complements";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ENTREE = { apporteurId: ID, presentationId: ID, type: "ville", valeur: "Grenoble" };
const LIGNE = {
  presentationId: ID,
  apporteurId: ID,
  type: "ville",
  valeur: "enc:Grenoble",
  statut: "propose",
};
const formulaire = () => {
  const fd = new FormData();
  fd.set("id", ID);
  return fd;
};
const valider = () => validerComplementAction({ etat: "initial" }, formulaire());

beforeEach(() => {
  vi.clearAllMocks();
  h.findMany.mockReset();
  vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "true");
  h.role.valeur = "admin";
  h.compte.mockResolvedValue(0);
  h.attente.mockResolvedValue(null);
  h.nomVerrouille.valeur = "enc:Exemple";
  h.apporteur.mockResolvedValue({ id: ID });
  h.presentation.mockResolvedValue({ id: ID });
  h.findUnique.mockResolvedValue(LIGNE);
  h.updateMany.mockResolvedValue({ count: 1 });
  h.create.mockResolvedValue({});
  h.commune.mockResolvedValue({ codeInsee: "38185" });
});

describe("proposer", () => {
  it("écrit la valeur chiffrée, en attente (statut par défaut de la base)", async () => {
    await expect(proposerComplement(ENTREE)).resolves.toEqual({ ok: true });
    expect(h.create).toHaveBeenCalledWith({
      data: { presentationId: ID, apporteurId: ID, type: "ville", valeur: "enc:Grenoble" },
    });
  });

  it("la présentation d'un autre apporteur : rien n'est écrit", async () => {
    h.presentation.mockResolvedValue(null);
    expect((await proposerComplement(ENTREE)).ok).toBe(false);
    expect(h.presentation.mock.calls[0]![0].where).toMatchObject({ id: ID, apporteurId: ID });
    expect(h.create).not.toHaveBeenCalled();
  });

  it("interrupteur éteint : ni lecture ni écriture", async () => {
    vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "1");
    expect((await proposerComplement(ENTREE)).ok).toBe(false);
    await expect(lireComplementsATraiter()).resolves.toEqual({ lignes: [], illisibles: [] });
    expect(h.create).not.toHaveBeenCalled();
    expect(h.findMany).not.toHaveBeenCalled();
  });

  it("une ville inconnue du référentiel (un nom de personne) : rien n'est écrit", async () => {
    h.commune.mockResolvedValue(null);
    expect((await proposerComplement({ ...ENTREE, valeur: "Camille Exemple" })).ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("référentiel des communes vide : le refus le dit, sans accuser la saisie", async () => {
    h.commune.mockResolvedValue(null);
    const r = await proposerComplement({ ...ENTREE, valeur: "Grenoble" });
    expect(r.ok === false && r.message).toContain("n'est pas disponible");
    h.commune.mockResolvedValueOnce(null).mockResolvedValue({ codeInsee: "38185" });
    const s = await proposerComplement({ ...ENTREE, valeur: "Grenobel" });
    expect(s.ok === false && s.message).toContain("Commune inconnue");
    expect(h.create).not.toHaveBeenCalled();
  });

  it("une proposition sans présentation est comptée illisible, pas avalée", async () => {
    h.findMany
      .mockResolvedValueOnce([
        { id: "c9", presentationId: "p9", type: "ville", valeur: "enc:x", proposeLe: new Date(0) },
      ])
      .mockResolvedValueOnce([]);
    await expect(lireComplementsATraiter()).resolves.toEqual({ lignes: [], illisibles: ["c9"] });
  });

  it("une valeur au chiffrement abîmé est comptée illisible, la page reste lisible", async () => {
    h.findMany.mockResolvedValueOnce([
      {
        id: "c7",
        presentationId: "p7",
        type: "ville",
        valeur: "enc:abime",
        proposeLe: new Date(0),
      },
    ]);
    await expect(lireComplementsATraiter()).resolves.toEqual({ lignes: [], illisibles: ["c7"] });
  });

  it("personne effacée entre le contrôle et l'écriture : rien n'est écrit", async () => {
    h.nomVerrouille.valeur = "[erased-rgpd-art17]";
    expect((await proposerComplement(ENTREE)).ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("plafond du jour atteint : rien n'est écrit", async () => {
    h.compte.mockResolvedValueOnce(10);
    await expect(proposerComplement(ENTREE)).resolves.toEqual({
      ok: false,
      message: "Vous avez atteint le nombre de propositions du jour. Revenez demain.",
    });
    expect(h.create).not.toHaveBeenCalled();
  });

  it("la personne présentée effacée est exclue de la recherche", async () => {
    await proposerComplement(ENTREE);
    expect(h.presentation.mock.calls[0]![0].where.personneNom).toEqual({
      not: "[erased-rgpd-art17]",
    });
  });

  it("double clic : la même valeur déjà en attente répond comme un succès, sans seconde ligne", async () => {
    h.attente.mockResolvedValue({ valeur: "enc:Grenoble" });
    h.compte.mockResolvedValue(10);
    await expect(proposerComplement(ENTREE)).resolves.toEqual({ ok: true });
    expect(h.create).not.toHaveBeenCalled();
    expect(h.attente.mock.calls[0]![0]).toMatchObject({
      where: { apporteurId: ID, presentationId: ID, type: "ville", statut: "propose" },
    });
  });

  it("doublon en attente et table absente", async () => {
    h.create.mockRejectedValueOnce({ code: "P2002" });
    await expect(proposerComplement(ENTREE)).resolves.toEqual({
      ok: false,
      message: "Déjà proposé.",
    });
    h.create.mockRejectedValueOnce({ code: "P2021" });
    expect((await proposerComplement(ENTREE)).ok).toBe(false);
  });
});

describe("décider en console", () => {
  it("valider : statut, auteur de la décision et journal sans la valeur", async () => {
    await expect(valider()).resolves.toMatchObject({ etat: "ok" });
    expect(h.updateMany.mock.calls[0]![0]).toMatchObject({
      where: { id: ID, statut: "propose" },
      data: { statut: "valide", decideParId: "admin-1" },
    });
    expect(JSON.stringify(h.journal.mock.calls)).not.toContain("Grenoble");
  });

  it.each(["editor", "reader", "viewer", ""])("rôle « %s » : rien", async (role) => {
    h.role.valeur = role;
    await expect(valider()).resolves.toMatchObject({ etat: "erreur" });
    await refuserComplementAction({ etat: "initial" }, formulaire());
    expect(h.findUnique).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("éteint : rien", async () => {
    vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "");
    await expect(valider()).resolves.toMatchObject({ etat: "erreur" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("déjà décidé entre-temps : « Déjà traité », aucun journal", async () => {
    h.updateMany.mockResolvedValue({ count: 0 });
    await expect(valider()).resolves.toEqual({ etat: "erreur", message: "Déjà traité." });
    expect(h.journal).not.toHaveBeenCalled();
  });

  it("présentation fermée ou changée d'apporteur : validation refusée, refus possible", async () => {
    h.presentation.mockResolvedValue(null);
    await expect(valider()).resolves.toMatchObject({ etat: "erreur" });
    expect(h.updateMany).not.toHaveBeenCalled();
    await expect(refuserComplementAction({ etat: "initial" }, formulaire())).resolves.toMatchObject(
      { etat: "ok" },
    );
  });

  it("une valeur en base qui ne passe plus les règles n'est pas validée", async () => {
    h.findUnique.mockResolvedValue({ ...LIGNE, valeur: "enc:Mme Exemple" });
    await expect(valider()).resolves.toMatchObject({ etat: "erreur" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
});

describe("rien ne part", () => {
  it("aucun module de « Compléter » n'appelle le réseau ni le CRM", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const dossier = "src/features/apporteurs-reseau/completer";
    for (const f of readdirSync(dossier).filter((n) => n.endsWith(".ts")))
      expect(readFileSync(`${dossier}/${f}`, "utf8"), f).not.toMatch(
        /fetch\(|crm-sync|server\/queue|lib\/email/,
      );
  });
});

describe("validés que le CRM n'a pas rangés", () => {
  const ligne = (id: string, x: object) => ({
    id,
    presentationId: "p1",
    type: "ville",
    valeur: "enc:Grenoble",
    acquitteLe: null,
    resultat: null,
    ...x,
  });

  it("établissement gardé et fiche introuvable montrés ; le reste non", async () => {
    h.findMany.mockResolvedValue([
      ligne("garde", {}),
      ligne("linkedin", { type: "page_linkedin" }),
      ligne("inconnue", { acquitteLe: new Date(), resultat: "entreprise_inconnue:3" }),
      ligne("rangee", {
        acquitteLe: new Date(),
        resultat: "entreprise_rapprochee:1_rempli_0_proposee",
      }),
    ]);
    h.presentations.mockResolvedValue([
      {
        id: "p1",
        denomination: "Test",
        siren: "123456789",
        personneEmailHash: "h1",
        apporteur: { emailHash: "h2" },
      },
    ]);
    h.etablissements.mockResolvedValue([{ presentationId: "p1", siret: "illisible" }]);
    const lues = await lireComplementsNonTransmis();
    expect(lues.map((l) => [l.id, l.motif, l.abandon])).toEqual([
      ["garde", "etablissement", false],
      ["inconnue", "entreprise_inconnue", true],
    ]);
  });

  it("nouvel essai en cours ou refusé : montré ; close pour effacement : jamais", async () => {
    h.findMany.mockResolvedValue([
      ligne("essai", { acquitteLe: new Date(), resultat: "corps:abc:2" }),
      ligne("refusee", { acquitteLe: new Date() }),
      ligne("effacee", { dernierCode: "effacement" }),
    ]);
    h.presentations.mockResolvedValue([
      {
        id: "p1",
        denomination: "Test",
        siren: "123456789",
        personneEmailHash: "h1",
        apporteur: { emailHash: "h2" },
      },
    ]);
    h.etablissements.mockResolvedValue([{ presentationId: "p1", siret: "illisible" }]);
    const lues = await lireComplementsNonTransmis();
    expect(lues.map((l) => l.id)).toEqual(["essai", "refusee"]);
  });

  it.each([
    ["entreprise_inconnue", "valide_non_transmis"],
    ["fiche_a_la_corbeille:2", "valide_non_transmis"],
    ["corps:abc:2", "valide_non_transmis"],
    ["entreprise_rapprochee:1_rempli_0_proposee", "transmis"],
  ])("à l'écran de l'apporteur, « %s » se lit « %s »", async (resultat, etat) => {
    h.apporteur.mockResolvedValue({ id: ID });
    h.presentations.mockResolvedValue([{ id: "p1" }]);
    h.findMany.mockResolvedValue([
      { presentationId: "p1", type: "ville", statut: "valide", acquitteLe: new Date(), resultat },
    ]);
    const lus = await lireMesComplements(ID);
    expect(lus?.get("p1")).toEqual([{ type: "ville", etat }]);
  });

  it("éteint : aucune lecture", async () => {
    vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "");
    await expect(lireComplementsNonTransmis()).resolves.toEqual([]);
    expect(h.findMany).not.toHaveBeenCalled();
  });
});
