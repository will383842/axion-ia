/**
 * @vitest-environment node
 *
 * « Ma page » v2 côté serveur : la fiche naît `en_apercu`, en v2, avec `presenteeComme`, l'accord v2, et AUCUNE
 * alerte à Will (elle part plus tard, au clic « C'est bon pour moi »). La v1 garde son comportement.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tm: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  inv: { updateMany: vi.fn(), create: vi.fn() },
  sub: { create: vi.fn() },
  ev: { create: vi.fn() },
  ce: { createMany: vi.fn(), create: vi.fn() },
  city: { findMany: vi.fn() },
  geo: { findMany: vi.fn().mockResolvedValue([]) },
  ap: { findUnique: vi.fn() },
  app: { findUnique: vi.fn() },
  avenant: { findFirst: vi.fn() },
  rate: vi.fn(),
  dossier: vi.fn(),
  retrait: vi.fn(),
  depot: vi.fn(),
  traiter: vi.fn(),
  telegram: vi.fn(),
  origine: vi.fn(),
  ameliorer: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMember: m.tm,
    teamQuestionnaireInvite: m.inv,
    teamQuestionnaireSubmission: m.sub,
    teamMemberEvent: m.ev,
    consentEvent: m.ce,
    city: m.city,
    communeGeo: m.geo,
    // resoudreLieu : requête SQL brute (cities / communes_geo) ; ici rendue par les mêmes maquettes de liste.
    $queryRaw: async (sql: TemplateStringsArray) =>
      sql.join("?").includes("FROM cities") ? m.city.findMany() : m.geo.findMany(),
    authorProfile: m.ap,
    apporteurReseau: m.app,
    apporteurAvenant: m.avenant,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (x: string) => `enc(${x})`,
  decryptPii: (x: string) => x,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (x: string) => `h(${x})` }));
vi.mock("@/lib/security/ip-hash", () => ({
  hashIp: (x: string | null) => (x ? `ip(${x.length})` : null),
  hashUserAgent: (x: string | null) => (x ? "ua" : null),
}));
vi.mock("@/server/equipe/photo-collaborateur", () => ({
  deposerPhotoCollaborateur: m.depot,
  retirerPhotoCollaborateur: vi.fn(),
  traiterPhoto: m.traiter,
}));
vi.mock("../donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("../retrait", () => ({ retraitDe: m.retrait }));
vi.mock("@/server/equipe/textes/ecrire", () => ({ ecrireTextesOrigine: m.origine }));
vi.mock("@/server/equipe/textes/demander", () => ({ demanderAmelioration: m.ameliorer }));
vi.mock("../alerte-telegram", () => ({ alerterPageEquipeAttendRelecture: m.telegram }));

import { demanderMaPage } from "../page-equipe";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";

const ID = "11111111-1111-4111-8111-111111111111";
const longue = (n: number) => "a".repeat(n);

const reponseV2 = (categorie: Record<string, string> = {}) => ({
  commun: {
    prenom: "Camille",
    presenteeComme: "collaboratrice",
    lieu: "Lyon",
    intitule: "Je fais connaître Axion-IA.com aux dirigeants",
    presentation: longue(320),
    langues: ["anglais"],
  },
  categorie: {
    etape_1_periode: "2008 à 2020",
    etape_1_texte: longue(60),
    secteur_1_nom: "Bâtiment",
    secteur_1_phrase: longue(60),
    chemin_ia: longue(130),
    pourquoi_axion: longue(90),
    ...categorie,
  },
});

const demandeV2 = (over: Record<string, unknown> = {}) => ({
  apporteurId: ID,
  jeton: "jeton",
  reponse: reponseV2(),
  accord: true,
  photo: Buffer.from("octets"),
  versionAccord: "v2",
  questionnaire: "v2",
  statutApresEnvoi: "en_apercu",
  ip: "203.0.113.9",
  userAgent: "ua",
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.dossier.mockResolvedValue({
    id: ID,
    statut: "signe",
    prenom: "Camille",
    nom: "Martin",
    email: "camille@example.fr",
  });
  m.retrait.mockResolvedValue(null);
  m.app.findUnique.mockResolvedValue({ signatureApporteur: { version: "2.8" } });
  m.avenant.findFirst.mockResolvedValue(null);
  m.rate.mockResolvedValue({ allowed: true });
  m.tm.findUnique.mockResolvedValue(null);
  m.tm.findFirst.mockResolvedValue(null);
  m.tm.create.mockResolvedValue({ id: "fiche-1" });
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.ce.createMany.mockResolvedValue({});
  m.ev.create.mockResolvedValue({});
  m.inv.create.mockResolvedValue({ id: "trace-1" });
  m.inv.updateMany.mockResolvedValue({ count: 0 });
  m.sub.create.mockResolvedValue({});
  m.city.findMany.mockResolvedValue([]);
  m.geo.findMany.mockResolvedValue([]);
  m.ap.findUnique.mockResolvedValue(null);
  m.traiter.mockResolvedValue({ ok: true, avertissements: [] });
  m.depot.mockResolvedValue({ ok: true, slug: "camille" });
  m.telegram.mockResolvedValue("envoye");
  m.origine.mockResolvedValue(3);
  m.ameliorer.mockResolvedValue({ ok: true, id: "a1" });
});

describe("demanderMaPage en v2", () => {
  it("fiche créée en_apercu, v2, presenteeComme écrit, accord v2, AUCUNE alerte", async () => {
    const r = await demanderMaPage(demandeV2() as never);
    expect(r).toMatchObject({ ok: true, memberId: "fiche-1", appliquee: true });
    const data = m.tm.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      status: "en_apercu",
      questionnaireVersion: "v2",
      jobTitle: "Je fais connaître Axion-IA.com aux dirigeants",
      publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
    });
    expect(data.categoryAnswers.commun).toEqual({ presenteeComme: "collaboratrice" });
    expect(data.categoryAnswers.categorie.chemin_ia).toHaveLength(130);
    expect(m.telegram).not.toHaveBeenCalled();
  });

  it("RED-1c : les textes d'origine sont rangés dans la transaction, puis l'amélioration est demandée après", async () => {
    const ordre: string[] = [];
    m.origine.mockImplementation(async () => {
      ordre.push("origine");
      return 3;
    });
    m.ev.create.mockImplementation(async () => {
      ordre.push("evenement");
      return {};
    });
    m.ameliorer.mockImplementation(async () => {
      ordre.push("amelioration");
      return { ok: true, id: "a1" };
    });
    await demanderMaPage(demandeV2() as never);
    expect(ordre).toEqual(["origine", "evenement", "amelioration"]);
    const [tx, memberId, plat] = m.origine.mock.calls[0]!;
    expect(tx).toHaveProperty("teamMember");
    expect(memberId).toBe("fiche-1");
    expect(plat).toMatchObject({
      intitule: "Je fais connaître Axion-IA.com aux dirigeants",
      chemin_ia: longue(130),
      etape_1_texte: longue(60),
    });
    expect(m.ameliorer).toHaveBeenCalledWith({
      memberId: "fiche-1",
      origine: "envoi_reponses",
      demandePar: "personne",
    });
  });

  it("RED-1c : un échec de la demande d'amélioration ne change pas le résultat ok", async () => {
    m.ameliorer.mockRejectedValue(new Error("redis"));
    const r = await demanderMaPage(demandeV2() as never);
    expect(r).toMatchObject({ ok: true, memberId: "fiche-1", appliquee: true });
    m.ameliorer.mockResolvedValue({ ok: false, motif: "eteint" });
    expect(await demanderMaPage(demandeV2({ ip: "203.0.113.10" }) as never)).toMatchObject({
      ok: true,
    });
  });

  it("RED-1c : fiche déjà publiée (rien appliqué) : aucun texte rangé, aucune amélioration", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: "fiche-1",
      status: "publie",
      category: "apporteur",
      erasureRequestedAt: null,
      withdrawnAt: null,
      photoStoragePath: "x",
      photoRefusMotif: null,
      apporteurReseauId: ID,
    });
    const r = await demanderMaPage(demandeV2() as never);
    expect(r).toMatchObject({ ok: true, appliquee: false });
    expect(m.origine).not.toHaveBeenCalled();
    expect(m.ameliorer).not.toHaveBeenCalled();
  });

  it("RED-1c : en v1, rien n'est rangé ni demandé", async () => {
    const r = await demanderMaPage(
      demandeV2({
        questionnaire: "v1",
        versionAccord: "v1",
        statutApresEnvoi: "a_valider",
        reponse: {
          commun: {
            prenom: "Camille",
            lieu: "Lyon",
            intitule: "Je présente Axion IA",
            presentation: longue(320),
            apport: "Je mets en relation.",
            langues: [],
          },
          categorie: {
            metier_precedent: "Comptable",
            entreprises_connues: "PME",
            pourquoi_axion: "Utile",
            premier_echange: "Un café",
            promesse: "Une mise en relation",
          },
        },
      }) as never,
    );
    expect(r).toMatchObject({ ok: true });
    expect(m.origine).not.toHaveBeenCalled();
    expect(m.ameliorer).not.toHaveBeenCalled();
  });

  it("la preuve d'accord utilise le formulaire v2", async () => {
    await demanderMaPage(demandeV2() as never);
    const lignes = m.ce.createMany.mock.calls[0]![0].data;
    expect(lignes[0]).toMatchObject({
      formRef: TEAM_CONSENT_VERSIONS.publication.apporteurV2.formRef,
      consentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
    });
  });

  it("une fiche a_valider renvoyée par « Préparer ma page » repasse à en_apercu", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: "fiche-1",
      status: "a_valider",
      category: "apporteur",
      erasureRequestedAt: null,
      withdrawnAt: null,
      photoStoragePath: "x",
      photoRefusMotif: null,
      apporteurReseauId: ID,
    });
    const r = await demanderMaPage(demandeV2() as never);
    expect(r).toMatchObject({ ok: true, appliquee: true });
    expect(m.tm.updateMany.mock.calls[0]![0].data.status).toBe("en_apercu");
    expect(m.telegram).not.toHaveBeenCalled();
  });

  it("accord à renouveler : fiche a_valider en v1 → accord v2 enregistré, statut en_apercu, rien supprimé", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: "fiche-1",
      status: "a_valider",
      category: "apporteur",
      erasureRequestedAt: null,
      withdrawnAt: null,
      photoStoragePath: "x",
      photoRefusMotif: null,
      apporteurReseauId: ID,
      publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV1.version,
    });
    const r = await demanderMaPage(demandeV2({ photo: null }) as never);
    expect(r).toMatchObject({ ok: true, appliquee: true });
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data.publicationConsentVersion).toBe("team-publication-apporteur-v2");
    expect(data.status).toBe("en_apercu");
    expect(m.sub.create).toHaveBeenCalledTimes(1);
  });

  it("groupe incomplet (étape sans texte) : refus avant tout effet", async () => {
    const r = await demanderMaPage(
      demandeV2({ reponse: reponseV2({ etape_2_periode: "2021" }) }) as never,
    );
    expect(r).toMatchObject({ ok: false, motif: "invalide" });
    expect(m.tm.create).not.toHaveBeenCalled();
  });

  it("sans questionnaire ni statut demandés (v1) : a_valider et alerte comme avant", async () => {
    const r = await demanderMaPage({
      apporteurId: ID,
      jeton: "jeton",
      reponse: {
        commun: {
          prenom: "Camille",
          lieu: "Lyon",
          intitule: "Je présente Axion IA",
          presentation: longue(320),
          apport: "Je mets en relation.",
          langues: [],
        },
        categorie: {
          metier_precedent: "Comptable",
          entreprises_connues: "PME",
          pourquoi_axion: "Utile",
          premier_echange: "Un café",
          promesse: "Une mise en relation",
        },
      },
      accord: true,
      photo: Buffer.from("octets"),
      ip: "203.0.113.9",
      userAgent: "ua",
    } as never);
    expect(r.ok).toBe(true);
    expect(m.tm.create.mock.calls[0]![0].data.status).toBe("a_valider");
    expect(m.telegram).toHaveBeenCalledTimes(1);
  });
});
