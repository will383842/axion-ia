/**
 * @vitest-environment node
 *
 * Lot 39, PR 3 — « demander ma page » depuis l'espace : le serveur.
 * Double clic = une fiche ; accords horodatés et versionnés ; photo refusée sans case ; refus si contrat non
 * signé / résilié / retiré ; clause éteinte ; aucun lien d'espace ni jeton dans les journaux.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  red: { findUnique: vi.fn(), createMany: vi.fn() },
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
    teamMemberRedirection: m.red,
    apporteurReseau: m.app,
    apporteurAvenant: m.avenant,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: vi.fn() }));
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
vi.mock("../alerte-telegram", () => ({ alerterPageEquipeAttendRelecture: m.telegram }));

import { demanderMaPage, MESSAGE_PAGE_INDISPONIBLE } from "../page-equipe";
import { empreinteSlug } from "@/lib/equipe/redirections";
import { CLAUSE_PAGE_EQUIPE, CONSENTEMENT_PAGE_EQUIPE } from "../page-equipe-regles";

const ID = "11111111-1111-4111-8111-111111111111";
const JETON = "jeton-secret-de-l-espace";
const PHOTO = Buffer.from("octets");

const dossier = (over: Record<string, unknown> = {}) => ({
  id: ID,
  statut: "signe",
  prenom: "Julie",
  nom: "Martin",
  email: "julie@example.fr",
  ...over,
});

const longue = "a".repeat(320);
const reponse = (commun: Record<string, unknown> = {}) => ({
  commun: {
    prenom: "Julie",
    lieu: "Annecy",
    intitule: "Je présente Axion IA aux dirigeants",
    presentation: longue,
    apport: "Je mets en relation les dirigeants.",
    langues: ["français"],
    ...commun,
  },
  categorie: {
    metier_precedent: "Comptable pendant dix ans",
    entreprises_connues: "PME du bâtiment",
    pourquoi_axion: "Parce que c'est utile",
    premier_echange: "Un café, puis un appel",
    promesse: "Une mise en relation",
  },
});

const demande = (over: Record<string, unknown> = {}) => ({
  apporteurId: ID,
  jeton: JETON,
  reponse: reponse(),
  accord: true,
  photo: PHOTO,
  ip: "203.0.113.9",
  userAgent: "Mozilla/5.0",
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.dossier.mockResolvedValue(dossier());
  m.retrait.mockResolvedValue(null);
  m.app.findUnique.mockResolvedValue({ signatureApporteur: { version: "2.8" } });
  m.avenant.findFirst.mockResolvedValue(null);
  m.rate.mockResolvedValue({ allowed: true });
  m.tm.findUnique.mockResolvedValue(null);
  m.tm.findFirst.mockResolvedValue(null);
  m.tm.create.mockResolvedValue({ id: "fiche-1" });
  m.ce.create.mockResolvedValue({});
  m.ev.create.mockResolvedValue({});
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.inv.create.mockResolvedValue({ id: "trace-1" });
  m.inv.updateMany.mockResolvedValue({ count: 0 });
  m.city.findMany.mockResolvedValue([]);
  m.geo.findMany.mockResolvedValue([]);
  m.ap.findUnique.mockResolvedValue(null);
  m.traiter.mockResolvedValue({ ok: true, avertissements: [] });
  m.depot.mockResolvedValue({ ok: true, slug: "julie" });
  m.telegram.mockResolvedValue("envoye");
  m.red.findUnique.mockResolvedValue(null);
  m.red.createMany.mockResolvedValue({ count: 1 });
});

afterEach(() => vi.unstubAllEnvs());

describe("contrat signé 2.8 : la case de « Ma page » suffit (aucun avenant)", () => {
  beforeEach(() => {
    m.app.findUnique.mockResolvedValue({ signatureApporteur: { version: "2.8" } });
  });
  it("case cochée : la demande est acceptée sans option, accord daté et versionné, fiche à valider", async () => {
    const r = await demanderMaPage(demande() as never);
    expect(r.ok).toBe(true);
    const data = m.tm.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      status: "a_valider",
      pageClauseAccordVersion: CLAUSE_PAGE_EQUIPE.version,
      photoEtat: "a_valider",
      photoValideeAt: null,
    });
    expect(data.pageClauseAccordAt).toBeInstanceOf(Date);
  });
  it("lieu ambigu : categoryAnswers.lieu.departementAPreciser est écrit ; lieu clair : absent", async () => {
    m.geo.findMany.mockResolvedValue([
      { nom: "Saint-Pierre", departement: "15", latitude: 1, longitude: 1 },
      { nom: "Saint-Pierre", departement: "67", latitude: 2, longitude: 2 },
    ]);
    await demanderMaPage(demande({ reponse: reponse({ lieu: "Saint-Pierre" }) }) as never);
    const ambigu = m.tm.create.mock.calls[0]![0].data;
    expect(ambigu.categoryAnswers.lieu).toEqual({ departementAPreciser: true });
    expect(ambigu.departmentCode).toBeNull();
    m.tm.create.mockClear();
    m.geo.findMany.mockResolvedValue([]);
    m.city.findMany.mockResolvedValue([
      { slug: "annecy", name: "Annecy", departmentCode: "74", latitude: 45.9, longitude: 6.12 },
    ]);
    await demanderMaPage(demande() as never);
    expect(m.tm.create.mock.calls[0]![0].data.categoryAnswers).not.toHaveProperty("lieu");
  });
  it("adresse : ville de la fiche et case cochée → prénom-ville ; case non cochée → prénom-département", async () => {
    m.city.findMany.mockResolvedValue([
      { slug: "lyon", name: "Lyon", departmentCode: "69", latitude: 45.76, longitude: 4.83 },
    ]);
    await demanderMaPage(
      demande({ afficherVille: true, reponse: reponse({ lieu: "Lyon" }) }) as never,
    );
    expect(m.tm.create.mock.calls[0]![0].data.slug).toBe("julie-lyon");
    m.tm.create.mockClear();
    await demanderMaPage(
      demande({ afficherVille: false, reponse: reponse({ lieu: "Lyon" }) }) as never,
    );
    expect(m.tm.create.mock.calls[0]![0].data.slug).toBe("julie-rhone");
  });
  describe("B1 : la ville ne reste jamais dans l'adresse quand « Afficher ma ville » est décochée", () => {
    const lyon = {
      slug: "lyon",
      name: "Lyon",
      departmentCode: "69",
      latitude: 45.76,
      longitude: 4.83,
    };
    const brouillon = (over: Record<string, unknown> = {}) => ({
      id: "fiche-1",
      slug: "julie-lyon",
      status: "a_valider",
      category: "apporteur",
      erasureRequestedAt: null,
      publishedAt: null,
      apporteurReseauId: ID,
      ...over,
    });
    it("1er envoi coché (julie-lyon), renvoi décoché, jamais publiée : le slug est recalculé (julie-rhone)", async () => {
      m.city.findMany.mockResolvedValue([lyon]);
      m.tm.findUnique.mockResolvedValue(brouillon());
      await demanderMaPage(demande({ afficherVille: false }) as never);
      expect(m.tm.updateMany.mock.calls[0]![0].data).toMatchObject({
        slug: "julie-rhone",
        afficherVille: false,
      });
    });
    it("page redemandée après un retrait, jamais publiée, case décochée : slug sans ville", async () => {
      m.city.findMany.mockResolvedValue([lyon]);
      m.tm.findUnique.mockResolvedValue(brouillon({ status: "retire" }));
      await demanderMaPage(demande({ afficherVille: false }) as never);
      expect(m.tm.updateMany.mock.calls[0]![0].data.slug).toBe("julie-rhone");
    });
    it("page provisoire retirée puis redemandée sous une autre adresse : l'ancienne garde son 307 (empreinte)", async () => {
      vi.stubEnv("PII_EMPREINTE_SECRET", "secret-de-test-redirections");
      m.city.findMany.mockResolvedValue([lyon]);
      m.tm.findUnique.mockResolvedValue(
        brouillon({
          status: "retire",
          provisoireEnLigneAt: null,
          provisoireGabarit: "provisoire-v1",
        }),
      );
      await demanderMaPage(demande({ afficherVille: false }) as never);
      expect(m.tm.updateMany.mock.calls[0]![0].data.slug).toBe("julie-rhone");
      expect(m.red.createMany).toHaveBeenCalledTimes(1);
      expect(m.red.createMany.mock.calls[0]![0].data).toEqual([
        { empreinte: empreinteSlug("julie-lyon"), motif: "retrait" },
      ]);
      // Jamais en ligne : rien à garder, l'ancienne adresse répond 404.
      m.red.createMany.mockClear();
      m.tm.findUnique.mockResolvedValue(brouillon({ status: "retire" }));
      await demanderMaPage(demande({ afficherVille: false }) as never);
      expect(m.red.createMany).not.toHaveBeenCalled();
    });
    it("page provisoire en ligne (adresse partagée dès le premier jour, D4) : jamais recalculée, même case décochée", async () => {
      m.city.findMany.mockResolvedValue([lyon]);
      m.tm.findUnique.mockResolvedValue(
        brouillon({
          status: "provisoire",
          slug: "julie-lyon",
          provisoireEnLigneAt: new Date("2026-12-10T10:00:00Z"),
        }),
      );
      await demanderMaPage(demande({ afficherVille: false }) as never);
      const data = m.tm.updateMany.mock.calls[0]![0].data;
      expect(data).not.toHaveProperty("slug");
      // La mise en ligne provisoire n'est pas touchée par « Ma page » : seule la publication l'éteint.
      expect(data).not.toHaveProperty("provisoireEnLigneAt");
    });
    it("E : commune ambiguë dans « Ma page » : la page générique garde son département, son point et ses coordonnées", async () => {
      m.geo.findMany.mockResolvedValue([
        { nom: "Saint-Pierre", departement: "15", latitude: 1, longitude: 1 },
        { nom: "Saint-Pierre", departement: "67", latitude: 2, longitude: 2 },
      ]);
      m.tm.findUnique.mockResolvedValue(
        brouillon({
          status: "provisoire",
          slug: "julie-isere",
          provisoireEnLigneAt: new Date("2026-12-10T10:00:00Z"),
          departmentCode: "38",
          citySlug: null,
          locationLabel: "Isère",
          latitude: 45.19,
          longitude: 5.72,
        }),
      );
      await demanderMaPage(demande({ reponse: reponse({ lieu: "Saint-Pierre" }) }) as never);
      const data = m.tm.updateMany.mock.calls[0]![0].data;
      expect(data).toMatchObject({
        departmentCode: "38",
        locationLabel: "Isère",
        latitude: 45.19,
        longitude: 5.72,
      });
      // Le signalement « département à préciser » reste écrit pour la console.
      expect(data.categoryAnswers.lieu).toEqual({ departementAPreciser: true });
    });
    it("E : même saisie ambiguë sur une fiche NON provisoire : le lieu est bien remis à zéro", async () => {
      m.geo.findMany.mockResolvedValue([
        { nom: "Saint-Pierre", departement: "15", latitude: 1, longitude: 1 },
        { nom: "Saint-Pierre", departement: "67", latitude: 2, longitude: 2 },
      ]);
      m.tm.findUnique.mockResolvedValue(brouillon({ departmentCode: "38" }));
      await demanderMaPage(demande({ reponse: reponse({ lieu: "Saint-Pierre" }) }) as never);
      expect(m.tm.updateMany.mock.calls[0]![0].data.departmentCode).toBeNull();
    });
    it("H : prénom saisi tout en minuscules : majuscule aussi quand « Ma page » le réécrit", async () => {
      m.tm.findUnique.mockResolvedValue(null);
      await demanderMaPage(demande() as never);
      const data = (m.tm.create.mock.calls[0] ?? m.tm.updateMany.mock.calls[0])![0].data;
      expect(data.firstName).toMatch(/^\p{Lu}/u);
    });
    it("case cochée : le slug avec la ville est conservé tel quel (pas de changement inutile)", async () => {
      m.city.findMany.mockResolvedValue([lyon]);
      m.tm.findUnique.mockResolvedValue(brouillon());
      await demanderMaPage(
        demande({ afficherVille: true, reponse: reponse({ lieu: "Lyon" }) }) as never,
      );
      expect(m.tm.updateMany.mock.calls[0]![0].data).not.toHaveProperty("slug");
    });
    it("décochée et déjà sans ville (julie-rhone-2) : slug conservé", async () => {
      m.city.findMany.mockResolvedValue([lyon]);
      m.tm.findUnique.mockResolvedValue(brouillon({ slug: "julie-rhone-2" }));
      await demanderMaPage(demande({ afficherVille: false }) as never);
      expect(m.tm.updateMany.mock.calls[0]![0].data).not.toHaveProperty("slug");
    });
    it("déjà publiée une fois (retirée) : l'adresse est figée, jamais recalculée", async () => {
      m.city.findMany.mockResolvedValue([lyon]);
      m.tm.findUnique.mockResolvedValue(
        brouillon({ status: "retire", publishedAt: new Date("2026-12-01") }),
      );
      await demanderMaPage(demande({ afficherVille: false }) as never);
      expect(m.tm.updateMany.mock.calls[0]![0].data).not.toHaveProperty("slug");
    });
  });
  it("sans case cochée : refus, rien n'est écrit", async () => {
    const r = await demanderMaPage(demande({ accord: false }) as never);
    expect(r).toMatchObject({ ok: false, motif: "accord" });
    expect(m.tm.create).not.toHaveBeenCalled();
    expect(m.depot).not.toHaveBeenCalled();
  });
  it("dossier non contresigné : refus, rien n'est écrit", async () => {
    m.dossier.mockResolvedValue(dossier({ statut: "a_verifier" }));
    const r = await demanderMaPage(demande() as never);
    expect(r).toEqual({ ok: false, motif: "indisponible", message: MESSAGE_PAGE_INDISPONIBLE });
    expect(m.tm.create).not.toHaveBeenCalled();
  });
});

describe("éligibilité", () => {
  it.each([
    ["contrat non signé", { statut: "dossier_en_cours" }],
    ["contrat en vérification", { statut: "a_verifier" }],
    ["contrat résilié", { statut: "resilie" }],
    ["mode restreint", { restreint: true }],
  ])("refus : %s", async (_n, over) => {
    m.dossier.mockResolvedValue(dossier(over));
    const r = await demanderMaPage(demande() as never);
    expect(r.ok).toBe(false);
    expect(m.tm.create).not.toHaveBeenCalled();
  });
  it("refus : lien faux (dossier introuvable)", async () => {
    m.dossier.mockResolvedValue(null);
    expect((await demanderMaPage(demande() as never)).ok).toBe(false);
  });
  it("refus : retiré du réseau", async () => {
    m.retrait.mockResolvedValue(new Date());
    expect((await demanderMaPage(demande() as never)).ok).toBe(false);
    expect(m.tm.create).not.toHaveBeenCalled();
  });
});

describe("accord et photo", () => {
  it("case oubliée puis renvoi immédiat : la première erreur ne consomme pas le créneau « déjà en cours »", async () => {
    const vus: string[] = [];
    m.rate.mockImplementation(async (cle: string) => {
      vus.push(cle);
      return { allowed: !(cle.includes(":clic:") && vus.filter((k) => k === cle).length > 1) };
    });
    const premier = await demanderMaPage(demande({ accord: false }) as never);
    expect(premier).toMatchObject({ ok: false, motif: "accord" });
    expect(vus.some((k) => k.includes(":clic:") || k.includes(":id:"))).toBe(false);
    const second = await demanderMaPage(demande() as never);
    expect(second.ok).toBe(true);
  });
  it.each([false, undefined, "on", "true", 1, null])(
    "case non cochée (%s) : rien n'est écrit",
    async (accord) => {
      const r = await demanderMaPage(demande({ accord }) as never);
      expect(r).toMatchObject({ ok: false, motif: "accord" });
      expect(m.tm.create).not.toHaveBeenCalled();
      expect(m.depot).not.toHaveBeenCalled();
    },
  );
  it("photo sans case cochée : refusée, ni fiche ni fichier", async () => {
    const r = await demanderMaPage(demande({ accord: false, photo: PHOTO }) as never);
    expect(r).toMatchObject({ ok: false, motif: "accord" });
    expect(m.traiter).not.toHaveBeenCalled();
    expect(m.depot).not.toHaveBeenCalled();
  });
  it("photo illisible : refusée avant toute écriture", async () => {
    m.traiter.mockResolvedValue({ ok: false, erreur: "Format non reconnu." });
    const r = await demanderMaPage(demande({ photo: PHOTO }) as never);
    expect(r).toMatchObject({ ok: false, motif: "photo" });
    expect(m.tm.create).not.toHaveBeenCalled();
  });
  it("photo trop lourde", async () => {
    const r = await demanderMaPage(demande({ photo: Buffer.alloc(5 * 1024 * 1024 + 1) }) as never);
    expect(r).toMatchObject({ ok: false, motif: "photo" });
  });
  it("le nom de famille ne passe pas comme prénom", async () => {
    const r = await demanderMaPage(demande({ reponse: reponse({ prenom: "Martin" }) }) as never);
    expect(r).toMatchObject({ ok: false, motif: "prenom" });
    expect(m.tm.create).not.toHaveBeenCalled();
  });
  it("LinkedIn n'est jamais accepté", async () => {
    const r = await demanderMaPage(
      demande({ reponse: reponse({ linkedin: "https://www.linkedin.com/in/julie" }) }) as never,
    );
    expect(r).toMatchObject({ ok: false, motif: "invalide" });
  });
  it("un accord LinkedIn glissé dans la réponse est ignoré (jamais cru)", async () => {
    const base = reponse();
    const r = await demanderMaPage(
      demande({
        reponse: { ...base, consentements: { publication: true, photo: true, linkedin: true } },
      }) as never,
    );
    expect(r.ok).toBe(true);
    const cree = m.tm.create.mock.calls[0]![0].data;
    expect(cree.linkedinConsentAt).toBeNull();
    expect(cree.photoConsentAt).toBeInstanceOf(Date);
  });
});

describe("création de la fiche", () => {
  it("crée UNE fiche a_valider reliée au dossier, accords horodatés et versionnés", async () => {
    const r = await demanderMaPage(demande({ photo: PHOTO }) as never);
    expect(r).toMatchObject({
      ok: true,
      photo: "deposee",
      appliquee: true,
      avertissementsPhoto: expect.any(Array),
    });
    expect(m.tm.create).toHaveBeenCalledTimes(1);
    const d = m.tm.create.mock.calls[0]![0].data;
    expect(d).toMatchObject({
      category: "apporteur",
      status: "a_valider",
      firstName: "Julie",
      apporteurReseauId: ID,
      consentSource: "espace_apporteur",
      publicationConsentVersion: "team-publication-apporteur-v1",
      pageClauseAccordVersion: CLAUSE_PAGE_EQUIPE.version,
      photoEtat: "a_valider",
      photoValideeAt: null,
      showOnMap: false,
      afficherVille: false,
      linkedinUrl: null,
      linkedinConsentAt: null,
      contactEmailHash: "h(julie@example.fr)",
    });
    expect(d.publicationConsentAt).toBeInstanceOf(Date);
    expect(d.pageClauseAccordAt).toBeInstanceOf(Date);
    expect(d.photoConsentAt).toBeInstanceOf(Date);
    expect(d.photoConsentVersion).toBeTruthy();
    expect(d.contactEmailEnc).toBe("enc(julie@example.fr)");
    // Jamais publiée seule.
    expect(d.status).not.toBe("publie");
    const preuves = m.ce.createMany.mock.calls[0]![0].data;
    expect(preuves).toHaveLength(2);
    expect(preuves[0]).toMatchObject({
      formRef: CONSENTEMENT_PAGE_EQUIPE.formRef,
      consentVersion: "team-publication-apporteur-v1",
      action: "optin",
    });
    expect(preuves.every((p: { formRef: string }) => !/linkedin/i.test(p.formRef))).toBe(true);
    expect(m.depot).toHaveBeenCalledWith(
      expect.objectContaining({ memberId: "fiche-1", acteur: "espace_apporteur" }),
    );
  });
  it("photo OBLIGATOIRE : sans photo et sans photo déjà enregistrée, rien n'est écrit", async () => {
    const r = await demanderMaPage(demande({ photo: null }) as never);
    expect(r).toMatchObject({ ok: false, motif: "photo" });
    expect(m.tm.create).not.toHaveBeenCalled();
    expect(m.sub.create).not.toHaveBeenCalled();
  });
  it("photo OBLIGATOIRE : sans nouvelle photo mais fiche qui en a déjà une, la demande passe, un seul accord tracé", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: "fiche-1",
      slug: "julie",
      status: "a_valider",
      category: "apporteur",
      erasureRequestedAt: null,
      photoStoragePath: "originaux/x",
    });
    const r = await demanderMaPage(demande({ photo: null }) as never);
    expect(r).toMatchObject({
      ok: true,
      photo: "aucune",
      appliquee: true,
      avertissementsPhoto: expect.any(Array),
    });
    expect(m.ce.createMany.mock.calls[0]![0].data).toHaveLength(1);
    expect(m.depot).not.toHaveBeenCalled();
  });
  it.each([
    ["photo refusée", { photoRefusMotif: "floue" }],
    ["fiche retirée (date)", { withdrawnAt: new Date("2026-11-01") }],
    ["fiche retirée (statut)", { status: "retire" }],
  ])("sans nouvelle photo : refusée si %s, rien n'est écrit", async (_n, over) => {
    m.tm.findUnique.mockResolvedValue({
      id: "fiche-1",
      slug: "julie",
      status: "a_valider",
      category: "apporteur",
      erasureRequestedAt: null,
      photoStoragePath: "originaux/x",
      photoRefusMotif: null,
      withdrawnAt: null,
      ...over,
    });
    const r = await demanderMaPage(demande({ photo: null }) as never);
    expect(r).toMatchObject({ ok: false, motif: "photo" });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.sub.create).not.toHaveBeenCalled();
    expect(m.depot).not.toHaveBeenCalled();
  });
  it("double clic (fenêtre anti-doublon) : la seconde demande est refusée, une seule fiche", async () => {
    m.rate
      .mockResolvedValueOnce({ allowed: true })
      .mockResolvedValueOnce({ allowed: true })
      .mockResolvedValueOnce({ allowed: true })
      .mockResolvedValue({ allowed: false });
    expect((await demanderMaPage(demande() as never)).ok).toBe(true);
    const second = await demanderMaPage(demande() as never);
    expect(second.ok).toBe(false);
    expect(m.tm.create).toHaveBeenCalledTimes(1);
  });
  it("double envoi simultané : l'unicité du lien est rattrapée, la fiche est mise à jour, jamais dupliquée", async () => {
    m.tm.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }));
    m.tm.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: "fiche-1",
      slug: "julie",
      status: "a_valider",
      category: "apporteur",
      erasureRequestedAt: null,
    });
    const r = await demanderMaPage(demande() as never);
    expect(r.ok).toBe(true);
    expect(m.tm.create).toHaveBeenCalledTimes(1);
    expect(m.tm.updateMany).toHaveBeenCalledTimes(1);
  });
  it("redemande : la fiche existante (par lien) est mise à jour, pas recréée", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: "fiche-1",
      slug: "julie",
      status: "a_valider",
      category: "apporteur",
      erasureRequestedAt: null,
    });
    await demanderMaPage(demande() as never);
    expect(m.tm.create).not.toHaveBeenCalled();
    expect(m.tm.updateMany).toHaveBeenCalledTimes(1);
  });
  it("fiche née de l'ancien lien e-mail : retrouvée par l'empreinte de l'adresse et reliée", async () => {
    m.tm.findFirst.mockResolvedValueOnce({
      id: "ancienne",
      slug: "julie",
      status: "a_valider",
      category: "apporteur",
      erasureRequestedAt: null,
    });
    await demanderMaPage(demande() as never);
    expect(m.tm.findFirst.mock.calls[0]![0].where).toMatchObject({
      contactEmailHash: "h(julie@example.fr)",
      apporteurReseauId: null,
    });
    expect(m.tm.create).not.toHaveBeenCalled();
    expect(m.tm.updateMany.mock.calls[0]![0].data.apporteurReseauId).toBe(ID);
  });
  const publiee = (over: Record<string, unknown> = {}) => ({
    id: "fiche-1",
    slug: "julie",
    status: "publie",
    category: "apporteur",
    erasureRequestedAt: null,
    apporteurReseauId: ID,
    ...over,
  });
  it("fiche déjà publiée : rien n'est écrasé, la photo n'est pas appliquée, aucun accord photo tracé", async () => {
    m.tm.findUnique.mockResolvedValue(publiee());
    const r = await demanderMaPage(demande({ photo: PHOTO }) as never);
    expect(r).toMatchObject({
      ok: true,
      photo: "non-appliquee",
      appliquee: false,
      avertissementsPhoto: expect.any(Array),
    });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.depot).not.toHaveBeenCalled();
    const accords = m.ce.createMany.mock.calls[0]![0].data as { formRef: string }[];
    expect(accords).toHaveLength(1);
    expect(accords[0]!.formRef).toBe(CONSENTEMENT_PAGE_EQUIPE.formRef);
  });
  it("fiche publiée retrouvée par empreinte -> reliée, contenu inchangé", async () => {
    m.tm.findUnique.mockResolvedValue(null);
    m.tm.findFirst.mockResolvedValueOnce(publiee({ apporteurReseauId: null }));
    const r = await demanderMaPage(demande() as never);
    expect(r.ok).toBe(true);
    expect(m.tm.create).not.toHaveBeenCalled();
    expect(m.tm.updateMany).toHaveBeenCalledTimes(1);
    expect(m.tm.updateMany).toHaveBeenCalledWith({
      where: { id: "fiche-1", apporteurReseauId: null },
      data: { apporteurReseauId: ID },
    });
  });
  it("fiche publiée : si le rattachement ne touche aucune ligne, la demande est refusée (lien pris entre-temps)", async () => {
    m.tm.findFirst.mockResolvedValueOnce(publiee({ apporteurReseauId: null }));
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    const r = await demanderMaPage(demande() as never);
    expect(r).toEqual({ ok: false, motif: "indisponible", message: MESSAGE_PAGE_INDISPONIBLE });
    expect(m.sub.create).not.toHaveBeenCalled();
  });
  it("fiche non publiée retrouvée par l'empreinte : la mise à jour ne prend jamais le lien d'un autre dossier", async () => {
    m.tm.findFirst.mockResolvedValueOnce({
      id: "ancienne",
      slug: "julie",
      status: "a_valider",
      category: "apporteur",
      erasureRequestedAt: null,
      apporteurReseauId: null,
    });
    await demanderMaPage(demande() as never);
    expect(m.tm.updateMany.mock.calls[0]![0].where).toMatchObject({
      id: "ancienne",
      OR: [{ apporteurReseauId: null }, { apporteurReseauId: ID }],
    });
  });
  it("photo : si le dépôt échoue, l'état et la date d'accord photo reviennent à l'état d'avant", async () => {
    m.depot.mockResolvedValue({ ok: false, erreur: "x" });
    m.ev.create.mockResolvedValue({});
    const r = await demanderMaPage(demande({ photo: PHOTO }) as never);
    expect(r).toMatchObject({
      ok: true,
      photo: "echec",
      appliquee: true,
      avertissementsPhoto: expect.any(Array),
    });
    expect(m.tm.updateMany).toHaveBeenLastCalledWith({
      where: { id: "fiche-1", status: { not: "publie" } },
      data: {
        photoEtat: "aucune",
        photoConsentAt: null,
        photoValideeAt: null,
        photoValideeParAdminId: null,
        photoRefusMotif: null,
        photoConsentVersion: null,
      },
    });
    // L'accord photo devenu sans objet est tracé comme retiré.
    expect(m.ce.create.mock.calls[0]![0].data).toMatchObject({ action: "optout" });
  });
  it("photo : le retour arrière rend aussi la validation et le motif d'avant", async () => {
    const validee = new Date("2026-11-01T10:00:00Z");
    m.tm.findUnique.mockResolvedValue({
      id: "fiche-1",
      slug: "julie",
      status: "a_valider",
      category: "apporteur",
      erasureRequestedAt: null,
      photoEtat: "validee",
      photoValideeAt: validee,
      photoValideeParAdminId: "admin-1",
      photoRefusMotif: "floue",
      photoConsentVersion: "team-photo-v1",
      photoStoragePath: "originaux/x",
    });
    m.depot.mockResolvedValue({ ok: false, erreur: "x" });
    await demanderMaPage(demande() as never);
    expect(m.tm.updateMany.mock.calls.at(-1)![0].data).toMatchObject({
      photoEtat: "validee",
      photoValideeAt: validee,
      photoValideeParAdminId: "admin-1",
      photoRefusMotif: "floue",
      photoConsentVersion: "team-photo-v1",
    });
  });
  it("fiche en cours d'effacement : refus neutre", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: "f",
      slug: "julie",
      status: "retire",
      category: "apporteur",
      erasureRequestedAt: new Date(),
    });
    const r = await demanderMaPage(demande() as never);
    expect(r).toEqual({ ok: false, motif: "indisponible", message: MESSAGE_PAGE_INDISPONIBLE });
  });
  it("l'invitation e-mail encore active est révoquée ; une trace « utilisée » porte la réponse", async () => {
    await demanderMaPage(demande() as never);
    expect(m.inv.updateMany.mock.calls[0]![0]).toMatchObject({
      where: {
        emailHash: "h(julie@example.fr)",
        category: "apporteur",
        usedAt: null,
        revokedAt: null,
      },
    });
    expect(m.inv.create.mock.calls[0]![0].data).toMatchObject({
      source: "espace_apporteur",
      category: "apporteur",
    });
    expect(m.sub.create.mock.calls[0]![0].data.inviteId).toBe("trace-1");
  });
  it("la ville n'est affichée que si l'apporteur le choisit", async () => {
    await demanderMaPage(demande({ afficherVille: true }) as never);
    expect(m.tm.create.mock.calls[0]![0].data.afficherVille).toBe(true);
  });
});

describe("limites et alerte", () => {
  it("adresse illisible : pas de clé IP commune « inconnue », seule la limite par apporteur s'applique", async () => {
    await demanderMaPage(demande({ ip: "" }) as never);
    const cles = m.rate.mock.calls.map((c) => c[0] as string);
    expect(cles.some((k) => k.includes(":ip:"))).toBe(false);
    expect(cles.some((k) => k.includes("inconnue"))).toBe(false);
    expect(cles.some((k) => k.includes(`:id:${ID}`))).toBe(true);
  });
  it("alerte envoyée quand la demande est appliquée", async () => {
    await demanderMaPage(demande() as never);
    expect(m.telegram).toHaveBeenCalledTimes(1);
  });
  it("pas d'alerte « relecture » quand le dépôt de la photo échoue", async () => {
    m.depot.mockResolvedValue({ ok: false, erreur: "x" });
    m.ev.create.mockResolvedValue({});
    const r = await demanderMaPage(demande({ photo: PHOTO }) as never);
    expect(r).toMatchObject({ ok: true, photo: "echec" });
    expect(m.telegram).not.toHaveBeenCalled();
  });
  it("pas d'alerte « relecture » quand la fiche est déjà publiée (rien n'est appliqué)", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: "fiche-1",
      slug: "julie",
      status: "publie",
      category: "apporteur",
      erasureRequestedAt: null,
      apporteurReseauId: ID,
    });
    await demanderMaPage(demande() as never);
    expect(m.telegram).not.toHaveBeenCalled();
  });
});

describe("journaux et alertes : aucun lien d'espace, jeton ni e-mail", () => {
  it("rien de secret dans les journaux ni dans le journal de fiche", async () => {
    const logs = [vi.spyOn(console, "log"), vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
    await demanderMaPage(demande({ photo: PHOTO }) as never);
    const vu = JSON.stringify([
      logs.map((l) => l.mock.calls),
      m.ev.create.mock.calls,
      m.sub.create.mock.calls.map((c) => ({ ...c[0].data, answers: undefined })),
    ]);
    expect(vu).not.toContain(JETON);
    expect(vu).not.toContain("julie@example.fr");
    expect(vu).not.toContain("203.0.113.9");
    expect(vu).not.toContain("Martin");
    expect(vu).not.toContain(ID);
  });
});
