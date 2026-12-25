import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { encryptPii } from "@/lib/pii-crypto";

// Contrat 2.6 : présentations existantes d'avant la 2.6 (toute l'entreprise) ; écriture du SIRET simulée.
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
    lireSiretsDevis: async () => new Map(),
    lireDecisionsAAttribuer: async () => new Map(),
    lireAAttribuerEnAttente: async () => [],
    ouvrirAAttribuer: vi.fn(async () => true),
    enregistrerEtablissement: vi.fn(async () => undefined),
  };
});
vi.mock("server-only", () => ({}));
const findUnique = vi.fn();
const count = vi.fn();
const findMany = vi.fn();
const creerPresentation = vi.fn();
const enqueueEmail = vi.fn();
const envoyer = vi.fn();
const alerterEntreprisePresentee = vi.fn();
const priseEnChargeSocieteOccupe = vi.fn();

vi.mock("../occupation", () => ({
  priseEnChargeSocieteOccupe: (...a: unknown[]) => priseEnChargeSocieteOccupe(...a),
}));
vi.mock("../file-attente", () => ({
  consommerSiRedeclaration: vi.fn(async () => false),
  lireIdsEnAttente: vi.fn(async () => new Set()),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: (...a: unknown[]) => findUnique(...a) },
    presentationEntreprise: {
      count: (...a: unknown[]) => count(...a),
      findMany: (...a: unknown[]) => findMany(...a),
    },
  },
}));
vi.mock("../presentations", () => ({
  creerPresentation: (...a: unknown[]) => creerPresentation(...a),
  nomComplet: () => "Éloïse Lefèvre",
  presentationOccupe: (p: { statut: string }) =>
    p.statut === "reservee" || p.statut === "confirmee",
}));
vi.mock("../reservation-presentation", () => ({
  lireReservations: async () => new Map(),
  lireIdsEnGrace: async () => [],
}));
const envoyerAccuseDeclaration = vi.fn();
vi.mock("../emails-reservation", () => ({
  envoyerAccuseDeclaration: (...a: unknown[]) => envoyerAccuseDeclaration(...a),
}));
vi.mock("../envois", () => ({ envoyer: (...a: unknown[]) => envoyer(...a) }));
vi.mock("../alerte-telegram", () => ({
  alerterEntreprisePresentee: (...a: unknown[]) => alerterEntreprisePresentee(...a),
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => enqueueEmail(...a),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { MESSAGE_DEJA, MESSAGE_NEUTRE, declarerEntreprise } from "../declaration-entreprise";
import { consommerSiRedeclaration, lireIdsEnAttente } from "../file-attente";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const MAINTENANT = new Date("2026-10-05T10:00:00Z");
const BONNE = {
  siret: "73282932000074",
  denomination: "Boulangerie Martin",
  adresseRue: "12 rue des Fleurs",
  adresseCodePostal: "69006",
  adresseVille: "Lyon",
  adresseOrigine: "modifiee",
  personnePrenom: "Claire",
  personneNomFamille: "Durand",
  personneFonction: "Gérante",
  personneEmail: "claire@exemple.fr",
  personneTelephone: "06 12 34 56 78",
  dateContact: "2026-10-01",
};

beforeEach(() => {
  vi.clearAllMocks();
  findUnique.mockResolvedValue({ statut: "signe", prenom: "x", nom: "y" });
  count.mockResolvedValue(0);
  findMany.mockResolvedValue([]);
  creerPresentation.mockResolvedValue({ ok: true, id: "p1" });
  enqueueEmail.mockResolvedValue({ garePourValidation: false });
  alerterEntreprisePresentee.mockResolvedValue("envoye");
  priseEnChargeSocieteOccupe.mockResolvedValue(false);
});

describe("declarerEntreprise", () => {
  it("accusé de réservation : appelé pour la déclaration créée", async () => {
    await declarerEntreprise(ID, BONNE, MAINTENANT);
    expect(envoyerAccuseDeclaration).toHaveBeenCalledTimes(1);
    expect(envoyerAccuseDeclaration).toHaveBeenCalledWith("p1");
  });

  it("accusé de réservation : JAMAIS si la déclaration est conservée en attente (art. 3.5)", async () => {
    vi.mocked(lireIdsEnAttente).mockResolvedValueOnce(new Set(["p1"]));
    const r = await declarerEntreprise(ID, BONNE, MAINTENANT);
    expect(r).toEqual({ ok: true });
    expect(envoyerAccuseDeclaration).not.toHaveBeenCalled();
  });

  it("accusé de réservation : un échec de l'accusé n'annule pas la déclaration", async () => {
    envoyerAccuseDeclaration.mockRejectedValueOnce(new Error("panne"));
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: true });
  });

  it("téléphone vide : enregistré null", async () => {
    const r = await declarerEntreprise(ID, { ...BONNE, personneTelephone: "" }, MAINTENANT);
    expect(r).toEqual({ ok: true });
    expect(creerPresentation.mock.calls[0]![0].personneTelephone).toBeNull();
  });

  it("succès : crée la présentation « à traiter », alerte Williams, n'envoie rien à l'entreprise", async () => {
    const r = await declarerEntreprise(ID, BONNE, MAINTENANT);
    expect(r).toEqual({ ok: true });
    const saisie = creerPresentation.mock.calls[0]![0];
    expect(saisie).toMatchObject({
      apporteurId: ID,
      siret: "73282932000074",
      personneFonction: "Gérante",
      dateEchange: "2026-10-01",
      recueAt: MAINTENANT,
      // L'ancien champ garde « Prénom Nom » ; le détail va dans la table des coordonnées.
      personneNom: "Claire Durand",
      personneTelephone: "+33612345678",
      coordonnees: {
        prenom: "Claire",
        nomFamille: "Durand",
        adresse: "12 rue des Fleurs, 69006 Lyon",
        origine: "modifiee",
      },
    });
    // Un seul e-mail, INTERNE, sans donnée sur la personne rencontrée.
    expect(enqueueEmail).toHaveBeenCalledTimes(1);
    const [gabarit, destinataire, , payload] = enqueueEmail.mock.calls[0]!;
    expect(gabarit).toBe("apporteur-declaration-recue");
    expect(destinataire).toBe("contact@axion-ia.com");
    expect(JSON.stringify(payload)).not.toContain("claire@exemple.fr");
    expect(JSON.stringify(payload)).not.toContain("Durand");
    expect(envoyer).not.toHaveBeenCalled();
    // Telegram : salon DÉDIÉ, prénom + initiale seulement, ville encore inconnue.
    expect(alerterEntreprisePresentee).toHaveBeenCalledWith({
      presentationId: "p1",
      denomination: "Boulangerie Martin",
      ville: null,
      recueAt: MAINTENANT,
      prenom: "x",
      nom: "y",
      lienConsole: expect.stringContaining("/apporteurs/entreprises?onglet=a-traiter"),
    });
  });

  it("un champ obligatoire manquant (adresse, prénom, nom, poste) : rien n'est créé", async () => {
    for (const cle of ["adresseRue", "personnePrenom", "personneNomFamille", "personneFonction"]) {
      const r = await declarerEntreprise(ID, { ...BONNE, [cle]: "" }, MAINTENANT);
      expect(r.ok).toBe(false);
    }
    expect(creerPresentation).not.toHaveBeenCalled();
  });

  it("l'ancien formulaire (personneNom seul) : « rechargez la page », rien n'est créé", async () => {
    const { personnePrenom: _p, personneNomFamille: _n, ...ancien } = BONNE;
    const r = await declarerEntreprise(ID, { ...ancien, personneNom: "Claire Durand" }, MAINTENANT);
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("rechargez la page") });
    expect(creerPresentation).not.toHaveBeenCalled();
  });

  it("T2 : Telegram reçoit la ville lue au registre", async () => {
    creerPresentation.mockResolvedValue({
      ok: true,
      id: "p1",
      ville: "LYON 6EME",
      etatRegistre: "active",
    });
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: true });
    expect(alerterEntreprisePresentee.mock.calls[0]![0].ville).toBe("LYON 6EME");
  });

  it("T2 : registre indisponible = déclaration acceptée, ville inconnue", async () => {
    creerPresentation.mockResolvedValue({
      ok: true,
      id: "p1",
      ville: null,
      etatRegistre: "indisponible",
    });
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: true });
    expect(alerterEntreprisePresentee.mock.calls[0]![0].ville).toBeNull();
  });

  it("T2 : établissement fermé = acceptée, signalée dans la ville de l'alerte", async () => {
    creerPresentation.mockResolvedValue({
      ok: true,
      id: "p1",
      ville: "LYON 6EME",
      etatRegistre: "fermee",
    });
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: true });
    expect(alerterEntreprisePresentee.mock.calls[0]![0].ville).toBe(
      "LYON 6EME (établissement fermé au registre)",
    );
    // REFUSER_SI_FERME = false : l'option transmise ne refuse pas.
    expect(creerPresentation.mock.calls[0]![2]).toEqual({ refuserSiFerme: false });
  });

  it("une panne de l'alerte Telegram n'annule pas la déclaration", async () => {
    alerterEntreprisePresentee.mockRejectedValue(new Error("telegram"));
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: true });
  });

  it("refuse un apporteur dont le contrat n'est pas signé", async () => {
    findUnique.mockResolvedValue({ statut: "a_verifier", prenom: "x", nom: "y" });
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({
      ok: false,
      message: MESSAGE_NEUTRE,
    });
    expect(creerPresentation).not.toHaveBeenCalled();
    expect(enqueueEmail).not.toHaveBeenCalled();
  });

  it("refuse un apporteur inconnu", async () => {
    findUnique.mockResolvedValue(null);
    expect((await declarerEntreprise(ID, BONNE, MAINTENANT)).ok).toBe(false);
  });

  it("refuse une saisie invalide sans rien écrire", async () => {
    const r = await declarerEntreprise(ID, { ...BONNE, dateContact: "2026-10-06" }, MAINTENANT);
    expect(r.ok).toBe(false);
    expect(creerPresentation).not.toHaveBeenCalled();
  });

  it("aucun plafond par apporteur : même après 500 déclarations en 24 h, la suivante passe (art. 3.7)", async () => {
    count.mockResolvedValue(500);
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: true });
    expect(creerPresentation).toHaveBeenCalledTimes(1);
    expect(count).not.toHaveBeenCalled();
  });

  it("doublon : sa propre déclaration encore en cours n'est pas redéclarée", async () => {
    findMany.mockResolvedValue([{ statut: "reservee", protegeeJusquAt: null }]);
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({
      ok: false,
      message: MESSAGE_DEJA,
    });
    expect(creerPresentation).not.toHaveBeenCalled();
  });

  it("art. 3.5 : une entreprise prise en charge par la Société est REÇUE comme derrière un apporteur", async () => {
    priseEnChargeSocieteOccupe.mockResolvedValue(true);
    expect((await declarerEntreprise(ID, BONNE, MAINTENANT)).ok).toBe(true);
    expect(creerPresentation).toHaveBeenCalledTimes(1);
    // La règle vit DANS `creerPresentation`, sous le verrou par SIREN : le formulaire lui délègue
    // tout (ici simulé) et n'ajoute aucun refus ni aucun message propre à la Société.
    expect(creerPresentation.mock.calls[0]![0]).toMatchObject({ siret: BONNE.siret });
  });

  it("🔑 point 1 : la fenêtre de 30 jours d'une réservation échue ne bloque pas l'apporteur lui-même (art. 3.2, 3.4 bis)", async () => {
    // La requête « siennes » lit aussi les `terminee` (art. 3.4 bis : elles fixent le terme), mais
    // seules reservee/confirmee comptent dans le doublon : une `terminee` en grâce ne bloque pas.
    findMany.mockResolvedValue([{ statut: "terminee", protegeeJusquAt: null }]);
    await declarerEntreprise(ID, BONNE, MAINTENANT);
    const where = findMany.mock.calls[0]![0].where;
    expect(where.apporteurId).toBe(ID);
    expect(where.statut).toEqual({ in: ["reservee", "confirmee", "terminee"] });
    expect(where.OR).toBeUndefined();
    expect(creerPresentation).toHaveBeenCalled();
  });

  it("art. 3.4 bis : le refus de `creerPresentation` est rendu tel quel et ne consomme AUCUNE place en file", async () => {
    const message =
      "Vous avez déjà présenté cette entreprise jusqu'au 30 octobre 2026. Pour la présenter à nouveau, indiquez un nouveau contact avec elle, daté après le 30 octobre 2026.";
    creerPresentation.mockResolvedValue({ ok: false, message, refus: "apres_terme" });
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: false, message });
    expect(consommerSiRedeclaration).not.toHaveBeenCalled();
    expect(enqueueEmail).not.toHaveBeenCalled();
    expect(alerterEntreprisePresentee).not.toHaveBeenCalled();
  });

  it("doublon constaté sous verrou : message habituel du formulaire", async () => {
    creerPresentation.mockResolvedValue({ ok: false, message: "x", refus: "doublon" });
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({
      ok: false,
      message: MESSAGE_DEJA,
    });
    expect(consommerSiRedeclaration).not.toHaveBeenCalled();
  });

  it("coordonnées de l'apporteur : le message est rendu à l'apporteur", async () => {
    const message = "Nous ne pouvons pas enregistrer cette déclaration telle quelle.";
    creerPresentation.mockResolvedValue({ ok: false, message, refus: "coordonnees_apporteur" });
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: false, message });
  });

  it("une entreprise attribuée à un autre apporteur est reçue sans rien révéler", async () => {
    // La recherche de doublon ne porte QUE sur l'apporteur : aucun autre n'est lu.
    await declarerEntreprise(ID, BONNE, MAINTENANT);
    expect(findMany.mock.calls[0]![0].where.apporteurId).toBe(ID);
    expect(creerPresentation).toHaveBeenCalledTimes(1);
  });

  it("une panne de file n'annule pas la déclaration", async () => {
    enqueueEmail.mockRejectedValue(new Error("redis"));
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: true });
  });
});

describe("prénom et nom de l'apporteur : chiffrés en base, jamais chiffrés à la sortie", () => {
  beforeEach(() => vi.stubEnv("PII_ENCRYPTION_KEY", "a".repeat(64)));
  afterEach(() => vi.unstubAllEnvs());

  it("l'alerte reçoit le prénom et le nom déchiffrés", async () => {
    findUnique.mockResolvedValue({
      statut: "signe",
      prenom: encryptPii("Camille"),
      nom: encryptPii("Exemple"),
    });
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: true });
    expect(alerterEntreprisePresentee.mock.calls[0]![0]).toMatchObject({
      prenom: "Camille",
      nom: "Exemple",
    });
    expect(enqueueEmail.mock.calls[0]![3]).toMatchObject({ apporteur: "Camille Exemple" });
  });

  it("valeurs illisibles : champs vides, la déclaration n'échoue pas", async () => {
    findUnique.mockResolvedValue({ statut: "signe", prenom: "enc:v1:00:00:00", nom: "enc:v1:x" });
    expect(await declarerEntreprise(ID, BONNE, MAINTENANT)).toEqual({ ok: true });
    expect(alerterEntreprisePresentee.mock.calls[0]![0]).toMatchObject({ prenom: "", nom: "" });
    expect(enqueueEmail.mock.calls[0]![3]).toMatchObject({ apporteur: "" });
  });
});
