/**
 * @vitest-environment node
 *
 * Mise en ligne d'une fiche (PUB-1a) : la transaction n'existe qu'ici ; accord v2 exigé d'une fiche d'apporteur ;
 * jamais d'aperçu publié ; point de carte dès que le département est connu ; invalidation attendue AVANT le
 * signalement aux moteurs ; IndexNow seulement si l'interrupteur est allumé.
 */
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tm: { findUnique: vi.fn(), updateMany: vi.fn() },
  ev: { create: vi.fn() },
  revalider: vi.fn(),
  actif: vi.fn(),
  ping: vi.fn(),
  signaler: vi.fn(),
  ordre: [] as string[],
  examenAllume: false,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMember: m.tm,
    teamMemberEvent: m.ev,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/lib/equipe/revalider", () => ({ revaliderFicheEquipe: m.revalider }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    signalementMoteurs: "equipe.signalement_moteurs",
    examenPages: "equipe.examen_pages",
  },
  // L'examen (RED-4i) est éteint ici, sauf demande contraire du test : seul « moteurs » suit `m.actif`.
  interrupteurEquipeActif: (cle: string) =>
    cle === "equipe.examen_pages" ? Promise.resolve(m.examenAllume) : m.actif(cle),
  lireAutorisesForcage: async () => [],
}));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: m.ping, signalerAuxMoteurs: m.signaler }));
vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://axion-ia.com" }));

import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { publierFicheEquipe, refusMiseEnLigne, signalerFicheAuxMoteurs } from "../publier";

const V2 = TEAM_CONSENT_VERSIONS.publication.apporteurV2.version;
const V1 = TEAM_CONSENT_VERSIONS.publication.apporteurV1.version;
const ID = "11111111-1111-4111-8111-111111111111";
const ACTEUR = { type: "admin", userId: "admin-1" } as const;
const MAINTENANT = new Date("2026-12-06T10:00:00Z");

const fiche = (over: Record<string, unknown> = {}) => ({
  id: ID,
  slug: "camille-lyon",
  firstName: "Camille",
  status: "a_valider",
  apporteurReseauId: "dossier-1",
  departmentCode: "69",
  citySlug: "lyon",
  afficherVille: true,
  showOnMap: false,
  publicationConsentAt: new Date("2026-12-01T10:00:00Z"),
  publicationConsentVersion: V2,
  consentSource: "questionnaire",
  consentNote: null,
  erasureRequestedAt: null,
  withdrawnAt: null,
  publishedAt: null,
  updatedAt: new Date("2026-12-05T10:00:00Z"),
  photoKind: "reelle",
  photoUrl256: "https://x/256.avif",
  photoEtat: "validee",
  photoConsentAt: new Date("2026-12-01T10:00:00Z"),
  photoValideeAt: new Date("2026-12-02T10:00:00Z"),
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.ordre.length = 0;
  m.examenAllume = false;
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.ev.create.mockResolvedValue({});
  m.actif.mockResolvedValue(false);
  m.revalider.mockImplementation(async () => {
    m.ordre.push("revalider");
    return {
      cheminsRevalides: ["/a"],
      urlsPurgees: ["u1", "u2"],
      edgeConfigure: true,
      urlsEcartees: 0,
    };
  });
  m.ping.mockImplementation(() => {
    m.ordre.push("ping");
  });
  m.signaler.mockImplementation(async () => {
    m.ordre.push("ping");
    return {
      indexnow: { accepted: "https://api.indexnow.org", attempts: [], echecs: [] },
      bing: null,
    };
  });
});

describe("publierFicheEquipe", () => {
  it("sans accord v2 (fiche d'apporteur) : refus, aucune écriture", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ publicationConsentVersion: V1 }));
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(r).toEqual({
      ok: false,
      erreur:
        "Mise en ligne impossible : l'accord de publication v2 de la personne n'est pas enregistré.",
    });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.revalider).not.toHaveBeenCalled();
  });

  describe("photo obligatoire (13/12/2026)", () => {
    const MSG =
      "La photo est obligatoire : ajoutez ou validez une vraie photo avant la mise en ligne.";
    it.each([
      ["avatar", { photoKind: "avatar" }],
      ["aucune variante publique", { photoUrl256: null }],
      ["accord photo manquant", { photoConsentAt: null }],
    ])("fiche manuelle, %s : refus clair, aucune écriture", async (_nom, surcharge) => {
      m.tm.findUnique.mockResolvedValue(fiche({ apporteurReseauId: null, ...surcharge }));
      const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
      expect(!r.ok && r.erreur).toBe(MSG);
      expect(m.tm.updateMany).not.toHaveBeenCalled();
    });

    it("fiche manuelle (hors apporteur), vraie photo et accord : publiée sans photoValideeAt", async () => {
      m.tm.findUnique.mockResolvedValue(fiche({ apporteurReseauId: null, photoValideeAt: null }));
      const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
      expect(r.ok).toBe(true);
      expect(m.tm.updateMany).toHaveBeenCalled();
    });

    it("fiche d'apporteur, accord photo manquant : refus", async () => {
      m.tm.findUnique.mockResolvedValue(fiche({ photoConsentAt: null }));
      const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
      expect(!r.ok && r.erreur).toBe(MSG);
    });

    it("fiche d'apporteur, photo non validée : refus (validation exigée)", async () => {
      m.tm.findUnique.mockResolvedValue(fiche({ photoValideeAt: null }));
      const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
      expect(r.ok).toBe(false);
      expect(m.tm.updateMany).not.toHaveBeenCalled();
    });

    it("fiche d'apporteur validée, vraie photo et accord : publiée", async () => {
      m.tm.findUnique.mockResolvedValue(fiche());
      const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
      expect(r.ok).toBe(true);
    });
  });

  describe("B1 : garde slug_ville_non_consentie", () => {
    it("apporteur, ville masquée, ville dans l'adresse : refus, aucune écriture", async () => {
      m.tm.findUnique.mockResolvedValue(
        fiche({ category: "apporteur", afficherVille: false, slug: "camille-lyon" }),
      );
      const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
      expect(r.ok).toBe(false);
      expect(!r.ok && r.erreur).toContain("slug_ville_non_consentie");
      expect(m.tm.updateMany).not.toHaveBeenCalled();
      expect(m.revalider).not.toHaveBeenCalled();
    });

    it("ville composée (saint-etienne) dans l'adresse : refus aussi", async () => {
      m.tm.findUnique.mockResolvedValue(
        fiche({
          category: "apporteur",
          afficherVille: false,
          citySlug: "saint-etienne",
          slug: "camille-saint-etienne-2",
        }),
      );
      const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
      expect(!r.ok && r.erreur).toContain("slug_ville_non_consentie");
    });

    it("ville supprimée (citySlug nul), slug figé avec l'ancienne ville : refus", async () => {
      m.tm.findUnique.mockResolvedValue(
        fiche({
          category: "apporteur",
          afficherVille: false,
          citySlug: null,
          firstName: "Marie",
          departmentCode: "38",
          slug: "marie-grenoble",
        }),
      );
      const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
      expect(!r.ok && r.erreur).toContain("slug_ville_non_consentie");
      expect(m.tm.updateMany).not.toHaveBeenCalled();
    });

    it("prénom égal au nom de la ville (nancy à Nancy) : adresse par département acceptée", async () => {
      m.tm.findUnique.mockResolvedValue(
        fiche({
          category: "apporteur",
          afficherVille: false,
          citySlug: "nancy",
          firstName: "Nancy",
          departmentCode: "54",
          slug: "nancy-meurthe-et-moselle",
        }),
      );
      expect((await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).ok).toBe(true);
    });

    it("suffixe d'unicité accepté, autre suffixe refusé", async () => {
      const base = { category: "apporteur", afficherVille: false, citySlug: "lyon" };
      m.tm.findUnique.mockResolvedValue(fiche({ ...base, slug: "camille-rhone-2" }));
      expect((await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).ok).toBe(true);
      m.tm.findUnique.mockResolvedValue(fiche({ ...base, slug: "camille-rhone-lyon" }));
      expect((await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).ok).toBe(false);
    });

    it("ville masquée et adresse par département : publication normale", async () => {
      m.tm.findUnique.mockResolvedValue(
        fiche({ category: "apporteur", afficherVille: false, slug: "camille-rhone" }),
      );
      expect((await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).ok).toBe(true);
    });

    it("ville affichée avec son consentement : publication normale", async () => {
      m.tm.findUnique.mockResolvedValue(fiche({ category: "apporteur", afficherVille: true }));
      expect((await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).ok).toBe(true);
    });

    it("hors catégorie apporteur : la garde ne s'applique pas", async () => {
      m.tm.findUnique.mockResolvedValue(
        fiche({
          category: "developpeur",
          apporteurReseauId: null,
          afficherVille: false,
          slug: "julie-lyon",
        }),
      );
      expect((await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).ok).toBe(true);
    });
  });

  it("fiche en_apercu : refus, aucune écriture", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ status: "en_apercu" }));
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(r).toEqual({
      ok: false,
      erreur: "Mise en ligne impossible : la personne relit encore l'aperçu de sa page.",
    });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("fiche en_preparation (agents au travail) : refus, aucune écriture", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ status: "en_preparation" }));
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(r).toEqual({
      ok: false,
      erreur: "Les agents préparent encore cette page : attendez qu'elle soit à valider.",
    });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("avec accord v2 : status publie, showOnMap vrai, événement sans donnée personnelle", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(r).toMatchObject({
      ok: true,
      memberId: ID,
      slug: "camille-lyon",
      apporteurReseauId: "dossier-1",
      validatedAt: MAINTENANT,
      urlsPurgees: 2,
      moteursPrevenus: false,
    });
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      status: "publie",
      showOnMap: true,
      validatedAt: MAINTENANT,
      validatedByAdminId: "admin-1",
    });
    const publication = m.ev.create.mock.calls.find((c) => c[0].data.action === "publication")!;
    expect(publication[0].data.details).toEqual({ depuis: "a_valider", acteur: "admin" });
  });

  it("bascule d'une page provisoire : mêmes fiche et adresse, mise en ligne provisoire éteinte, premier signalement", async () => {
    m.tm.findUnique.mockResolvedValue(
      fiche({ provisoireEnLigneAt: new Date("2026-12-01T10:00:00Z") }),
    );
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(r).toMatchObject({ ok: true, slug: "camille-lyon" });
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      status: "publie",
      provisoireEnLigneAt: null,
      publishedAt: MAINTENANT,
    });
    // L'adresse est celle de la page provisoire : jamais réécrite à la publication.
    expect(data).not.toHaveProperty("slug");
  });

  it("département connu, coordonnées nulles : showOnMap vrai ; département nul : faux", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ latitude: null, longitude: null }));
    await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(m.tm.updateMany.mock.calls[0]![0].data.showOnMap).toBe(true);
    m.tm.findUnique.mockResolvedValue(fiche({ departmentCode: null, showOnMap: true }));
    await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(m.tm.updateMany.mock.calls[1]![0].data.showOnMap).toBe(false);
  });

  it("republication d'une fiche déjà publiée une fois : showOnMap inchangé (retrait par Will respecté)", async () => {
    m.tm.findUnique.mockResolvedValue(
      fiche({ publishedAt: new Date("2026-11-01T10:00:00Z"), showOnMap: false }),
    );
    await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(m.tm.updateMany.mock.calls[0]![0].data.showOnMap).toBe(false);
  });

  it("département vide ou d'espaces : pas de point", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ departmentCode: "  " }));
    await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(m.tm.updateMany.mock.calls[0]![0].data.showOnMap).toBe(false);
  });

  it("fiche hors apporteur : showOnMap inchangé, accord v1 accepté", async () => {
    m.tm.findUnique.mockResolvedValue(
      fiche({ apporteurReseauId: null, publicationConsentVersion: V1, showOnMap: true }),
    );
    expect((await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).ok).toBe(true);
    expect(m.tm.updateMany.mock.calls[0]![0].data.showOnMap).toBe(true);
    m.tm.findUnique.mockResolvedValue(
      fiche({ apporteurReseauId: null, publicationConsentVersion: V1, showOnMap: false }),
    );
    await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(m.tm.updateMany.mock.calls[1]![0].data.showOnMap).toBe(false);
  });

  it("demande d'effacement : refus ; déjà publiée : refus ; fiche absente : refus", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ erasureRequestedAt: new Date() }));
    expect((await publierFicheEquipe(ID, ACTEUR)).ok).toBe(false);
    m.tm.findUnique.mockResolvedValue(fiche({ status: "publie" }));
    expect((await publierFicheEquipe(ID, ACTEUR)).ok).toBe(false);
    m.tm.findUnique.mockResolvedValue(null);
    expect((await publierFicheEquipe(ID, ACTEUR)).ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("la fiche a changé entre-temps : refus, aucune invalidation", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    const r = await publierFicheEquipe(ID, ACTEUR);
    expect(r.ok).toBe(false);
    expect(m.revalider).not.toHaveBeenCalled();
  });

  it("examen allumé et aucun examen « prêt » (RED-4i) : refus avant toute écriture", async () => {
    m.examenAllume = true;
    m.tm.findUnique.mockResolvedValue(fiche());
    const r = await publierFicheEquipe(ID, ACTEUR);
    expect(r).toEqual({
      ok: false,
      erreur:
        "La page ne peut pas encore être mise en ligne : la relecture automatique ne l'a pas déclarée prête. Ouvrez la fiche, cliquez sur « Relancer l'examen », attendez le résultat, puis réessayez.",
    });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.revalider).not.toHaveBeenCalled();
  });

  it("invalidation attendue avec le slug, AVANT le signalement ; trace sans donnée personnelle", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    m.actif.mockResolvedValue(true);
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    // L-REG : la région et la ville de la personne sont purgées avec sa page.
    expect(m.revalider).toHaveBeenCalledWith("camille-lyon", [
      ...cheminsZoneCollaborateur({ departmentCode: "69", citySlug: "lyon", afficherVille: true }),
    ]);
    expect(m.ordre).toEqual(["revalider", "ping"]);
    expect(r).toMatchObject({ ok: true, moteursPrevenus: true });
    const signal = m.ev.create.mock.calls.find(
      (c) => c[0].data.action === "mise_en_ligne_signalee",
    )!;
    expect(signal[0].data.details).toEqual({
      urlsPurgees: 2,
      edge: true,
      moteurs: true,
      indexnow: "accepte",
      bing: "non_tente",
    });
    // Le plan des images des collaborateurs fait partie des URL signalées.
    expect(m.signaler.mock.calls[0]![2]).toContain(
      "https://axion-ia.com/sitemaps/images-equipe.xml",
    );
  });

  it("interrupteur éteint : pingIndexNow jamais appelé", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(m.ping).not.toHaveBeenCalled();
    expect(m.signaler).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: true, moteursPrevenus: false });
    const signal = m.ev.create.mock.calls.find(
      (c) => c[0].data.action === "mise_en_ligne_signalee",
    )!;
    expect(signal[0].data.details).toMatchObject({ indexnow: "non_tente", bing: "non_tente" });
  });
});

describe("signalerFicheAuxMoteurs", () => {
  it("allumé : la fiche, la liste et les extras", async () => {
    m.actif.mockResolvedValue(true);
    expect(await signalerFicheAuxMoteurs("camille-lyon", ["/fr/equipe/region/aura"])).toBe(true);
    expect(m.ping).toHaveBeenCalledWith(
      [
        "https://axion-ia.com/fr/equipe/camille-lyon",
        "https://axion-ia.com/fr/equipe",
        "https://axion-ia.com/sitemaps/images-equipe.xml",
        "https://axion-ia.com/fr/equipe/region/aura",
      ],
      "equipe",
    );
  });
  it("éteint : faux, rien n'est envoyé", async () => {
    expect(await signalerFicheAuxMoteurs("camille-lyon")).toBe(false);
    expect(m.ping).not.toHaveBeenCalled();
  });
});

describe("refusMiseEnLigne (source unique des deux refus)", () => {
  it("aperçu, accord v1 d'apporteur, rien d'autre", () => {
    expect(
      refusMiseEnLigne({
        status: "en_apercu",
        apporteurReseauId: null,
        publicationConsentVersion: V2,
      }),
    ).toContain("relit encore");
    expect(
      refusMiseEnLigne({
        status: "a_valider",
        apporteurReseauId: "d",
        publicationConsentVersion: V1,
      }),
    ).toContain("accord de publication v2");
    expect(
      refusMiseEnLigne({
        status: "a_valider",
        apporteurReseauId: "d",
        publicationConsentVersion: V2,
      }),
    ).toBeNull();
    expect(
      refusMiseEnLigne({
        status: "a_valider",
        apporteurReseauId: null,
        publicationConsentVersion: V1,
      }),
    ).toBeNull();
  });
});
