/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  revalidatePath: vi.fn(),
  tm: { findUnique: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
  ev: { create: vi.fn() },
  sub: { updateMany: vi.fn() },
  city: { findUnique: vi.fn(), findMany: vi.fn() },
  ap: { findUnique: vi.fn() },
  apporteur: { findUnique: vi.fn() },
  remettreLien: vi.fn(),
  envoyerRefus: vi.fn(),
  decrypt: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({
  envoyerEmailPageRefusee: m.envoyerRefus,
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: m.decrypt }));

vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/server/equipe/retrait/retrait", () => ({
  remettreLienRetrait: m.remettreLien,
  effacerDefinitivement: vi.fn(),
  retirerUnConsentement: vi.fn(),
}));
vi.mock("@/server/equipe/examen/dossier", () => ({
  construireDossierPage: async () => ({
    empreinte: "A",
    etatGardes: { textesPersonne: [], textesPage: [], villePropre: null },
  }),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMember: m.tm,
    teamMemberEvent: m.ev,
    teamQuestionnaireSubmission: m.sub,
    city: m.city,
    authorProfile: m.ap,
    apporteurReseau: m.apporteur,
    teamPageRefus: { findUnique: async () => null },
    teamMemberRedirection: { findUnique: async () => null },
    teamMemberType: { findFirst: async () => null },
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});

import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { enregistrerEnBrouillon, refuserFiche, validerEtPublier } from "../a-valider";

const ID = "11111111-1111-4111-8111-111111111111";
const VERSION = "2026-11-01T00:00:00.000Z";
const CONSENT = new Date("2026-11-20T10:00:00.000Z");
const V2 = TEAM_CONSENT_VERSIONS.publication.apporteurV2.version;

const membre = (over: Record<string, unknown> = {}) => ({
  id: ID,
  slug: "julie",
  status: "a_valider",
  category: "developpeur",
  firstName: "Julie",
  organizationName: null,
  jobTitle: "Développeuse",
  headline: null,
  bioMd: null,
  skills: [],
  languages: [],
  websiteUrl: null,
  linkedinUrl: null,
  citySlug: null,
  departmentCode: null,
  showOnMap: false,
  sortOrder: 100,
  publishedAt: null,
  withdrawnAt: null,
  publicationConsentAt: CONSENT,
  linkedinConsentAt: null,
  photoConsentAt: CONSENT,
  photoKind: "reelle",
  photoUrl256: "https://x/256.avif",
  photoValideeAt: CONSENT,
  apporteurReseauId: null,
  consentSource: "questionnaire",
  consentNote: null,
  erasureRequestedAt: null,
  updatedAt: new Date(VERSION),
  ...over,
});

const fiche = (over: Record<string, unknown> = {}) => ({
  category: "developpeur",
  firstName: "Julie",
  jobTitle: "Développeuse",
  skills: ["TypeScript"],
  languages: ["français"],
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
  m.tm.findUnique.mockResolvedValue(membre());
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.ev.create.mockResolvedValue({});
  m.sub.updateMany.mockResolvedValue({ count: 1 });
  m.remettreLien.mockResolvedValue({ ok: true });
  m.envoyerRefus.mockResolvedValue("enfile");
  m.apporteur.findUnique.mockResolvedValue({ email: "chiffre" });
  m.ap.findUnique.mockResolvedValue(null);
  m.decrypt.mockReturnValue("marie@exemple.fr");
});

describe("rôle revérifié dans chaque action, avant toute lecture", () => {
  for (const [nom, appel] of [
    ["brouillon", () => enregistrerEnBrouillon(ID, fiche(), VERSION)],
    ["publication", () => validerEtPublier(ID, fiche(), VERSION)],
    ["refus", () => refuserFiche(ID, "Photo inadaptée, à refaire", VERSION)],
  ] as const) {
    it(`${nom} : refusé sans session, pour un éditeur et pour un secrétaire`, async () => {
      for (const session of [
        null,
        { user: { id: "u", role: "editor" } },
        { user: { id: "u", role: "secretaire" } },
      ]) {
        m.auth.mockResolvedValue(session);
        const r = await appel();
        expect(r.ok).toBe(false);
      }
      expect(m.tm.findUnique).not.toHaveBeenCalled();
      expect(m.tm.updateMany).not.toHaveBeenCalled();
    });
  }
});

describe("seules les fiches « à valider » passent par cet écran", () => {
  it.each(["publie", "brouillon", "retire"])("refuse une fiche au statut %s", async (statut) => {
    m.tm.findUnique.mockResolvedValue(membre({ status: statut }));
    expect((await enregistrerEnBrouillon(ID, fiche(), VERSION)).ok).toBe(false);
    expect((await validerEtPublier(ID, fiche(), VERSION)).ok).toBe(false);
    expect((await refuserFiche(ID, "Note de refus claire", VERSION)).ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("refuse un identifiant qui n'est pas un UUID", async () => {
    const r = await refuserFiche("../../etc", "Note de refus claire", VERSION);
    expect(r.ok).toBe(false);
    expect(m.tm.findUnique).not.toHaveBeenCalled();
  });
});

describe("mise en ligne : refus avant toute écriture (PUB-1a)", () => {
  beforeEach(() => m.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } }));

  it("fiche d'apporteur sans l'accord v2 : refus avec le message de la source unique, rien écrit", async () => {
    m.tm.findUnique.mockResolvedValue(
      membre({
        apporteurReseauId: "dossier-1",
        publicationConsentVersion: "team-publication-apporteur-v1",
        photoKind: "reelle",
        photoConsentAt: CONSENT,
        photoEtat: "validee",
        photoValideeAt: CONSENT,
      }),
    );
    const r = await validerEtPublier(ID, fiche(), VERSION);
    expect(r).toEqual({
      ok: false,
      erreur:
        "Mise en ligne impossible : l'accord de publication v2 de la personne n'est pas enregistré.",
    });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.ev.create).not.toHaveBeenCalled();
  });

  it("ville non consentie dans l'adresse : publiée sous une adresse sans ville", async () => {
    m.tm.findUnique.mockResolvedValue(
      membre({
        category: "apporteur",
        firstName: "Marie",
        slug: "marie-grenoble",
        afficherVille: false,
        citySlug: null,
        departmentCode: "38",
      }),
    );
    const r = await validerEtPublier(ID, fiche(), VERSION);
    expect(r).toMatchObject({ ok: true, slug: "marie-isere", adresseCorrigee: true });
  });

  it("fiche en_apercu : rien n'est écrit", async () => {
    m.tm.findUnique.mockResolvedValue(membre({ status: "en_apercu" }));
    expect((await validerEtPublier(ID, fiche(), VERSION)).ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
});

describe("publication", () => {
  it("refuse sans consentement de publication, sans rien écrire", async () => {
    m.tm.findUnique.mockResolvedValue(membre({ publicationConsentAt: null }));
    const r = await validerEtPublier(ID, fiche(), VERSION);
    expect(r.ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it("refuse une photo réelle sans consentement photo", async () => {
    m.tm.findUnique.mockResolvedValue(membre({ photoKind: "reelle", photoConsentAt: null }));
    const r = await validerEtPublier(ID, fiche(), VERSION);
    expect(r.ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("lien LinkedIn sans consentement LinkedIn : publiée, avec un avis", async () => {
    const r = await validerEtPublier(
      ID,
      fiche({ linkedinUrl: "https://www.linkedin.com/in/julie-d" }),
      VERSION,
    );
    expect(r.ok).toBe(true);
    expect(r.ok && r.avis).toContain("Lien LinkedIn sans accord LinkedIn : il n'est pas affiché.");
  });

  it("point de carte sans lieu : retiré, la fiche est publiée", async () => {
    const r = await validerEtPublier(ID, fiche({ showOnMap: true }), VERSION);
    expect(r.ok).toBe(true);
    expect(m.tm.updateMany.mock.calls[0]![0].data.showOnMap).toBe(false);
  });

  it("ne laisse pas le formulaire accorder un consentement", async () => {
    m.tm.findUnique.mockResolvedValue(membre({ publicationConsentAt: null }));
    const r = await validerEtPublier(
      ID,
      fiche({ consentPublication: true, consentNote: "Accord reçu de vive voix" }),
      VERSION,
    );
    expect(r.ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("l'enregistrement change la version, la mise en ligne ne se refuse pas toute seule", async () => {
    const ecrite = new Date("2026-11-30T08:00:00.000Z");
    let enregistree = false;
    m.tm.findUnique.mockImplementation(async () =>
      membre(enregistree ? { updatedAt: ecrite } : {}),
    );
    m.tm.updateMany.mockImplementation(async () => {
      enregistree = true;
      return { count: 1 };
    });
    expect(await validerEtPublier(ID, fiche(), VERSION)).toMatchObject({ ok: true });
  });

  it("publie, journalise, revalide la fiche, le hub et le plan du site", async () => {
    const r = await validerEtPublier(ID, fiche(), VERSION);
    expect(r).toEqual({
      ok: true,
      slug: "julie",
      lienRetrait: "ok",
      moteurs: { indexnow: "non_tente", bing: "non_tente" },
      annonceEteinte: true,
      avis: [],
      adresseCorrigee: false,
      planDuSite: expect.any(Boolean),
    });
    const actions = m.ev.create.mock.calls.map((c) => c[0].data.action);
    expect(actions).toContain("publication");
    const statuts = m.tm.updateMany.mock.calls.map((c) => c[0].data.status).filter(Boolean);
    expect(statuts).toContain("publie");
    const chemins = m.revalidatePath.mock.calls.map((c) => c[0]);
    expect(chemins).toEqual(
      expect.arrayContaining(["/fr/equipe/julie", "/fr/equipe", "/sitemap/pages.xml"]),
    );
    expect(chemins).not.toContain("/sitemap.xml");
    // `clore` n'écrit jamais « validee »
    const ecrits = m.sub.updateMany.mock.calls.map((c) => c[0].data.status);
    expect(ecrits).not.toContain("validee");
    expect(m.sub.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "appliquee" }) }),
    );
  });

  it("lien de retrait en échec d'envoi : rapporté sans défaire la publication", async () => {
    m.remettreLien.mockResolvedValue({ ok: false, raison: "envoi" });
    const r = await validerEtPublier(ID, fiche(), VERSION);
    expect(r).toEqual({
      ok: true,
      slug: "julie",
      lienRetrait: "echec_envoi",
      moteurs: { indexnow: "non_tente", bing: "non_tente" },
      annonceEteinte: true,
      avis: [],
      adresseCorrigee: false,
      planDuSite: expect.any(Boolean),
    });
    expect(m.sub.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "appliquee" }) }),
    );
  });
});

describe("brouillon", () => {
  it("passe la fiche en brouillon et journalise", async () => {
    const r = await enregistrerEnBrouillon(ID, fiche(), VERSION);
    expect(r.ok).toBe(true);
    const ecritures = m.tm.updateMany.mock.calls.map((c) => c[0]);
    expect(
      ecritures.some((e) => e.data.status === "brouillon" && e.where.status === "a_valider"),
    ).toBe(true);
    expect(m.ev.create.mock.calls.map((c) => c[0].data.action)).toContain("mise_en_brouillon");
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("refus", () => {
  it("exige une note", async () => {
    for (const note of ["", "   ", "court", 12, null]) {
      expect((await refuserFiche(ID, note, VERSION)).ok).toBe(false);
    }
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("renvoie la fiche en brouillon, garde la note et journalise, sans publier", async () => {
    const r = await refuserFiche(ID, "Photo floue, merci de la refaire", VERSION);
    expect(r.ok).toBe(true);
    const e = m.tm.updateMany.mock.calls[0]![0];
    expect(e.where).toMatchObject({ id: ID, status: "a_valider" });
    expect(e.data.status).toBe("brouillon");
    expect(m.ev.create.mock.calls[0]![0].data.action).toBe("refus");
    expect(m.sub.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "refusee",
          reviewNote: "Photo floue, merci de la refaire",
        }),
      }),
    );
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it("fiche d'apporteur : UN e-mail à l'apporteur, avec la note, adresse déchiffrée", async () => {
    m.tm.findUnique.mockResolvedValue(membre({ apporteurReseauId: "app-1" }));
    const r = await refuserFiche(ID, "Photo floue, merci de la refaire", VERSION);
    expect(r.ok).toBe(true);
    expect(m.envoyerRefus).toHaveBeenCalledTimes(1);
    expect(m.envoyerRefus).toHaveBeenCalledWith({
      apporteurId: "app-1",
      memberId: ID,
      destinataire: "marie@exemple.fr",
      prenom: "Julie",
      note: "Photo floue, merci de la refaire",
      refuseLe: new Date(VERSION),
    });
  });

  it("fiche sans apporteur : aucun e-mail", async () => {
    const r = await refuserFiche(ID, "Photo floue, merci de la refaire", VERSION);
    expect(r.ok).toBe(true);
    expect(m.envoyerRefus).not.toHaveBeenCalled();
  });

  it("refus déjà pris (fiche plus « à valider ») : aucun second e-mail", async () => {
    m.tm.findUnique.mockResolvedValue(membre({ apporteurReseauId: "app-1", status: "brouillon" }));
    const r = await refuserFiche(ID, "Photo floue, merci de la refaire", VERSION);
    expect(r.ok).toBe(false);
    expect(m.envoyerRefus).not.toHaveBeenCalled();
  });

  it("le journal du refus porte le marqueur envoyeALaPersonne", async () => {
    await refuserFiche(ID, "Photo floue, merci de la refaire", VERSION);
    expect(m.ev.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "refus",
        details: { note: "Photo floue, merci de la refaire", envoyeALaPersonne: true },
      }),
    });
  });

  it("course perdue (updateMany → count 0) : aucun e-mail", async () => {
    m.tm.findUnique.mockResolvedValue(membre({ apporteurReseauId: "app-1" }));
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    const r = await refuserFiche(ID, "Photo floue, merci de la refaire", VERSION);
    expect(r.ok).toBe(false);
    expect(m.envoyerRefus).not.toHaveBeenCalled();
  });

  it("échec d'envoi : le refus reste acquis", async () => {
    m.tm.findUnique.mockResolvedValue(membre({ apporteurReseauId: "app-1" }));
    m.envoyerRefus.mockRejectedValue(new Error("file indisponible"));
    expect((await refuserFiche(ID, "Photo floue, merci de la refaire", VERSION)).ok).toBe(true);
  });

  it("refuse si la fiche a changé depuis l'affichage", async () => {
    const r = await refuserFiche(
      ID,
      "Photo floue, merci de la refaire",
      "2026-10-01T00:00:00.000Z",
    );
    expect(r.ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
});

describe("note de preuve d'un accord saisi en console", () => {
  it("publication refusée AVANT toute écriture si la note est trop courte", async () => {
    m.tm.findUnique.mockResolvedValue(membre({ consentSource: "console", consentNote: "ok" }));
    const r = await validerEtPublier(ID, fiche(), VERSION);
    expect(r.ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
});

describe("fiche liée à un apporteur : photo validée exigée (lot 39, PR 6)", () => {
  const liee = (over: Record<string, unknown> = {}) =>
    membre({
      category: "apporteur",
      apporteurReseauId: "22222222-2222-4222-8222-222222222222",
      photoKind: "reelle",
      photoConsentAt: CONSENT,
      photoValideeAt: null,
      ...over,
    });

  it("« Valider » valide aussi la photo affichée", async () => {
    m.tm.findUnique.mockResolvedValue(liee({ publicationConsentVersion: V2 }));
    const r = await validerEtPublier(ID, fiche({ category: "apporteur" }), VERSION);
    expect(r.ok).toBe(true);
    expect(m.ev.create.mock.calls.map((c) => c[0].data.action)).toContain("photo_validee");
  });

  it("photo à refaire : refusée, sans rien écrire", async () => {
    m.tm.findUnique.mockResolvedValue(liee({ photoEtat: "a_refaire" }));
    const r = await validerEtPublier(ID, fiche({ category: "apporteur" }), VERSION);
    expect(!r.ok && r.erreur).toContain("Vous avez demandé une autre photo");
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("publication directe (publierCollaborateur) refusée de la même façon", async () => {
    m.tm.findUnique.mockResolvedValue(liee({ status: "brouillon" }));
    const { publierCollaborateur } = await import("../collaborateurs");
    const r = await publierCollaborateur(ID);
    expect(r.ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("une fiche ordinaire n'est pas concernée", async () => {
    m.tm.findUnique.mockResolvedValue(membre());
    const r = await validerEtPublier(ID, fiche(), VERSION);
    expect(r.ok).toBe(true);
  });
});
