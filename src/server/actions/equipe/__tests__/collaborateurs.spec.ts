/**
 * @vitest-environment node
 */
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  revalidatePath: vi.fn(),
  tm: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  ev: { create: vi.fn() },
  city: { findUnique: vi.fn(), findMany: vi.fn(), groupBy: vi.fn() },
  ap: { findUnique: vi.fn() },
  sendEmail: vi.fn(),
  alerte: vi.fn(async () => true),
  red: { findUnique: vi.fn(), createMany: vi.fn() },
  signaler: vi.fn(),
  signalerRetrait: vi.fn(),
  maPageV2: vi.fn(),
  modifieeSurLeFond: vi.fn(),
  envoyerPageEnLigne: vi.fn(),
  dossier: { findUnique: vi.fn() },
  typeHub: { findFirst: vi.fn() },
  textes: { textesPersonne: [] as string[], textesPage: [] as string[] },
}));
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({
  cheminsHubDeCategorie: async (c: string) =>
    c === "apporteur"
      ? ["/fr/equipe/mise-en-relation"]
      : c === "developpeur"
        ? ["/fr/equipe/developpeurs"]
        : [],
  cheminsHubDuMembre: async () => ["/fr/equipe/developpeurs"],
  cheminsFichesDuMemeType: async () => [],
}));
vi.mock("@/server/equipe/publier", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/publier")>()),
  signalerFicheAuxMoteurs: m.signaler,
}));

vi.mock("@/lib/equipe/signaler-retrait", () => ({
  signalerRetraitAuxMoteurs: m.signalerRetrait,
  ficheAEteSignalee: vi.fn(async () => true),
}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.sendEmail }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({ alerteInterne: m.alerte }));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: m.maPageV2,
}));
vi.mock("@/server/equipe/textes-page", () => ({ pageModifieeSurLeFond: m.modifieeSurLeFond }));
vi.mock("@/features/apporteurs-reseau/envois", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/envois")>()),
  envoyerPageEnLigne: m.envoyerPageEnLigne,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/information", () => ({
  informationDemandesDe: async () => "aucune",
}));
vi.mock("@/lib/pii-crypto", async (orig) => ({
  ...(await orig<typeof import("@/lib/pii-crypto")>()),
  decryptPii: (v: string) => {
    if (v === "corrompu") throw new Error("[pii-crypto] tag length mismatch");
    return v.replace(/^enc:/, "");
  },
}));
vi.mock("@/server/equipe/examen/dossier", () => ({
  construireDossierPage: async () => ({
    empreinte: "A",
    etatGardes: { ...m.textes, villePropre: null },
  }),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    apporteurReseau: m.dossier,
    teamPageRefus: { findUnique: async () => null },
    teamMember: m.tm,
    teamMemberEvent: m.ev,
    city: m.city,
    authorProfile: m.ap,
    teamMemberRedirection: m.red,
    teamMemberType: m.typeHub,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});

import {
  basculerPointCarte,
  choisirAccordCollaborateur,
  creerCollaborateur,
  depublierCollaborateur,
  modifierCollaborateur,
  proposerSlugCollaborateur,
  publierCollaborateur,
  rechercherLieux,
  renvoyerLienRetraitCollaborateur,
} from "../collaborateurs";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { empreinteSlug } from "@/lib/equipe/redirections";

const VERSION = "2026-11-01T00:00:00.000Z";
const ID = "11111111-1111-4111-8111-111111111111";
const ADMIN = "admin-1";
const NOTE = "Accord reçu par message le 20/11, copie conservée";

const fiche = (over: Record<string, unknown> = {}) => ({
  category: "developpeur",
  firstName: "Julie",
  jobTitle: "Développeuse",
  skills: ["TypeScript"],
  languages: ["français"],
  ...over,
});

const existant = (over: Record<string, unknown> = {}) => ({
  id: ID,
  apporteurReseauId: null,
  slug: "julie",
  status: "brouillon",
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
  publicationConsentAt: null,
  linkedinConsentAt: null,
  consentSource: null,
  consentNote: null,
  latitude: null,
  longitude: null,
  erasureRequestedAt: null,
  photoKind: "reelle",
  photoUrl256: "https://x/256.avif",
  photoValideeAt: new Date("2026-10-30T00:00:00Z"),
  updatedAt: new Date("2026-11-01T00:00:00Z"),
  ...over,
});

function connecte(role: string | null) {
  m.auth.mockResolvedValue(role === null ? null : { user: { id: ADMIN, role } });
}

beforeEach(() => {
  vi.clearAllMocks();
  connecte("admin");
  m.tm.findFirst.mockResolvedValue(null);
  m.ap.findUnique.mockResolvedValue(null);
  m.tm.create.mockImplementation(async ({ data }: { data: { slug: string } }) => ({
    id: ID,
    slug: data.slug,
  }));
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.tm.update.mockResolvedValue({});
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.ev.create.mockResolvedValue({});
  m.typeHub.findFirst.mockResolvedValue(null);
  m.sendEmail.mockResolvedValue({ enqueued: true });
  process.env["PII_EMPREINTE_SECRET"] = "secret-de-test-redirections";
  m.red.findUnique.mockResolvedValue(null);
  m.red.createMany.mockResolvedValue({ count: 1 });
  m.signaler.mockResolvedValue(false);
  m.signalerRetrait.mockResolvedValue(false);
  m.maPageV2.mockResolvedValue(false);
  m.modifieeSurLeFond.mockResolvedValue(false);
  m.envoyerPageEnLigne.mockResolvedValue("envoye");
  m.dossier.findUnique.mockResolvedValue({
    prenom: "Camille",
    email: "enc:camille@exemple.invalid",
  });
});

describe("droits : administrateur seulement, dans CHAQUE action", () => {
  const appels: Array<[string, () => Promise<{ ok: boolean }>]> = [
    ["rechercherLieux", () => rechercherLieux("Anne")],
    ["proposerSlug", () => proposerSlugCollaborateur({ firstName: "Julie", category: "autres" })],
    ["creer", () => creerCollaborateur(fiche())],
    ["modifier", () => modifierCollaborateur(ID, fiche(), VERSION)],
    ["publier", () => publierCollaborateur(ID)],
    ["depublier", () => depublierCollaborateur(ID)],
    ["carte", () => basculerPointCarte(ID, true, VERSION)],
    ["accord", () => choisirAccordCollaborateur(ID, "collaboratrice", VERSION)],
  ];
  for (const [nom, appel] of appels) {
    for (const role of [null, "reader", "editor", "secretaire", "responsable_qualite"]) {
      it(`${nom} refuse ${role ?? "sans session"} et ne touche pas la base`, async () => {
        connecte(role);
        const r = await appel();
        expect(r.ok).toBe(false);
        for (const mock of [
          m.tm.create,
          m.tm.update,
          m.tm.updateMany,
          m.tm.findUnique,
          m.ev.create,
          m.city.findMany,
        ]) {
          expect(mock).not.toHaveBeenCalled();
        }
        expect(m.revalidatePath).not.toHaveBeenCalled();
      });
    }
  }
  it("admin et super_admin passent", async () => {
    for (const role of ["admin", "super_admin"]) {
      connecte(role);
      const r = await creerCollaborateur(fiche());
      expect(r.ok).toBe(true);
    }
  });
});

describe("creerCollaborateur : validation", () => {
  it.each([
    ["catégorie inconnue", { category: "pirate" }],
    ["prénom vide", { firstName: "  " }],
    ["HTML dans la présentation", { bioMd: "<script>alert(1)</script>" }],
    ["HTML dans le prénom", { firstName: "<b>Julie</b>" }],
    ["LinkedIn hors linkedin.com", { linkedinUrl: "https://exemple.com/in/julie" }],
    ["LinkedIn en http", { linkedinUrl: "http://www.linkedin.com/in/julie" }],
    ["site javascript:", { websiteUrl: "javascript:alert(1)" }],
    ["ville ET département", { citySlug: "annecy", departmentCode: "74" }],
    ["structure hors partenaire", { organizationName: "ACME" }],
    ["nom de famille dans le prénom", { firstName: "Jean Dupont" }],
    ["caractère de sens inversé", { firstName: "Lea\u202Egnp" }],
    [
      "LinkedIn redirection",
      { linkedinUrl: "https://www.linkedin.com/redir/redirect?url=https%3A%2F%2Fevil.example" },
    ],
    ["LinkedIn identifiants", { linkedinUrl: "https://u:p@linkedin.com/in/x" }],
    ["LinkedIn sous-domaine pirate", { linkedinUrl: "https://evil.attacker.linkedin.com/in/x" }],
    ["site avec identifiants", { websiteUrl: "https://linkedin.com@evil.example/" }],
    ["image Markdown", { bioMd: "![x](https://t.example/p.gif)" }],
    ["slug réservé", { slug: "williams" }],
    ["slug de catégorie", { slug: "direction" }],
    ["slug majuscules", { slug: "Julie" }],
    ["champ inconnu (strict)", { role: "admin" }],
    ["trop de compétences", { skills: Array.from({ length: 21 }, (_, i) => `c${i}`) }],
  ])("refuse : %s", async (_nom, over) => {
    const r = await creerCollaborateur(fiche(over));
    expect(r.ok).toBe(false);
    expect(m.tm.create).not.toHaveBeenCalled();
  });

  it("refuse une entrée qui n'est pas un objet", async () => {
    expect((await creerCollaborateur(null)).ok).toBe(false);
    expect((await creerCollaborateur("x")).ok).toBe(false);
  });

  it("refuse un accord saisi sans note de preuve", async () => {
    const r = await creerCollaborateur(fiche({ consentPublication: true }));
    expect(r.ok).toBe(false);
    expect(m.tm.create).not.toHaveBeenCalled();
  });

  it("refuse un lieu inconnu et le point carte sans lieu", async () => {
    m.city.findUnique.mockResolvedValue(null);
    expect((await creerCollaborateur(fiche({ citySlug: "nulle-part" }))).ok).toBe(false);
    expect((await creerCollaborateur(fiche({ showOnMap: true }))).ok).toBe(false);
    expect(m.tm.create).not.toHaveBeenCalled();
  });
});

describe("creerCollaborateur : écriture", () => {
  it("crée un brouillon, calcule les coordonnées côté serveur, journalise", async () => {
    m.city.findUnique.mockResolvedValue({
      slug: "annecy",
      name: "Annecy",
      departmentCode: "74",
      latitude: 45.89923,
      longitude: 6.12944,
    });
    const r = await creerCollaborateur(fiche({ citySlug: "annecy", showOnMap: true }));
    expect(r).toEqual({ ok: true, id: ID, slug: "julie-annecy" });
    const data = m.tm.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      status: "brouillon",
      latitude: 45.9,
      longitude: 6.13,
      locationLabel: "Annecy (74)",
      departmentCode: "74",
      showOnMap: true,
    });
    expect(m.ev.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ memberId: ID, action: "creation", actor: ADMIN }),
    });
    // un brouillon n'est pas public : rien à revalider
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it("ignore des coordonnées envoyées par le navigateur", async () => {
    await expect(creerCollaborateur(fiche({ latitude: 1, longitude: 2 }))).resolves.toMatchObject({
      ok: false,
    });
  });

  it("enregistre l'accord avec version, source console et note", async () => {
    await creerCollaborateur(fiche({ consentPublication: true, consentNote: NOTE }));
    const data = m.tm.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      publicationConsentVersion: "team-publication-v1",
      consentSource: "console",
      consentNote: NOTE,
    });
    expect(data.publicationConsentAt).toBeInstanceOf(Date);
    expect(data.linkedinConsentAt).toBeUndefined();
  });

  it("le journal ne contient aucun contenu personnel", async () => {
    await creerCollaborateur(
      fiche({ bioMd: "Texte personnel secret", consentPublication: true, consentNote: NOTE }),
    );
    const json = JSON.stringify(m.ev.create.mock.calls[0]![0]);
    expect(json).not.toContain("Julie");
    expect(json).not.toContain("secret");
    expect(json).not.toContain(NOTE);
  });
});

describe("B1 : l'adresse d'un apporteur suit la vraie case « Afficher ma ville »", () => {
  const annecy = {
    slug: "annecy",
    name: "Annecy",
    departmentCode: "74",
    latitude: 45.89923,
    longitude: 6.12944,
  };
  const villesDuDepartement = [
    { departmentName: "Haute-Savoie", latitude: 46.0, longitude: 6.0 },
    { departmentName: "Haute-Savoie", latitude: 46.2, longitude: 6.4 },
  ];
  it("création console d'un apporteur (case jamais cochée) : prénom-département, jamais la ville", async () => {
    m.city.findUnique.mockResolvedValue(annecy);
    m.city.findMany.mockResolvedValue(villesDuDepartement);
    const r = await creerCollaborateur(fiche({ category: "apporteur", citySlug: "annecy" }));
    expect(r).toMatchObject({ ok: true, slug: "julie-haute-savoie" });
    expect(m.tm.create.mock.calls[0]![0].data.slug).not.toContain("annecy");
  });
  it("G7 : ville masquée (apporteur, case décochée) : position enregistrée = centre du DÉPARTEMENT", async () => {
    m.city.findUnique.mockResolvedValue(annecy);
    m.city.findMany.mockResolvedValue(villesDuDepartement);
    await creerCollaborateur(fiche({ category: "apporteur", citySlug: "annecy" }));
    const data = m.tm.create.mock.calls[0]![0].data;
    expect(data.latitude).toBe(46.1);
    expect(data.longitude).toBe(6.2);
    expect(data.latitude).not.toBe(45.9); // jamais la ville (Annecy : 45.89923)
  });
  it("G7 : une catégorie qui affiche sa ville garde la position de la ville", async () => {
    m.city.findUnique.mockResolvedValue(annecy);
    await creerCollaborateur(fiche({ category: "developpeur", citySlug: "annecy" }));
    expect(m.tm.create.mock.calls[0]![0].data.latitude).toBe(45.9);
  });
  it("proposition d'adresse pour un apporteur sans fiche : sans ville", async () => {
    m.city.findUnique.mockResolvedValue(annecy);
    const r = await proposerSlugCollaborateur({
      firstName: "Julie",
      category: "apporteur",
      citySlug: "annecy",
    });
    expect(r).toEqual({ ok: true, slug: "julie-haute-savoie" });
  });
  it("proposition pour une fiche d'apporteur existante : la vraie case décide (cochée → ville)", async () => {
    m.city.findUnique.mockResolvedValue(annecy);
    m.tm.findUnique.mockResolvedValue({ afficherVille: true });
    const r = await proposerSlugCollaborateur({
      firstName: "Julie",
      category: "apporteur",
      citySlug: "annecy",
      excluId: ID,
    });
    expect(r).toEqual({ ok: true, slug: "julie-annecy" });
    m.tm.findUnique.mockResolvedValue({ afficherVille: false });
    expect(
      await proposerSlugCollaborateur({
        firstName: "Julie",
        category: "apporteur",
        citySlug: "annecy",
        excluId: ID,
      }),
    ).toEqual({ ok: true, slug: "julie-haute-savoie" });
  });
});

describe("slug unique", () => {
  it("propose prénom-ville, puis suffixe numérique", async () => {
    m.city.findUnique.mockResolvedValue({
      slug: "annecy",
      name: "Annecy",
      departmentCode: "74",
      latitude: 1,
      longitude: 1,
    });
    m.tm.findFirst
      .mockResolvedValueOnce({ id: "x" }) // julie-annecy pris
      .mockResolvedValueOnce(null); // julie-annecy-2 libre
    const r = await proposerSlugCollaborateur({
      firstName: "Julie",
      category: "developpeur",
      citySlug: "annecy",
    });
    expect(r).toEqual({ ok: true, slug: "julie-annecy-2" });
  });

  it("refuse un slug déjà pris (y compris comme ancien slug)", async () => {
    m.tm.findFirst.mockResolvedValue({ id: "autre" });
    const r = await creerCollaborateur(fiche({ slug: "julie-annecy" }));
    expect(r.ok).toBe(false);
    expect(m.tm.findFirst.mock.calls[0]![0].where.OR).toEqual([
      { slug: "julie-annecy" },
      { previousSlugs: { has: "julie-annecy" } },
    ]);
    expect(m.tm.create).not.toHaveBeenCalled();
  });

  it("D9 : refuse un slug dont l'empreinte existe (page retirée ou effacée)", async () => {
    m.red.findUnique.mockResolvedValue({ id: "r1" });
    const r = await creerCollaborateur(fiche({ slug: "julie-annecy" }));
    expect(r.ok).toBe(false);
    expect(m.tm.create).not.toHaveBeenCalled();
  });

  it("refuse un slug d'AuthorProfile", async () => {
    m.ap.findUnique.mockResolvedValue({ id: "a" });
    expect((await creerCollaborateur(fiche({ slug: "manon-ia" }))).ok).toBe(false);
  });

  it("transforme la collision concurrente (P2002) en refus propre", async () => {
    m.tm.create.mockRejectedValue(Object.assign(new Error("dup"), { code: "P2002" }));
    const r = await creerCollaborateur(fiche({ slug: "julie-annecy" }));
    expect(r).toMatchObject({ ok: false, champs: { slug: expect.any(String) } });
  });

  it("slug figé après la première publication", async () => {
    m.tm.findUnique.mockResolvedValue(existant({ status: "publie", publishedAt: new Date() }));
    const r = await modifierCollaborateur(ID, fiche({ slug: "autre-slug" }), VERSION);
    expect(r.ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
});

describe("modifierCollaborateur", () => {
  it("refuse un id qui n'est pas un UUID et une fiche absente", async () => {
    expect((await modifierCollaborateur("../../etc", fiche(), VERSION)).ok).toBe(false);
    expect(m.tm.findUnique).not.toHaveBeenCalled();
    m.tm.findUnique.mockResolvedValue(null);
    expect((await modifierCollaborateur(ID, fiche(), VERSION)).ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("revalide fiche et hub si elle est publiée, journalise les champs touchés", async () => {
    m.tm.findUnique.mockResolvedValue(
      existant({ status: "publie", publishedAt: new Date(), publicationConsentAt: new Date() }),
    );
    const r = await modifierCollaborateur(
      ID,
      fiche({ firstName: "Juliette", consentPublication: true }),
      VERSION,
    );
    expect(r).toEqual({ ok: true, slug: "julie", version: expect.any(String) });
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/equipe");
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/equipe/julie");
    const details = m.ev.create.mock.calls[0]![0].data.details;
    expect(details.champs).toContain("prenom");
    expect(JSON.stringify(details)).not.toContain("Juliette");
  });

  it("ne revalide pas un brouillon", async () => {
    m.tm.findUnique.mockResolvedValue(existant());
    await modifierCollaborateur(ID, fiche(), VERSION);
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it("interdit de retirer l'accord de publication d'une fiche publiée", async () => {
    m.tm.findUnique.mockResolvedValue(
      existant({ status: "publie", publishedAt: new Date(), publicationConsentAt: new Date() }),
    );
    const r = await modifierCollaborateur(ID, fiche({ consentPublication: false }), VERSION);
    expect(r.ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("retire l'accord LinkedIn et le journalise", async () => {
    m.tm.findUnique.mockResolvedValue(existant({ linkedinConsentAt: new Date() }));
    await modifierCollaborateur(ID, fiche({ consentLinkedin: false }), VERSION);
    expect(m.tm.updateMany.mock.calls[0]![0].data).toMatchObject({
      linkedinConsentAt: null,
      linkedinConsentVersion: null,
    });
    expect(m.ev.create.mock.calls[0]![0].data.details.evenements).toContain(
      "consentement_linkedin_retire",
    );
  });

  it("n'exige pas de nouvelle note pour un accord déjà enregistré", async () => {
    m.tm.findUnique.mockResolvedValue(
      existant({ publicationConsentAt: new Date(), consentSource: "questionnaire" }),
    );
    const r = await modifierCollaborateur(ID, fiche({ consentPublication: true }), VERSION);
    expect(r.ok).toBe(true);
    expect(m.tm.updateMany.mock.calls[0]![0].data.consentSource).toBeUndefined();
  });
});

describe("D10 : changement de ville d'une page en ligne", () => {
  const enLigne = (over: Record<string, unknown> = {}) =>
    existant({
      status: "publie",
      publishedAt: new Date(),
      publicationConsentAt: new Date(),
      category: "apporteur",
      afficherVille: true,
      firstName: "Marie",
      slug: "marie-lyon",
      citySlug: "lyon",
      departmentCode: "69",
      locationLabel: "Lyon (69)",
      previousSlugs: [],
      ...over,
    });
  const marie = (over: Record<string, unknown> = {}) =>
    fiche({ category: "apporteur", firstName: "Marie", consentPublication: true, ...over });
  const NANTES = {
    slug: "nantes",
    name: "Nantes",
    departmentCode: "44",
    departmentName: "Loire-Atlantique",
    latitude: 47.2,
    longitude: -1.55,
  };
  const LYON = {
    ...NANTES,
    slug: "lyon",
    name: "Lyon",
    departmentCode: "69",
    departmentName: "Rhône",
  };

  it("Lyon → Nantes : nouvelle adresse, ancienne gardée, deux invalidations, moteurs prévenus", async () => {
    m.tm.findUnique.mockResolvedValue(enLigne());
    m.city.findUnique.mockResolvedValue(NANTES);
    const r = await modifierCollaborateur(ID, marie({ citySlug: "nantes" }), VERSION);
    expect(r).toEqual({ ok: true, slug: "marie-nantes", version: expect.any(String) });
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data.slug).toBe("marie-nantes");
    expect(data.previousSlugs).toEqual({ push: "marie-lyon" });
    const evts = m.ev.create.mock.calls.map((c) => c[0].data);
    const chg = evts.find((e) => e.action === "changement_adresse");
    expect(chg).toBeDefined();
    expect(JSON.stringify(chg)).not.toContain("marie-");
    const chemins = m.revalidatePath.mock.calls.map((c) => c[0]);
    expect(chemins.indexOf("/fr/equipe/marie-lyon")).toBeGreaterThanOrEqual(0);
    expect(chemins.indexOf("/fr/equipe/marie-lyon")).toBeLessThan(
      chemins.indexOf("/fr/equipe/marie-nantes"),
    );
    // Les chemins de zone (ancienne et nouvelle ville) ne partent qu'une fois : pas de double purge.
    for (const zone of cheminsZoneCollaborateur({
      departmentCode: "44",
      citySlug: "nantes",
      afficherVille: true,
    })) {
      expect(chemins.filter((c) => c === zone)).toHaveLength(1);
    }
    expect(m.signaler).toHaveBeenCalledWith(
      "marie-nantes",
      expect.arrayContaining(["/fr/equipe/marie-lyon"]),
    );
  });

  describe("page provisoire dont l'adresse est changée à la main", () => {
    const changer = async (over: Record<string, unknown>) => {
      m.city.findUnique.mockResolvedValue(LYON);
      m.tm.findUnique.mockResolvedValue(
        enLigne({ publishedAt: null, status: "a_valider", ...over }),
      );
      const saisie = marie({ citySlug: "lyon", slug: "marie-nouvelle" });
      const r = await modifierCollaborateur(ID, saisie, VERSION);
      expect(r).toEqual({ ok: true, slug: "marie-nouvelle", version: expect.any(String) });
      return m.tm.updateMany.mock.calls[0]![0].data;
    };

    it.each([
      ["en ligne", { provisoireEnLigneAt: new Date() }],
      ["retirée", { provisoireEnLigneAt: null, provisoireGabarit: "v1" }],
    ])("%s : ancienne adresse notée (307), jamais liée à la nouvelle (308)", async (_cas, over) => {
      const data = await changer(over);
      expect(data.slug).toBe("marie-nouvelle");
      expect(data.previousSlugs).toBeUndefined();
      expect(m.red.createMany).toHaveBeenCalledTimes(1);
      expect(m.red.createMany.mock.calls[0]![0].data).toEqual([
        { empreinte: empreinteSlug("marie-lyon"), motif: "retrait" },
      ]);
    });

    it("jamais en ligne : rien n'est gardé (404)", async () => {
      const data = await changer({});
      expect(data.previousSlugs).toBeUndefined();
      expect(m.red.createMany).not.toHaveBeenCalled();
    });

    it("fiche changée entre-temps : aucune adresse notée", async () => {
      m.city.findUnique.mockResolvedValue(LYON);
      m.tm.updateMany.mockResolvedValue({ count: 0 });
      m.tm.findUnique.mockResolvedValue(
        enLigne({ publishedAt: null, status: "a_valider", provisoireEnLigneAt: new Date() }),
      );
      const saisie = marie({ citySlug: "lyon", slug: "marie-nouvelle" });
      expect((await modifierCollaborateur(ID, saisie, VERSION)).ok).toBe(false);
      expect(m.red.createMany).not.toHaveBeenCalled();
    });
  });

  it("même ville : l'adresse ne change pas", async () => {
    m.tm.findUnique.mockResolvedValue(enLigne());
    m.city.findUnique.mockResolvedValue(LYON);
    const r = await modifierCollaborateur(ID, marie({ citySlug: "lyon" }), VERSION);
    expect(r).toEqual({ ok: true, slug: "marie-lyon", version: expect.any(String) });
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data.slug).toBe("marie-lyon");
    expect(data.previousSlugs).toBeUndefined();
    expect(m.signaler).not.toHaveBeenCalled();
  });

  it("Lyon → département du Rhône avec afficherVille faux : marie-rhone", async () => {
    m.tm.findUnique.mockResolvedValue(enLigne({ afficherVille: false, slug: "marie-rhone" }));
    m.city.findMany.mockResolvedValue([
      { departmentName: "Rhône", latitude: 45.7, longitude: 4.8 },
    ]);
    const r = await modifierCollaborateur(ID, marie({ departmentCode: "69" }), VERSION);
    // Même racine « marie-rhone » : pas de changement d'adresse.
    expect(r).toEqual({ ok: true, slug: "marie-rhone", version: expect.any(String) });
    expect(m.tm.updateMany.mock.calls[0]![0].data.previousSlugs).toBeUndefined();
  });

  it("Nantes → département du Rhône (ville masquée) : marie-rhone", async () => {
    m.tm.findUnique.mockResolvedValue(
      enLigne({
        afficherVille: false,
        slug: "marie-loire-atlantique",
        citySlug: "nantes",
        departmentCode: "44",
        locationLabel: "Nantes (44)",
      }),
    );
    m.city.findMany.mockResolvedValue([
      { departmentName: "Rhône", latitude: 45.7, longitude: 4.8 },
    ]);
    const r = await modifierCollaborateur(ID, marie({ departmentCode: "69" }), VERSION);
    expect(r).toEqual({ ok: true, slug: "marie-rhone", version: expect.any(String) });
    expect(m.tm.updateMany.mock.calls[0]![0].data.previousSlugs).toEqual({
      push: "marie-loire-atlantique",
    });
  });

  it("marie-nantes déjà pris : marie-nantes-2", async () => {
    m.tm.findUnique.mockResolvedValue(enLigne());
    m.city.findUnique.mockResolvedValue(NANTES);
    m.tm.findFirst.mockResolvedValueOnce({ id: "autre" }).mockResolvedValueOnce(null);
    const r = await modifierCollaborateur(ID, marie({ citySlug: "nantes" }), VERSION);
    expect(r).toEqual({ ok: true, slug: "marie-nantes-2", version: expect.any(String) });
    expect(m.tm.updateMany.mock.calls[0]![0].data.previousSlugs).toEqual({ push: "marie-lyon" });
  });

  it("slug manuel modifié sur une fiche publiée : refusé avec le message du gel", async () => {
    m.tm.findUnique.mockResolvedValue(enLigne());
    m.city.findUnique.mockResolvedValue(LYON);
    const r = await modifierCollaborateur(
      ID,
      marie({ citySlug: "lyon", slug: "autre-slug" }),
      VERSION,
    );
    expect(r).toMatchObject({
      ok: false,
      erreur: "L'adresse est figée après la première mise en ligne, sauf changement de ville.",
    });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("catégorie développeur : l'adresse reste figée", async () => {
    m.tm.findUnique.mockResolvedValue(enLigne({ category: "developpeur" }));
    m.city.findUnique.mockResolvedValue(NANTES);
    const r = await modifierCollaborateur(
      ID,
      marie({ category: "developpeur", citySlug: "nantes" }),
      VERSION,
    );
    expect(r).toEqual({ ok: true, slug: "marie-lyon", version: expect.any(String) });
    expect(m.tm.updateMany.mock.calls[0]![0].data.previousSlugs).toBeUndefined();
  });

  it("catégorie développeur, slug manuel modifié : le message du gel reste celui d'avant", async () => {
    m.tm.findUnique.mockResolvedValue(enLigne({ category: "developpeur" }));
    m.city.findUnique.mockResolvedValue(LYON);
    const r = await modifierCollaborateur(
      ID,
      marie({ category: "developpeur", citySlug: "lyon", slug: "autre-slug" }),
      VERSION,
    );
    expect(r).toMatchObject({
      ok: false,
      erreur: "Le slug est figé après la première publication.",
    });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
});

describe("concurrence, effacement, preuve", () => {
  it("modifier refuse si la fiche a changé entre la lecture et l'écriture", async () => {
    m.tm.findUnique.mockResolvedValue(existant());
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    const r = await modifierCollaborateur(ID, fiche(), VERSION);
    expect(r.ok).toBe(false);
    expect(m.ev.create).not.toHaveBeenCalled();
    expect(m.tm.updateMany.mock.calls[0]![0].where).toMatchObject({ id: ID, status: "brouillon" });
  });
  it("carte : refuse si la fiche a changé entre-temps", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "j",
      status: "brouillon",
      latitude: 1,
      longitude: 1,
      updatedAt: new Date(VERSION),
    });
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    expect((await basculerPointCarte(ID, true, VERSION)).ok).toBe(false);
    expect(m.ev.create).not.toHaveBeenCalled();
  });
  it("modifier refuse un formulaire ouvert sur une version périmée", async () => {
    m.tm.findUnique.mockResolvedValue(existant({ updatedAt: new Date("2026-11-02T00:00:00Z") }));
    expect((await modifierCollaborateur(ID, fiche(), VERSION)).ok).toBe(false);
    expect((await modifierCollaborateur(ID, fiche(), undefined)).ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
  it("carte refuse une liste périmée", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "j",
      status: "brouillon",
      latitude: 1,
      longitude: 1,
      updatedAt: new Date("2026-11-02T00:00:00Z"),
      erasureRequestedAt: null,
    });
    expect((await basculerPointCarte(ID, true, VERSION)).ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
  it("une demande d'effacement verrouille modification et publication", async () => {
    m.tm.findUnique.mockResolvedValue(
      existant({ erasureRequestedAt: new Date(), publicationConsentAt: new Date() }),
    );
    expect((await modifierCollaborateur(ID, fiche(), VERSION)).ok).toBe(false);
    expect((await publierCollaborateur(ID)).ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
  it("un nouvel accord ne peut pas réutiliser la note précédente", async () => {
    m.tm.findUnique.mockResolvedValue(existant({ consentNote: NOTE, consentSource: "console" }));
    const r = await modifierCollaborateur(
      ID,
      fiche({ consentPublication: true, consentNote: NOTE }),
      VERSION,
    );
    expect(r.ok).toBe(false);
  });
  it("une note nouvelle s'ajoute sans effacer la preuve précédente", async () => {
    m.tm.findUnique.mockResolvedValue(
      existant({
        publicationConsentAt: new Date(),
        consentNote: "preuve publication initiale",
        consentSource: "questionnaire",
      }),
    );
    await modifierCollaborateur(
      ID,
      fiche({ consentPublication: true, consentLinkedin: true, consentNote: NOTE }),
      VERSION,
    );
    const note = m.tm.updateMany.mock.calls[0]![0].data.consentNote as string;
    expect(note).toContain("preuve publication initiale");
    expect(note).toContain(NOTE);
  });
  it("refuse un lien Markdown javascript: dans la présentation", async () => {
    expect((await creerCollaborateur(fiche({ bioMd: "[clic](javascript:alert(1))" }))).ok).toBe(
      false,
    );
  });
});

describe("publier : e-mail « Votre page est en ligne » (PUB-1b)", () => {
  const apporteur = () =>
    existant({
      apporteurReseauId: "app-1",
      slug: "camille-lyon",
      status: "a_valider",
      publicationConsentAt: new Date(),
      consentSource: "questionnaire",
      publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
      photoValideeAt: new Date(),
    });

  it("fiche d'apporteur + equipe.ma_page_v2 allumé : un seul envoi, clé fiche + validatedAt, pas de lien de retrait", async () => {
    m.maPageV2.mockResolvedValue(true);
    m.modifieeSurLeFond.mockResolvedValue(true);
    m.tm.findUnique.mockResolvedValue(apporteur());
    const r = await publierCollaborateur(ID);
    expect(r).toEqual({
      ok: true,
      slug: "camille-lyon",
      lienRetrait: "email_page_en_ligne",
      moteurs: { indexnow: "non_tente", bing: "non_tente" },
      annonceEteinte: true,
      avis: [],
      adresseCorrigee: false,
      planDuSite: expect.any(Boolean),
    });
    expect(m.envoyerPageEnLigne).toHaveBeenCalledTimes(1);
    const arg = m.envoyerPageEnLigne.mock.calls[0]![0];
    expect(arg).toMatchObject({
      apporteurId: "app-1",
      memberId: ID,
      destinataire: "camille@exemple.invalid",
      prenom: "Camille",
      slug: "camille-lyon",
      modifieeSurLeFond: true,
      informationDemandes: "aucune",
    });
    const data = m.tm.updateMany.mock.calls[0]![0].data as { validatedAt: Date };
    expect(arg.validatedAt).toEqual(data.validatedAt);
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["chiffré", "enc:Camille", "Camille"],
    ["illisible", "corrompu", ""],
  ])("prénom %s : la charge ne porte jamais le chiffré", async (_cas, prenom, attendu) => {
    m.maPageV2.mockResolvedValue(true);
    m.tm.findUnique.mockResolvedValue(apporteur());
    m.dossier.findUnique.mockResolvedValue({ prenom, email: "enc:camille@exemple.invalid" });
    expect(await publierCollaborateur(ID)).toMatchObject({
      ok: true,
      lienRetrait: "email_page_en_ligne",
    });
    expect(m.envoyerPageEnLigne.mock.calls[0]![0].prenom).toBe(attendu);
  });

  it("equipe.ma_page_v2 éteint : l'ancien e-mail par remettreLienRetrait, aucun envoi du gabarit v2", async () => {
    m.maPageV2.mockResolvedValue(false);
    m.tm.findUnique.mockResolvedValue(apporteur());
    await publierCollaborateur(ID);
    expect(m.envoyerPageEnLigne).not.toHaveBeenCalled();
  });

  it("fiche sans dossier d'apporteur : aucun e-mail v2, même allumé", async () => {
    m.maPageV2.mockResolvedValue(true);
    m.tm.findUnique.mockResolvedValue(
      existant({
        status: "a_valider",
        publicationConsentAt: new Date(),
        consentSource: "questionnaire",
      }),
    );
    await publierCollaborateur(ID);
    expect(m.envoyerPageEnLigne).not.toHaveBeenCalled();
  });

  it("publication refusée : aucun e-mail", async () => {
    m.maPageV2.mockResolvedValue(true);
    m.tm.findUnique.mockResolvedValue(existant({ apporteurReseauId: "app-1" }));
    expect((await publierCollaborateur(ID)).ok).toBe(false);
    expect(m.envoyerPageEnLigne).not.toHaveBeenCalled();
  });

  it.each(["indisponible", "retenu", "fiche-retiree"] as const)(
    "résultat « %s » : page en ligne, e-mail non mis en file",
    async (resultat) => {
      m.maPageV2.mockResolvedValue(true);
      m.envoyerPageEnLigne.mockResolvedValue(resultat);
      m.tm.findUnique.mockResolvedValue(apporteur());
      const r = await publierCollaborateur(ID);
      expect(r).toMatchObject({ ok: true, lienRetrait: "email_page_en_ligne_echec" });
    },
  );

  it("résultat « en-validation » : e-mail accepté", async () => {
    m.maPageV2.mockResolvedValue(true);
    m.envoyerPageEnLigne.mockResolvedValue("en-validation");
    m.tm.findUnique.mockResolvedValue(apporteur());
    expect(await publierCollaborateur(ID)).toMatchObject({ lienRetrait: "email_page_en_ligne" });
  });

  it("dossier sans adresse lisible : page en ligne, e-mail non mis en file", async () => {
    m.maPageV2.mockResolvedValue(true);
    m.dossier.findUnique.mockResolvedValue(null);
    m.tm.findUnique.mockResolvedValue(apporteur());
    const r = await publierCollaborateur(ID);
    expect(r).toMatchObject({ ok: true, lienRetrait: "email_page_en_ligne_echec" });
    expect(m.envoyerPageEnLigne).not.toHaveBeenCalled();
  });
});

describe("publier / dépublier", () => {
  it("refuse de publier sans accord de publication", async () => {
    m.tm.findUnique.mockResolvedValue(existant());
    const r = await publierCollaborateur(ID);
    expect(r.ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.ev.create).not.toHaveBeenCalled();
  });

  it("refuse un id invalide et une fiche absente", async () => {
    expect((await publierCollaborateur("abc")).ok).toBe(false);
    m.tm.findUnique.mockResolvedValue(null);
    expect((await publierCollaborateur(ID)).ok).toBe(false);
  });

  it("refuse si la note de preuve console manque", async () => {
    m.tm.findUnique.mockResolvedValue(
      existant({ publicationConsentAt: new Date(), consentSource: "console", consentNote: "" }),
    );
    expect((await publierCollaborateur(ID)).ok).toBe(false);
  });

  it("publie : statut, validation par l'admin, journal, revalidation fiche + hub", async () => {
    m.tm.findUnique.mockResolvedValue(
      existant({
        status: "a_valider",
        publicationConsentAt: new Date(),
        consentSource: "questionnaire",
      }),
    );
    const r = await publierCollaborateur(ID);
    expect(r).toEqual({
      ok: true,
      slug: "julie",
      lienRetrait: "sans_email",
      moteurs: { indexnow: "non_tente", bing: "non_tente" },
      annonceEteinte: true,
      avis: [],
      adresseCorrigee: false,
      planDuSite: expect.any(Boolean),
    });
    expect(m.tm.updateMany.mock.calls[0]![0]).toMatchObject({
      where: { id: ID, status: "a_valider" },
      data: { status: "publie", validatedByAdminId: ADMIN, withdrawnAt: null },
    });
    expect(m.ev.create.mock.calls[0]![0].data).toMatchObject({
      action: "publication",
      actor: ADMIN,
    });
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/equipe");
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/equipe/julie");
  });

  it("une fiche retirée exige un NOUVEL accord de publication", async () => {
    const retrait = new Date("2026-11-20T10:00:00Z");
    m.tm.findUnique.mockResolvedValue(
      existant({
        status: "retire",
        withdrawnAt: retrait,
        publicationConsentAt: new Date("2026-11-01T10:00:00Z"),
        consentSource: "questionnaire",
      }),
    );
    expect((await publierCollaborateur(ID)).ok).toBe(false);
    m.tm.findUnique.mockResolvedValue(
      existant({
        status: "retire",
        withdrawnAt: retrait,
        publicationConsentAt: new Date("2026-11-21T10:00:00Z"),
        consentSource: "questionnaire",
      }),
    );
    expect((await publierCollaborateur(ID)).ok).toBe(true);
  });

  it("ne publie pas deux fois ; refuse si la fiche a changé entre-temps", async () => {
    m.tm.findUnique.mockResolvedValue(
      existant({ status: "publie", publicationConsentAt: new Date() }),
    );
    expect((await publierCollaborateur(ID)).ok).toBe(false);
    m.tm.findUnique.mockResolvedValue(
      existant({ publicationConsentAt: new Date(), consentSource: "questionnaire" }),
    );
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    expect((await publierCollaborateur(ID)).ok).toBe(false);
    expect(m.ev.create).not.toHaveBeenCalled();
  });

  it("dépublie : statut retiré, journal, revalidation immédiate", async () => {
    m.tm.findUnique.mockResolvedValue({ id: ID, slug: "julie", status: "publie" });
    const r = await depublierCollaborateur(ID);
    expect(r.ok).toBe(true);
    expect(m.tm.updateMany.mock.calls[0]![0]).toMatchObject({
      where: { id: ID, status: "publie" },
      data: { status: "retire", withdrawnBy: "admin" },
    });
    expect(m.ev.create.mock.calls[0]![0].data.action).toBe("depublication");
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/equipe/julie");
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/equipe");
  });

  it("page d'un apporteur dépubliée : alerte interne à Williams, jamais d'e-mail à la personne", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "julie",
      status: "publie",
      apporteurReseauId: "app-1",
    });
    await depublierCollaborateur(ID);
    expect(m.alerte).toHaveBeenCalledWith(
      expect.objectContaining({ code: "apporteur_page_depubliee", cibleId: "app-1" }),
    );
    // Rien n'est envoyé à la personne.
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it("L-REG : la dépublication purge aussi la région et la ville, la ville masquée seulement comme grande ville de la région (G9)", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "julie",
      status: "publie",
      citySlug: "rennes",
      departmentCode: "35",
      afficherVille: true,
    });
    await depublierCollaborateur(ID);
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/implantations/bretagne");
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/implantations/bretagne/rennes");
    m.revalidatePath.mockClear();
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "julie",
      status: "publie",
      citySlug: "rennes",
      departmentCode: "35",
      afficherVille: false,
    });
    await depublierCollaborateur(ID);
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/implantations/bretagne");
    // G9 : Rennes est une grande ville de Bretagne, donc purgée ; une petite ville masquée ne l'est jamais.
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/implantations/bretagne/rennes");
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/implantations/bretagne/brest");
    expect(m.revalidatePath).not.toHaveBeenCalledWith("/fr/implantations/bretagne/vannes");
  });

  it("D9 : la dépublication note l'empreinte de l'adresse dans la transaction, puis prévient les moteurs", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "julie",
      status: "publie",
      publishedAt: new Date("2026-11-01"),
    });
    await depublierCollaborateur(ID);
    expect(m.red.createMany).toHaveBeenCalledTimes(1);
    const arg = m.red.createMany.mock.calls[0]![0];
    expect(arg.data[0].empreinte).toMatch(/^[0-9a-f]{64}$/);
    expect(arg.data[0].motif).toBe("retrait");
    expect(JSON.stringify(arg)).not.toContain("julie");
    // B3 : le retrait passe par signalerRetraitAuxMoteurs (indépendant de l'interrupteur), plus par signalerFicheAuxMoteurs.
    expect(m.signalerRetrait).toHaveBeenCalledWith("julie", expect.any(Array));
    expect(m.signaler).not.toHaveBeenCalled();
  });

  it("D9 : page provisoire mise en ligne → empreinte notée", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "julie",
      status: "publie",
      publishedAt: null,
      provisoireEnLigneAt: new Date("2026-12-10"),
    });
    await depublierCollaborateur(ID);
    expect(m.red.createMany).toHaveBeenCalledTimes(1);
  });

  it("D9 : fiche jamais publiée ou retrait refusé → aucune empreinte", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "julie",
      status: "publie",
      publishedAt: null,
    });
    await depublierCollaborateur(ID);
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "julie",
      status: "publie",
      publishedAt: new Date(),
    });
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    await depublierCollaborateur(ID);
    expect(m.red.createMany).not.toHaveBeenCalled();
  });

  it("ne dépublie pas une fiche qui n'est pas publiée", async () => {
    m.tm.findUnique.mockResolvedValue({ id: ID, slug: "julie", status: "brouillon" });
    expect((await depublierCollaborateur(ID)).ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
});

describe("renvoyer le lien de retrait", () => {
  it("refuse sans rôle administrateur", async () => {
    connecte(null);
    expect((await renvoyerLienRetraitCollaborateur(ID)).ok).toBe(false);
  });

  it("identifiant invalide refusé", async () => {
    expect((await renvoyerLienRetraitCollaborateur("../../etc")).ok).toBe(false);
  });

  it("raison « introuvable » correctement remontée", async () => {
    m.tm.findUnique.mockResolvedValue(null);
    const r = await renvoyerLienRetraitCollaborateur(ID);
    expect(r).toEqual({
      ok: false,
      erreur: "Fiche introuvable : impossible de renvoyer le lien de retrait.",
    });
  });

  it("sans adresse : message distinct, pas d'envoi", async () => {
    m.tm.findUnique.mockResolvedValue(existant({ status: "publie" }));
    const r = await renvoyerLienRetraitCollaborateur(ID);
    expect(r).toEqual({
      ok: false,
      erreur: "Aucune adresse e-mail sur cette fiche : le lien de retrait ne peut pas être envoyé.",
    });
    expect(m.sendEmail).not.toHaveBeenCalled();
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ["retirée", "retire"],
    ["brouillon", "brouillon"],
    ["à valider", "a_valider"],
  ])("fiche %s : refus sans envoi ni écriture du jeton", async (_nom, status) => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      firstName: "Julie",
      status,
      erasureRequestedAt: null,
      contactEmailEnc: "julie@example.org",
    });
    const r = await renvoyerLienRetraitCollaborateur(ID);
    expect(r).toEqual({ ok: false, erreur: "Fiche non publiée : aucun lien à renvoyer." });
    expect(m.sendEmail).not.toHaveBeenCalled();
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.tm.update).not.toHaveBeenCalled();
  });

  it("fiche en cours d'effacement : refus sans envoi ni écriture du jeton", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      firstName: "Julie",
      status: "publie",
      erasureRequestedAt: new Date(),
      contactEmailEnc: "julie@example.org",
    });
    const r = await renvoyerLienRetraitCollaborateur(ID);
    expect(r).toEqual({ ok: false, erreur: "Fiche non publiée : aucun lien à renvoyer." });
    expect(m.sendEmail).not.toHaveBeenCalled();
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("renvoi réussi : e-mail mis en file, jeton posé seulement par le worker", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      firstName: "Julie",
      status: "publie",
      erasureRequestedAt: null,
      contactEmailEnc: "julie@example.org",
      withdrawTokenHash: null,
    });
    m.tm.findFirst.mockResolvedValue({ id: ID });
    const r = await renvoyerLienRetraitCollaborateur(ID);
    expect(r).toEqual({ ok: true });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.sendEmail).toHaveBeenCalledTimes(1);
    expect(m.sendEmail.mock.calls[0]![1]).toBe("julie@example.org");
    expect(m.sendEmail.mock.calls[0]![3].jetonHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("échec d'enfilage au renvoi : l'ancien jeton reste en base", async () => {
    const ANCIEN = "a".repeat(64);
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      firstName: "Julie",
      status: "publie",
      erasureRequestedAt: null,
      contactEmailEnc: "julie@example.org",
      withdrawTokenHash: ANCIEN,
    });
    m.sendEmail.mockResolvedValue({ enqueued: false });
    m.tm.findFirst.mockResolvedValue({ id: ID });
    const r = await renvoyerLienRetraitCollaborateur(ID);
    expect(r).toEqual({
      ok: false,
      erreur:
        "L'e-mail contenant le lien de retrait n'est pas parti : vérifiez l'adresse de la fiche puis réessayez.",
    });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
});

describe("basculerPointCarte", () => {
  it("refuse sans lieu, accepte avec, journalise, revalide si publié", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "julie",
      status: "publie",
      latitude: null,
      longitude: null,
      updatedAt: new Date(VERSION),
    });
    expect((await basculerPointCarte(ID, true, VERSION)).ok).toBe(false);
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "julie",
      status: "publie",
      latitude: 45.9,
      longitude: 6.1,
      updatedAt: new Date(VERSION),
    });
    expect((await basculerPointCarte(ID, true, VERSION)).ok).toBe(true);
    expect(m.tm.updateMany).toHaveBeenCalledWith({
      where: { id: ID, updatedAt: expect.anything() },
      data: { showOnMap: true },
    });
    expect(m.ev.create.mock.calls[0]![0].data.action).toBe("carte_activee");
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/equipe");
  });

  it("autorise de désactiver sans lieu ; refuse une valeur non booléenne ou un id invalide", async () => {
    m.tm.findUnique.mockResolvedValue({
      id: ID,
      slug: "julie",
      status: "brouillon",
      latitude: null,
      longitude: null,
      updatedAt: new Date(VERSION),
    });
    expect((await basculerPointCarte(ID, false, VERSION)).ok).toBe(true);
    expect(m.revalidatePath).not.toHaveBeenCalled();
    expect((await basculerPointCarte(ID, "oui", VERSION)).ok).toBe(false);
    expect((await basculerPointCarte("x", true, VERSION)).ok).toBe(false);
  });
});

describe("choisirAccordCollaborateur", () => {
  const J = "1a2b3c4d" + "e".repeat(24);
  const ligne = (over: Record<string, unknown> = {}) =>
    existant({
      category: "apporteur",
      photoUrl256: `/api/equipe/photo/${J}/256`,
      categoryAnswers: {
        commun: { presenteeComme: "collaborateur", inconnue: "gardée" },
        categorie: { q1: "réponse" },
        horsSchema: [1, 2],
      },
      ...over,
    });
  const ecrit = () => m.tm.updateMany.mock.calls[0]![0].data;

  it("écrit seulement `presenteeComme` ; les autres réponses restent identiques", async () => {
    m.tm.findUnique.mockResolvedValue(ligne());
    expect((await choisirAccordCollaborateur(ID, "collaboratrice", VERSION)).ok).toBe(true);
    expect(m.tm.updateMany).toHaveBeenCalledWith({
      where: { id: ID, updatedAt: expect.anything() },
      data: expect.anything(),
    });
    expect(ecrit()).toEqual({
      categoryAnswers: {
        commun: { presenteeComme: "collaboratrice", inconnue: "gardée" },
        categorie: { q1: "réponse" },
        horsSchema: [1, 2],
      },
    });
    expect(m.ev.create.mock.calls[0]![0].data).toMatchObject({
      memberId: ID,
      action: "accord_choisi",
      actor: ADMIN,
    });
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it.each([[null], ["texte"], [[1]], [42]])(
    "réponses nulles ou non-objet (%j) : objet minimal",
    async (categoryAnswers) => {
      m.tm.findUnique.mockResolvedValue(ligne({ categoryAnswers }));
      expect((await choisirAccordCollaborateur(ID, "collaborateur", VERSION)).ok).toBe(true);
      expect(ecrit()).toEqual({
        categoryAnswers: { commun: { presenteeComme: "collaborateur" } },
      });
    },
  );

  it("fiche en ligne : revalide la fiche, le hub, l'image de partage et les photos à l'ancien mot", async () => {
    m.tm.findUnique.mockResolvedValue(ligne({ status: "publie" }));
    await choisirAccordCollaborateur(ID, "collaboratrice", VERSION);
    const chemins = m.revalidatePath.mock.calls.map((c) => c[0]);
    expect(chemins).toEqual(
      expect.arrayContaining([
        "/fr/equipe/julie",
        "/fr/equipe",
        "/fr/equipe/developpeurs",
        "/api/og/equipe/julie",
        "/equipe/photo/julie-collaborateur-axion-ia-1a2b3c4d-1024.webp",
        "/equipe/photo/julie-collaborateur-axion-ia-1a2b3c4d-l2-640.avif",
      ]),
    );
  });

  it("page provisoire en ligne : mêmes chemins qu'une fiche publiée", async () => {
    m.tm.findUnique.mockResolvedValue(ligne({ status: "publie" }));
    await choisirAccordCollaborateur(ID, "collaboratrice", VERSION);
    const publiee = m.revalidatePath.mock.calls.map((c) => c[0]);
    m.revalidatePath.mockClear();
    m.tm.findUnique.mockResolvedValue(
      ligne({ status: "provisoire", provisoireEnLigneAt: new Date("2026-12-10") }),
    );
    await choisirAccordCollaborateur(ID, "collaboratrice", VERSION);
    expect(publiee).toContain("/fr/equipe/julie");
    expect(m.revalidatePath.mock.calls.map((c) => c[0])).toEqual(publiee);
  });

  it("ni publiée ni provisoire : aucun rafraîchissement", async () => {
    m.tm.findUnique.mockResolvedValue(ligne({ status: "provisoire", provisoireEnLigneAt: null }));
    expect((await choisirAccordCollaborateur(ID, "collaboratrice", VERSION)).ok).toBe(true);
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it.each([["neutre"], ["Collaboratrice"], [""], [null], [true]])(
    "valeur %j refusée, rien n'est écrit",
    async (choix) => {
      m.tm.findUnique.mockResolvedValue(ligne());
      expect((await choisirAccordCollaborateur(ID, choix, VERSION)).ok).toBe(false);
      expect(m.tm.updateMany).not.toHaveBeenCalled();
    },
  );

  it("refuse : id invalide, version périmée, écriture concurrente, effacement demandé, autre catégorie", async () => {
    m.tm.findUnique.mockResolvedValue(ligne());
    expect((await choisirAccordCollaborateur("x", "collaborateur", VERSION)).ok).toBe(false);
    const perime = await choisirAccordCollaborateur(
      ID,
      "collaborateur",
      "2026-10-01T00:00:00.000Z",
    );
    expect(perime).toMatchObject({ ok: false, erreur: expect.stringContaining("rechargez") });
    m.tm.findUnique.mockResolvedValue(ligne({ erasureRequestedAt: new Date() }));
    expect((await choisirAccordCollaborateur(ID, "collaborateur", VERSION)).ok).toBe(false);
    m.tm.findUnique.mockResolvedValue(ligne({ category: "developpeur" }));
    const autre = await choisirAccordCollaborateur(ID, "collaborateur", VERSION);
    expect(autre).toMatchObject({ ok: false, erreur: expect.stringContaining("collaborateurs") });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    m.tm.findUnique.mockResolvedValue(ligne());
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    expect((await choisirAccordCollaborateur(ID, "collaborateur", VERSION)).ok).toBe(false);
    expect(m.ev.create).not.toHaveBeenCalled();
  });
});

describe("rechercherLieux", () => {
  it("renvoie vide sous 2 caractères sans interroger la base", async () => {
    expect(await rechercherLieux("a")).toEqual({ ok: true, lieux: [] });
    expect(m.city.findMany).not.toHaveBeenCalled();
  });
  it("renvoie villes puis départements", async () => {
    m.city.findMany.mockResolvedValue([{ slug: "annecy", name: "Annecy", departmentCode: "74" }]);
    m.city.groupBy.mockResolvedValue([{ departmentCode: "74", departmentName: "Haute-Savoie" }]);
    const r = await rechercherLieux("An");
    expect(r).toMatchObject({ ok: true });
    if (r.ok) expect(r.lieux.map((l) => l.type)).toEqual(["ville", "departement"]);
  });
});

describe("F2 : double contrôle des adresses de hub et purge du hub de l'ancien type", () => {
  it("création : l'adresse d'un type créé en console est refusée (garde slugEstUnHub)", async () => {
    m.typeHub.findFirst.mockImplementation(async ({ where }: { where: { hubSlug?: string } }) =>
      where.hubSlug === "comptables" ? { slug: "comptable" } : null,
    );
    const r = await creerCollaborateur(fiche({ slug: "comptables" }));
    expect(r.ok).toBe(false);
    expect(m.tm.create).not.toHaveBeenCalled();
  });

  it("modification : changer l'adresse d'une fiche vers celle d'un hub est refusé", async () => {
    m.tm.findUnique.mockResolvedValue(existant());
    m.typeHub.findFirst.mockImplementation(async ({ where }: { where: { hubSlug?: string } }) =>
      where.hubSlug === "comptables" ? { slug: "comptable" } : null,
    );
    const r = await modifierCollaborateur(ID, fiche({ slug: "comptables" }), VERSION);
    expect(r.ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it("changement de catégorie apporteur → développeur : les DEUX hubs sont purgés", async () => {
    m.tm.findUnique.mockResolvedValue(
      existant({
        category: "apporteur",
        status: "publie",
        publishedAt: new Date(),
        publicationConsentAt: new Date(),
      }),
    );
    const r = await modifierCollaborateur(
      ID,
      fiche({ category: "developpeur", consentPublication: true }),
      VERSION,
    );
    expect(r.ok).toBe(true);
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/equipe/mise-en-relation");
    expect(m.revalidatePath).toHaveBeenCalledWith("/fr/equipe/developpeurs");
  });
});

describe("G7 : modifierCollaborateur suit la case « Afficher ma ville »", () => {
  const annecy = {
    slug: "annecy",
    name: "Annecy",
    departmentCode: "74",
    departmentName: "Haute-Savoie",
    latitude: 45.89923,
    longitude: 6.12944,
  };
  const apporteur = (afficherVille: boolean) =>
    existant({
      category: "apporteur",
      afficherVille,
      firstName: "Julie",
      slug: "julie-haute-savoie",
      citySlug: "annecy",
      departmentCode: "74",
      locationLabel: "Annecy (74)",
      publicationConsentAt: new Date(),
    });
  beforeEach(() => {
    m.city.findUnique.mockResolvedValue(annecy);
    m.city.findMany.mockResolvedValue([
      { departmentName: "Haute-Savoie", latitude: 46.0, longitude: 6.0 },
      { departmentName: "Haute-Savoie", latitude: 46.2, longitude: 6.4 },
    ]);
  });

  it("apporteur sans la case : position enregistrée = centre du département, jamais la ville", async () => {
    m.tm.findUnique.mockResolvedValue(apporteur(false));
    const r = await modifierCollaborateur(
      ID,
      fiche({
        category: "apporteur",
        firstName: "Julie",
        citySlug: "annecy",
        consentPublication: true,
      }),
      VERSION,
    );
    expect(r.ok).toBe(true);
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data.latitude).toBe(46.1);
    expect(data.longitude).toBe(6.2);
  });

  it("apporteur qui a coché la case : la position réelle de la ville est rétablie", async () => {
    m.tm.findUnique.mockResolvedValue(apporteur(true));
    const r = await modifierCollaborateur(
      ID,
      fiche({
        category: "apporteur",
        firstName: "Julie",
        citySlug: "annecy",
        consentPublication: true,
      }),
      VERSION,
    );
    expect(r.ok).toBe(true);
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data.latitude).toBe(45.9);
    expect(data.longitude).toBe(6.13);
  });
});

describe("AU27 A3 : enregistrer une fiche en ligne passe par les protections de la publication", () => {
  const telephone = "Appelez-moi au 06 12 34 56 78";
  const enLigne = () =>
    existant({ status: "publie", publicationConsentAt: new Date(), updatedAt: new Date(VERSION) });
  /** Les textes du dossier tels qu'ils sont APRÈS l'écriture de ce formulaire. */
  const apresEcriture = (textesPage: string[]) =>
    m.tm.updateMany.mockImplementation(async () => {
      m.textes.textesPage = textesPage;
      return { count: 1 };
    });
  beforeEach(() => {
    connecte("admin");
    m.textes.textesPage = [];
    apresEcriture([telephone]);
    return () => {
      m.textes.textesPage = [];
    };
  });

  it("fiche en ligne : refus, le message dit quoi corriger, rien n'est journalisé ni revalidé", async () => {
    m.tm.findUnique.mockResolvedValue(
      existant({
        status: "publie",
        publicationConsentAt: new Date(),
        updatedAt: new Date(VERSION),
      }),
    );
    const r = await modifierCollaborateur(ID, fiche({ consentPublication: true }), VERSION);
    expect(r).toEqual({
      ok: false,
      erreur:
        "Rien n'a été enregistré. Un numéro SIREN, un e-mail ou un téléphone apparaît dans le champ « Texte de la page » : retirez-le, puis enregistrez.",
    });
    expect(m.ev.create).not.toHaveBeenCalled();
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it("fiche hors ligne : enregistrée librement", async () => {
    m.tm.findUnique.mockResolvedValue(existant({ updatedAt: new Date(VERSION) }));
    const r = await modifierCollaborateur(ID, fiche(), VERSION);
    expect(r.ok).toBe(true);
  });

  it("numéro déjà en place, non modifié par ce formulaire : l'enregistrement passe", async () => {
    m.textes.textesPage = [telephone];
    m.tm.findUnique.mockResolvedValue(enLigne());
    const r = await modifierCollaborateur(ID, fiche({ consentPublication: true }), VERSION);
    expect(r.ok).toBe(true);
    expect(m.ev.create).toHaveBeenCalled();
  });

  it("numéro ajouté alors qu'un autre est déjà en place : refusé", async () => {
    m.textes.textesPage = [telephone];
    apresEcriture([telephone, "Écrivez à jean@exemple.invalid"]);
    m.tm.findUnique.mockResolvedValue(enLigne());
    const r = await modifierCollaborateur(ID, fiche({ consentPublication: true }), VERSION);
    expect(r.ok).toBe(false);
    expect(m.ev.create).not.toHaveBeenCalled();
  });
});
