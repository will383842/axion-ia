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
  dossier: vi.fn(),
  tmFirst: vi.fn(),
  refusDePage: vi.fn(),
  examen: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMember: { ...m.tm, findFirst: m.tmFirst },
    teamMemberEvent: m.ev,
    teamPageRefus: { findUnique: m.refusDePage },
    teamPageExamen: { findFirst: m.examen },
    teamMemberRedirection: { findUnique: async () => null },
    teamMemberType: { findFirst: async () => null },
    authorProfile: { findUnique: async () => null },
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/server/equipe/examen/dossier", () => ({ construireDossierPage: m.dossier }));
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
import {
  AVIS_CACHE_NON_RAFRAICHI,
  publierFicheEquipe,
  refusMiseEnLigne,
  signalerFicheAuxMoteurs,
} from "../publier";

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
  m.dossier.mockResolvedValue({
    empreinte: "A",
    etatGardes: { textesPersonne: [], textesPage: [], villePropre: null },
  });
  m.tmFirst.mockResolvedValue(null);
  m.refusDePage.mockResolvedValue(null);
  m.examen.mockResolvedValue(null);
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
  const CHANGEE = "La fiche a changé depuis votre lecture. Relisez-la puis validez de nouveau.";

  it("version relue : une autre version est refusée ; la bonne est acceptée", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    const ancienne = await publierFicheEquipe(ID, {
      ...ACTEUR,
      versionAttendue: "2026-12-04T10:00:00.000Z",
    });
    expect(ancienne).toEqual({ ok: false, erreur: CHANGEE });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    const bonne = await publierFicheEquipe(ID, {
      ...ACTEUR,
      versionAttendue: "2026-12-05T10:00:00.000Z",
    });
    expect(bonne.ok).toBe(true);
  });

  it("écriture entre le contrôle des textes et la mise en ligne : refus", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    m.dossier.mockImplementation(async () => {
      m.tm.findUnique.mockResolvedValue(fiche({ updatedAt: new Date("2026-12-06T09:00:00Z") }));
      return {
        empreinte: "A",
        etatGardes: { textesPersonne: [], textesPage: [], villePropre: null },
      };
    });
    expect(await publierFicheEquipe(ID, ACTEUR)).toEqual({ ok: false, erreur: CHANGEE });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("cache en échec après l'écriture : la page reste dite en ligne, avec un avis", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.tm.findUnique.mockResolvedValue(fiche());
    m.revalider.mockRejectedValue(new TypeError("camille@exemple.fr"));
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(r).toMatchObject({ ok: true, urlsPurgees: 0, avis: [AVIS_CACHE_NON_RAFRAICHI] });
    expect(JSON.stringify(journal.mock.calls)).not.toContain("camille");
    expect(journal).toHaveBeenCalled();
    journal.mockRestore();
  });

  it("page provisoire retirée dont l'adresse change : l'ancienne adresse reste redirigée", async () => {
    m.tm.findUnique.mockResolvedValue(
      fiche({
        category: "apporteur",
        afficherVille: false,
        provisoireEnLigneAt: null,
        provisoireGabarit: "g1",
      }),
    );
    expect((await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).ok).toBe(true);
    expect(m.tm.updateMany.mock.calls[0]![0].data.previousSlugs).toEqual({ push: "camille-lyon" });
  });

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
    const masquee = { category: "apporteur", afficherVille: false };
    const ecrit = () => m.tm.updateMany.mock.calls[0]![0].data;

    it("ville dans l'adresse, jamais publique : publiée sous une adresse sans ville, sans redirection", async () => {
      m.tm.findUnique.mockResolvedValue(fiche(masquee));
      const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
      expect(r).toMatchObject({ ok: true, slug: "camille-rhone", adresseCorrigee: true });
      expect(ecrit().slug).toBe("camille-rhone");
      expect(ecrit()).not.toHaveProperty("previousSlugs");
      expect(m.ev.create.mock.calls.map((c) => c[0].data.action)).not.toContain(
        "changement_adresse",
      );
      expect(m.revalider.mock.calls.map((c) => c[0])).toEqual(["camille-rhone", "camille-lyon"]);
    });

    it.each([
      ["provisoire en ligne", { provisoireEnLigneAt: new Date("2026-12-01T10:00:00Z") }],
      ["déjà publiée", { publishedAt: new Date("2026-11-01T10:00:00Z") }],
    ])("%s : l'ancienne adresse redirige", async (_nom, surcharge) => {
      m.tm.findUnique.mockResolvedValue(fiche({ ...masquee, ...surcharge }));
      expect((await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).ok).toBe(true);
      expect(ecrit().previousSlugs).toEqual({ push: "camille-lyon" });
      expect(m.ev.create.mock.calls.map((c) => c[0].data.action)).toContain("changement_adresse");
    });

    it("ville composée et ville supprimée : adresse corrigée aussi", async () => {
      m.tm.findUnique.mockResolvedValue(
        fiche({ ...masquee, citySlug: "saint-etienne", slug: "camille-saint-etienne-2" }),
      );
      expect(await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).toMatchObject({
        slug: "camille-rhone",
      });
      m.tm.findUnique.mockResolvedValue(
        fiche({
          ...masquee,
          citySlug: null,
          firstName: "Marie",
          departmentCode: "38",
          slug: "marie-grenoble",
        }),
      );
      expect(await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).toMatchObject({
        slug: "marie-isere",
      });
    });

    it("aucune adresse libre : refus, aucune écriture", async () => {
      m.tm.findUnique.mockResolvedValue(fiche(masquee));
      m.tmFirst.mockResolvedValue({ id: "autre" });
      const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
      expect(!r.ok && r.erreur).toContain("slug_ville_non_consentie");
      expect(m.tm.updateMany).not.toHaveBeenCalled();
      expect(m.revalider).not.toHaveBeenCalled();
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
      expect(await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).toMatchObject({
        slug: "camille-rhone-2",
        adresseCorrigee: false,
      });
      m.tm.findUnique.mockResolvedValue(fiche({ ...base, slug: "camille-rhone-lyon" }));
      expect(await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).toMatchObject({
        slug: "camille-rhone",
        adresseCorrigee: true,
      });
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

  it("examen allumé et non prêt : publiée avec avis ; la trace porte des codes seulement", async () => {
    m.examenAllume = true;
    m.tm.findUnique.mockResolvedValue(fiche());
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(r).toMatchObject({
      ok: true,
      avis: ["La relecture automatique n'a pas encore examiné cette page."],
    });
    const publication = m.ev.create.mock.calls.find((c) => c[0].data.action === "publication")!;
    expect(publication[0].data.details).toEqual({
      depuis: "a_valider",
      acteur: "admin",
      avis: 1,
      verdict: null,
      examen: null,
      conseilsIgnores: ["aucun_examen"],
    });
  });

  it("SIREN dans un texte, examen éteint : refus avant toute écriture", async () => {
    m.dossier.mockResolvedValue({
      empreinte: "A",
      etatGardes: {
        textesPersonne: ["SIRET 123 456 789 00012"],
        textesPage: [],
        villePropre: null,
      },
    });
    m.tm.findUnique.mockResolvedValue(fiche());
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(!r.ok && r.erreur).toContain("Un numéro SIREN, un e-mail ou un téléphone");
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  describe("photo non validée", () => {
    const enAttente = { photoValideeAt: null, photoEtat: "a_valider" };

    it("sans photoVue : refus ; autre photo : refus", async () => {
      m.tm.findUnique.mockResolvedValue(fiche(enAttente));
      for (const photoVue of [undefined, "https://x/autre.avif"]) {
        expect((await publierFicheEquipe(ID, { ...ACTEUR, photoVue }, MAINTENANT)).ok).toBe(false);
      }
      expect(m.tm.updateMany).not.toHaveBeenCalled();
    });

    it("photo vue : publiée et validée du même geste, avec photo_validee", async () => {
      m.tm.findUnique.mockResolvedValue(fiche(enAttente));
      const r = await publierFicheEquipe(
        ID,
        { ...ACTEUR, photoVue: "https://x/256.avif" },
        MAINTENANT,
      );
      expect(r.ok).toBe(true);
      expect(m.tm.updateMany.mock.calls[0]![0].data).toMatchObject({
        status: "publie",
        photoEtat: "validee",
        photoValideeAt: MAINTENANT,
        photoValideeParAdminId: "admin-1",
        photoRefusMotif: null,
      });
      expect(m.ev.create.mock.calls.map((c) => c[0].data.action)).toContain("photo_validee");
    });

    it("l'avis « photo à valider » disparaît quand ce clic la valide", async () => {
      m.examenAllume = true;
      m.tm.findUnique.mockResolvedValue(fiche(enAttente));
      m.examen.mockResolvedValue({
        id: "e",
        etat: "termine",
        verdict: "bloquee",
        empreinteDossier: "A",
        codesGardes: ["photo_a_valider"],
      });
      const r = await publierFicheEquipe(
        ID,
        { ...ACTEUR, photoVue: "https://x/256.avif" },
        MAINTENANT,
      );
      expect(r).toMatchObject({ ok: true, avis: [] });
    });

    it("photo à refaire, même vue : refus", async () => {
      m.tm.findUnique.mockResolvedValue(fiche({ photoValideeAt: null, photoEtat: "a_refaire" }));
      const r = await publierFicheEquipe(
        ID,
        { ...ACTEUR, photoVue: "https://x/256.avif" },
        MAINTENANT,
      );
      expect(!r.ok && r.erreur).toContain("Vous avez demandé une autre photo");
      expect(m.tm.updateMany).not.toHaveBeenCalled();
    });
  });

  describe("refus de page par la personne", () => {
    it("actif, postérieur à l'accord : refus", async () => {
      m.tm.findUnique.mockResolvedValue(fiche());
      m.refusDePage.mockResolvedValue({ refuseAt: new Date("2026-12-03"), annuleAt: null });
      expect(await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).toEqual({
        ok: false,
        erreur: "La personne a refusé d'avoir une page : il faut son nouvel accord.",
      });
      expect(m.tm.updateMany).not.toHaveBeenCalled();
    });
    it("antérieur à l'accord, ou annulé : publiée", async () => {
      m.tm.findUnique.mockResolvedValue(fiche());
      for (const refus of [
        { refuseAt: new Date("2026-11-01"), annuleAt: null },
        { refuseAt: new Date("2026-12-03"), annuleAt: new Date("2026-12-04") },
      ]) {
        m.refusDePage.mockResolvedValue(refus);
        expect((await publierFicheEquipe(ID, ACTEUR, MAINTENANT)).ok).toBe(true);
      }
    });
  });

  it("annonce en échec : la page est publiée quand même", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    m.actif.mockRejectedValue(new Error("réglages illisibles"));
    const r = await publierFicheEquipe(ID, ACTEUR, MAINTENANT);
    expect(r).toMatchObject({
      ok: true,
      annonceEteinte: false,
      moteurs: { indexnow: "inconnu", bing: "inconnu" },
    });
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
