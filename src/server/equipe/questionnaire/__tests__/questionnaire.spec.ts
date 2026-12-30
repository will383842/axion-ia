/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  inv: { findUnique: vi.fn(), updateMany: vi.fn() },
  tm: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  sub: { create: vi.fn() },
  ev: { create: vi.fn() },
  ce: { createMany: vi.fn() },
  city: { findMany: vi.fn() },
  geo: { findMany: vi.fn() },
  ap: { findUnique: vi.fn() },
  rate: vi.fn(),
  turnstile: vi.fn(),
  photo: vi.fn(),
  retirer: vi.fn(),
  traiter: vi.fn(),
  alerte: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamQuestionnaireInvite: m.inv,
    teamMember: m.tm,
    teamQuestionnaireSubmission: m.sub,
    teamMemberEvent: m.ev,
    consentEvent: m.ce,
    city: m.city,
    communeGeo: m.geo,
    $queryRaw: fauxQueryRaw,
    authorProfile: m.ap,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterPageEquipeAttendRelecture: m.alerte,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: m.turnstile }));
vi.mock("../../photo-collaborateur", () => ({
  deposerPhotoCollaborateur: m.photo,
  retirerPhotoCollaborateur: m.retirer,
  traiterPhoto: m.traiter,
}));

import { fauxQueryRaw, lieux, reinitialiserLieux } from "./faux-sql-lieux";
import { genererJetonQuestionnaire, hacherJetonQuestionnaire } from "../jeton";
import {
  lireInvitation,
  premierSlugLibre,
  resoudreLieu,
  soumettreQuestionnaire,
} from "../questionnaire";

const TX = { city: m.city, communeGeo: m.geo, $queryRaw: fauxQueryRaw } as never;
const JETON = genererJetonQuestionnaire();
const HASH = hacherJetonQuestionnaire(JETON);
const INVITE_ID = "22222222-2222-4222-8222-222222222222";
const dans = (ms: number) => new Date(Date.now() + ms);

const invite = (over: Record<string, unknown> = {}) => ({
  id: INVITE_ID,
  memberId: null,
  category: "apporteur",
  questionnaireVersion: "v1",
  tokenHash: HASH,
  emailHash: null,
  expiresAt: dans(86_400_000),
  firstOpenedAt: null,
  usedAt: null,
  revokedAt: null,
  ...over,
});

const longue = "a".repeat(320);
function reponse(over: Record<string, unknown> = {}) {
  return {
    commun: {
      prenom: "Julie",
      lieu: "Annecy",
      intitule: "Je présente Axion IA aux dirigeants",
      presentation: longue,
      apport: "Je mets en relation les dirigeants.",
      langues: ["français"],
      souhaitCarte: true,
    },
    categorie: {
      metier_precedent: "Comptable pendant dix ans",
      entreprises_connues: "PME du bâtiment",
      pourquoi_axion: "Parce que c'est utile",
      premier_echange: "Un café, puis un appel",
      promesse: "Une mise en relation",
    },
    consentements: { publication: true, photo: false, linkedin: false },
    ...over,
  };
}
const entree = (over: Record<string, unknown> = {}) => ({
  jeton: JETON,
  reponse: reponse(),
  attestation: true,
  photo: null,
  ip: "203.0.113.9",
  userAgent: "test",
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.inv.findUnique.mockResolvedValue(invite());
  m.inv.updateMany.mockResolvedValue({ count: 1 });
  m.rate.mockResolvedValue({ allowed: true, count: 1, remaining: 4, resetAt: 0, panne: false });
  m.turnstile.mockResolvedValue(true);
  m.tm.findUnique.mockResolvedValue(null);
  m.tm.findFirst.mockResolvedValue(null);
  m.tm.create.mockResolvedValue({
    id: "33333333-3333-4333-8333-333333333333",
    slug: "julie-annecy",
  });
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.sub.create.mockResolvedValue({});
  m.ev.create.mockResolvedValue({});
  m.ce.createMany.mockResolvedValue({ count: 3 });
  m.ap.findUnique.mockResolvedValue(null);
  m.city.findMany.mockResolvedValue([]);
  m.geo.findMany.mockResolvedValue([]);
  reinitialiserLieux();
  fauxQueryRaw.mockClear();
  m.traiter.mockResolvedValue({ ok: true });
  m.photo.mockResolvedValue({ ok: true, slug: "julie-annecy" });
  m.retirer.mockResolvedValue({ ok: true, slug: "julie" });
  m.alerte.mockResolvedValue("envoyee");
});

describe("lireInvitation : message neutre identique", () => {
  it("cherche par le hash du jeton, jamais par le jeton", async () => {
    const r = await lireInvitation(JETON);
    expect(r.etat).toBe("ok");
    expect(m.inv.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash: HASH } }),
    );
  });
  it("note la première ouverture", async () => {
    await lireInvitation(JETON);
    expect(m.inv.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: INVITE_ID, firstOpenedAt: null } }),
    );
  });
  it.each([
    ["inconnue", null],
    ["expirée", invite({ expiresAt: dans(-1000) })],
    ["révoquée", invite({ revokedAt: new Date() })],
    ["déjà utilisée", invite({ usedAt: new Date() })],
  ])("invitation %s : même réponse neutre", async (_n, valeur) => {
    m.inv.findUnique.mockResolvedValue(valeur);
    expect(await lireInvitation(JETON)).toEqual({ etat: "neutre" });
  });
  it("un jeton mal formé ne touche pas la base", async () => {
    expect(await lireInvitation("../../etc")).toEqual({ etat: "neutre" });
    expect(m.inv.findUnique).not.toHaveBeenCalled();
  });
});

describe("premierSlugLibre", () => {
  it("homonyme au même endroit : marie-lyon pris → marie-lyon-2", async () => {
    const tx = {
      teamMember: {
        findFirst: vi.fn(async ({ where }: { where: { OR: { slug?: string }[] } }) =>
          where.OR[0]!.slug === "marie-lyon" ? { id: "x" } : null,
        ),
      },
      authorProfile: { findUnique: vi.fn(async () => null) },
      teamMemberRedirection: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    expect(await premierSlugLibre(tx as never, "marie-lyon")).toBe("marie-lyon-2");
  });

  it("D9 : une adresse retirée (empreinte présente) n'est jamais redonnée", async () => {
    process.env["PII_EMPREINTE_SECRET"] = "secret-de-test-redirections";
    const empreintes: string[] = [];
    const tx = {
      teamMember: { findFirst: vi.fn(async () => null) },
      authorProfile: { findUnique: vi.fn(async () => null) },
      teamMemberRedirection: {
        // la première adresse proposée est « retirée », la suivante est libre
        findUnique: vi.fn(async ({ where }: { where: { empreinte: string } }) => {
          empreintes.push(where.empreinte);
          return empreintes.length === 1 ? { id: "r1" } : null;
        }),
      },
    };
    expect(await premierSlugLibre(tx as never, "marie-lyon")).toBe("marie-lyon-2");
    delete process.env["PII_EMPREINTE_SECRET"];
  });
});

describe("premierSlugLibre : F2, adresse d'un hub par type", () => {
  it("saute l'adresse d'un type créé en console (marie-lyon est un hub → marie-lyon-2)", async () => {
    const tx = {
      teamMember: { findFirst: vi.fn(async () => null) },
      authorProfile: { findUnique: vi.fn(async () => null) },
      teamMemberRedirection: { findUnique: vi.fn().mockResolvedValue(null) },
      teamMemberType: {
        findFirst: vi.fn(async ({ where }: { where: { hubSlug: string } }) =>
          where.hubSlug === "marie-lyon" ? { slug: "comptable" } : null,
        ),
      },
    };
    expect(await premierSlugLibre(tx as never, "marie-lyon")).toBe("marie-lyon-2");
  });
});

describe("soumettreQuestionnaire", () => {
  it("envoi appliqué : l'alerte « page à relire » part une fois, avec le prénom seul", async () => {
    const r = await soumettreQuestionnaire(entree());
    expect(r.ok).toBe(true);
    expect(m.alerte).toHaveBeenCalledTimes(1);
    expect(m.alerte).toHaveBeenCalledWith({
      memberId: "33333333-3333-4333-8333-333333333333",
      prenom: "Julie",
      nom: "",
    });
  });

  it("crée la fiche À VALIDER, jamais publiée, avec soumission, consentements et attestation", async () => {
    const r = await soumettreQuestionnaire(entree());
    expect(r.ok).toBe(true);
    const data = m.tm.create.mock.calls[0]![0].data;
    expect(data.status).toBe("a_valider");
    expect(data.publishedAt).toBeUndefined();
    expect(data.showOnMap).toBeFalsy();
    expect(data.firstName).toBe("Julie");
    expect(data.publicationConsentVersion).toBe("team-publication-v1");
    expect(m.sub.create).toHaveBeenCalledTimes(1);
    const evenements = m.ce.createMany.mock.calls[0]![0].data as Array<{
      formRef: string;
      consentVersion: string;
    }>;
    expect(evenements.map((e) => e.formRef).sort()).toEqual([
      "team-profile-attestation",
      "team-profile-publication",
    ]);
    expect(evenements.find((e) => e.formRef === "team-profile-attestation")!.consentVersion).toBe(
      "team-attestation-v1",
    );
  });
  it("lieu ambigu : categoryAnswers.lieu.departementAPreciser est écrit ; lieu clair : absent", async () => {
    lieux.communes = [
      { nom: "Saint-Pierre", departement: "15", latitude: 1, longitude: 1 },
      { nom: "Saint-Pierre", departement: "67", latitude: 2, longitude: 2 },
    ];
    await soumettreQuestionnaire(
      entree({ reponse: reponse({ commun: { ...reponse().commun, lieu: "Saint-Pierre" } }) }),
    );
    const ambigu = m.tm.create.mock.calls[0]![0].data;
    expect(ambigu.categoryAnswers.lieu).toEqual({ departementAPreciser: true });
    expect(ambigu.departmentCode).toBeNull();
    expect(ambigu).not.toHaveProperty("departementAPreciser");
    m.tm.create.mockClear();
    lieux.communes = [];
    lieux.villes = [
      { slug: "annecy", name: "Annecy", departmentCode: "74", latitude: 45.9, longitude: 6.12 },
    ];
    m.city.findMany.mockResolvedValue([{ latitude: 45.9, longitude: 6.12 }]);
    await soumettreQuestionnaire(entree());
    expect(m.tm.create.mock.calls[0]![0].data.categoryAnswers).not.toHaveProperty("lieu");
  });
  it("adresse : ville connue → prénom-département (apporteur) ; département saisi → prénom-département (jamais le numéro)", async () => {
    lieux.villes = [
      { slug: "annecy", name: "Annecy", departmentCode: "74", latitude: 45.9, longitude: 6.12 },
    ];
    m.city.findMany.mockResolvedValueOnce([{ latitude: 45.9, longitude: 6.12 }]);
    // G7 : la ville d'un apporteur reste masquée, donc prénom-département (jamais prénom-ville).
    await soumettreQuestionnaire(entree());
    expect(m.tm.create.mock.calls[0]![0].data.slug).toBe("julie-haute-savoie");
    m.tm.create.mockClear();
    lieux.villes = [];
    // ni ville ni commune « Rhône » : repli sur le nom de département (City.departmentName).
    m.city.findMany.mockResolvedValueOnce([
      { departmentName: "Rhône", departmentCode: "69", latitude: 45.7, longitude: 4.8 },
    ]);
    await soumettreQuestionnaire(
      entree({ reponse: reponse({ commun: { ...reponse().commun, lieu: "Rhône" } }) }),
    );
    expect(m.tm.create.mock.calls[0]![0].data.slug).toBe("julie-rhone");
  });
  it("commune de moins de 5 000 habitants : retrouvée dans CommuneGeo (département, sans slug de ville)", async () => {
    lieux.communes = [{ nom: "Le Pin", departement: "44", latitude: 47.5123, longitude: -1.1987 }];
    const lieu = await resoudreLieu(TX, "Le Pin");
    expect(lieu).toMatchObject({
      citySlug: null,
      departmentCode: "44",
      locationLabel: "Le Pin (44)",
      latitude: 47.51,
      longitude: -1.2,
    });
  });
  it("homonymes (City ou CommuneGeo) : texte libre, département à préciser, rien d'inventé", async () => {
    lieux.communes = [
      { nom: "Saint-Pierre", departement: "15", latitude: 1, longitude: 1 },
      { nom: "Saint-Pierre", departement: "67", latitude: 2, longitude: 2 },
    ];
    const a = await resoudreLieu(TX, "Saint-Pierre");
    expect(a).toMatchObject({
      citySlug: null,
      departmentCode: null,
      locationLabel: "Saint-Pierre",
      departementAPreciser: true,
    });
    lieux.communes = [];
    lieux.villes = [
      { slug: "a", name: "Aigues", departmentCode: "30", latitude: 1, longitude: 1 },
      { slug: "b", name: "Aigues", departmentCode: "11", latitude: 1, longitude: 1 },
    ];
    const b = await resoudreLieu(TX, "Aigues");
    expect(b.departmentCode).toBeNull();
    expect(b.departementAPreciser).toBe(true);
  });
  it("requête brute PARAMÉTRÉE : table, pliage et clé passés en valeurs, jamais concaténés ; une requête par table", async () => {
    await resoudreLieu(TX, "St Etienne");
    expect(fauxQueryRaw).toHaveBeenCalledTimes(2);
    const [villes, communes] = fauxQueryRaw.mock.calls as unknown as Array<
      [TemplateStringsArray, ...unknown[]]
    >;
    expect(villes![0].join("?")).toMatch(/FROM\s+cities/);
    expect(communes![0].join("?")).toMatch(/FROM\s+communes_geo/);
    for (const [sql, de, vers, cle, limite] of [villes!, communes!]) {
      const texte = (sql as TemplateStringsArray).join("?");
      expect(texte).not.toContain("saint etienne");
      expect(texte).toContain("translate(");
      expect(texte).toMatch(/LIMIT\s+\?/);
      expect(texte).toMatch(/ORDER BY/);
      expect(typeof de).toBe("string");
      expect((de as string).length).toBe((vers as string).length);
      expect(cle).toBe("saint etienne");
      expect(limite).toBe(50);
    }
  });
  it("« Saint-Etienne » sans accent retrouve « Saint-Étienne » (et inversement), derrière 450 voisins", async () => {
    lieux.communes = [
      ...Array.from({ length: 450 }, (_, i) => ({
        nom: `Saint-Etienne-de-Lieu-${String(i).padStart(3, "0")}`,
        departement: "01",
        latitude: 1,
        longitude: 1,
      })),
      { nom: "Saint-Étienne", departement: "42", latitude: 45.43, longitude: 4.39 },
    ];
    for (const saisie of ["Saint-Etienne", "saint etienne", "St Etienne", "SAINT-ÉTIENNE"]) {
      const r = await resoudreLieu(TX, saisie);
      expect(r).toMatchObject({ departmentCode: "42", locationLabel: "Saint-Étienne (42)" });
      expect(r.departementAPreciser).toBeUndefined();
    }
    // Une seule requête par table, quel que soit le nombre de voisins.
    expect(fauxQueryRaw).toHaveBeenCalledTimes(8);
  });
  it("les deux écritures dans deux départements (« Saint-Etienne » et « Saint-Étienne ») : département à préciser", async () => {
    lieux.communes = [
      { nom: "Saint-Etienne", departement: "62", latitude: 1, longitude: 1 },
      { nom: "Saint-Étienne", departement: "42", latitude: 2, longitude: 2 },
    ];
    const r = await resoudreLieu(TX, "Saint-Etienne");
    expect(r).toMatchObject({ citySlug: null, departmentCode: null, departementAPreciser: true });
  });
  it("homonyme caché derrière une ligne exacte : tous les homonymes remontent (City + CommuneGeo)", async () => {
    lieux.villes = [
      {
        slug: "saint-etienne",
        name: "Saint-Étienne",
        departmentCode: "42",
        latitude: 1,
        longitude: 1,
      },
    ];
    lieux.communes = [
      { nom: "Saint-Étienne", departement: "42", latitude: 1, longitude: 1 },
      { nom: "Saint-Etienne", departement: "62", latitude: 2, longitude: 2 },
    ];
    const r = await resoudreLieu(TX, "Saint-Étienne");
    expect(r).toMatchObject({ citySlug: null, departmentCode: null, departementAPreciser: true });
  });
  it("accents : « Sainte-Helene » (plusieurs départements) → à préciser ; « Saint-Medard » unique → trouvée", async () => {
    lieux.communes = [
      { nom: "Sainte-Hélène", departement: "33", latitude: 1, longitude: 1 },
      { nom: "Sainte-Hélène", departement: "56", latitude: 1, longitude: 1 },
      { nom: "Saint-Médard-en-Jalles", departement: "33", latitude: 1, longitude: 1 },
      { nom: "Saint-Médard", departement: "32", latitude: 2, longitude: 2 },
    ];
    const h = await resoudreLieu(TX, "Sainte-Helene");
    expect(h).toMatchObject({ departmentCode: null, departementAPreciser: true });
    lieux.communes = lieux.communes.filter((c) => c.departement !== "56");
    const h2 = await resoudreLieu(TX, "Sainte-Helene");
    expect(h2).toMatchObject({ departmentCode: "33", locationLabel: "Sainte-Hélène (33)" });
    const md = await resoudreLieu(TX, "Saint-Medard");
    expect(md).toMatchObject({ departmentCode: "32", locationLabel: "Saint-Médard (32)" });
  });
  it("City ne suffit pas : une autre commune du même nom ailleurs → département à préciser", async () => {
    lieux.villes = [
      {
        slug: "saint-pierre",
        name: "Saint-Pierre",
        departmentCode: "974",
        latitude: 1,
        longitude: 1,
      },
    ];
    lieux.communes = [
      { nom: "Saint-Pierre", departement: "974", latitude: 1, longitude: 1 },
      { nom: "Saint-Pierre", departement: "67", latitude: 2, longitude: 2 },
    ];
    const r = await resoudreLieu(TX, "Saint-Pierre");
    expect(r).toMatchObject({ citySlug: null, departmentCode: null, departementAPreciser: true });
  });
  it("City + même commune dans CommuneGeo (même département) : ville retenue", async () => {
    lieux.villes = [
      { slug: "annecy", name: "Annecy", departmentCode: "74", latitude: 45.9, longitude: 6.12 },
    ];
    lieux.communes = [{ nom: "Annecy", departement: "74", latitude: 45.9, longitude: 6.12 }];
    const r = await resoudreLieu(TX, "annecy");
    expect(r).toMatchObject({ citySlug: "annecy", departmentCode: "74" });
    expect(r.departementAPreciser).toBeUndefined();
  });
  it("accents : « Saint-Etienne » retrouve « Saint-Étienne » ; Corse (2A) et Réunion (974)", async () => {
    lieux.villes = [
      {
        slug: "saint-etienne",
        name: "Saint-Étienne",
        departmentCode: "42",
        latitude: 45.43,
        longitude: 4.39,
      },
      { slug: "ajaccio", name: "Ajaccio", departmentCode: "2A", latitude: 41.9, longitude: 8.7 },
    ];
    lieux.communes = [{ nom: "Cilaos", departement: "974", latitude: -21.1, longitude: 55.47 }];
    expect(await resoudreLieu(TX, "Saint-Etienne")).toMatchObject({
      citySlug: "saint-etienne",
      departmentCode: "42",
    });
    expect(await resoudreLieu(TX, "Ajaccio")).toMatchObject({
      departmentCode: "2A",
      locationLabel: "Ajaccio (2A)",
    });
    expect(await resoudreLieu(TX, "Cilaos")).toMatchObject({
      departmentCode: "974",
      citySlug: null,
    });
  });
  it("accents multiples, majuscules accentuées, apostrophes, œ : la clé pliée tranche", async () => {
    const cas: Array<[string, string, string]> = [
      ["Saint-Remy-les-Chevreuse", "Saint-Rémy-lès-Chevreuse", "78"],
      ["Evian-les-Bains", "Évian-les-Bains", "74"],
      ["Ile-de-Re", "Île-de-Ré", "17"],
      ["Ile de Ré", "Île-de-Ré", "17"],
      ["L'Hay-les-Roses", "L’Haÿ-les-Roses", "94"],
      ["Chateau-Thierry", "Château-Thierry", "02"],
      ["Francheville", "Francheville", "69"],
    ];
    for (const [saisie, nom, dep] of cas) {
      lieux.communes = [{ nom, departement: dep, latitude: 1, longitude: 1 }];
      const r = await resoudreLieu(TX, saisie);
      expect(r).toMatchObject({ departmentCode: dep, locationLabel: `${nom} (${dep})` });
      expect(r.departementAPreciser).toBeUndefined();
    }
  });
  it("arrondissements : « Lyon 3e », « Paris 15 », « Marseille 8ème arrondissement » → la commune", async () => {
    for (const [saisie, nom, dep] of [
      ["Lyon 3e", "Lyon", "69"],
      ["Paris 15", "Paris", "75"],
      ["Marseille 8ème arrondissement", "Marseille", "13"],
    ] as const) {
      lieux.villes = [
        { slug: nom.toLowerCase(), name: nom, departmentCode: dep, latitude: 1, longitude: 1 },
      ];
      const r = await resoudreLieu(TX, saisie);
      expect(r).toMatchObject({ departmentCode: dep, locationLabel: `${nom} (${dep})` });
    }
  });
  it("lieu inconnu : texte libre, ni département ni coordonnées", async () => {
    const r = await resoudreLieu(TX, "Atlantide");
    expect(r).toMatchObject({ citySlug: null, departmentCode: null, latitude: null });
  });
  it("trace un consentement par case cochée (photo, LinkedIn)", async () => {
    await soumettreQuestionnaire(
      entree({
        reponse: reponse({
          commun: {
            ...reponse().commun,
            linkedin: "https://www.linkedin.com/in/julie-test",
          },
          consentements: { publication: true, photo: true, linkedin: true },
        }),
      }),
    );
    const refs = (m.ce.createMany.mock.calls[0]![0].data as Array<{ formRef: string }>).map(
      (e) => e.formRef,
    );
    expect(refs).toEqual(
      expect.arrayContaining([
        "team-profile-publication",
        "team-profile-photo",
        "team-profile-linkedin",
        "team-profile-attestation",
      ]),
    );
    expect(m.tm.create.mock.calls[0]![0].data.linkedinUrl).toBe(
      "https://www.linkedin.com/in/julie-test",
    );
  });
  it("sans l'attestation : refus, rien d'écrit", async () => {
    const r = await soumettreQuestionnaire(entree({ attestation: false }));
    expect(r).toMatchObject({ ok: false, motif: "invalide" });
    expect(m.inv.updateMany).not.toHaveBeenCalled();
    expect(m.tm.create).not.toHaveBeenCalled();
  });
  it("sans consentement de publication : refus côté serveur", async () => {
    const r = await soumettreQuestionnaire(
      entree({
        reponse: reponse({ consentements: { publication: false, photo: false, linkedin: false } }),
      }),
    );
    expect(r).toMatchObject({ ok: false, motif: "invalide" });
    expect(m.tm.create).not.toHaveBeenCalled();
  });
  it("refuse un nom de famille dans le prénom et un LinkedIn hors domaine", async () => {
    const a = await soumettreQuestionnaire(
      entree({ reponse: reponse({ commun: { ...reponse().commun, prenom: "Julie Martin" } }) }),
    );
    expect(a.ok).toBe(false);
    const b = await soumettreQuestionnaire(
      entree({
        reponse: reponse({
          commun: { ...reponse().commun, linkedin: "https://evil.example/in/x" },
          consentements: { publication: true, photo: false, linkedin: true },
        }),
      }),
    );
    expect(b.ok).toBe(false);
  });
  it("aucune vérification anti-robot : l'invitation personnelle suffit", async () => {
    m.turnstile.mockResolvedValue(false);
    expect(await soumettreQuestionnaire(entree())).toMatchObject({ ok: true });
    expect(m.turnstile).not.toHaveBeenCalled();
  });
  it("une saisie à corriger ne consomme aucun envoi", async () => {
    const r = await soumettreQuestionnaire(entree({ attestation: false }));
    expect(r).toMatchObject({ ok: false, motif: "invalide" });
    const cles = m.rate.mock.calls.map((c) => c[0] as string);
    expect(cles).toHaveLength(1);
    expect(cles[0]).toMatch(/^equipe-questionnaire:essai:/);
    expect(m.rate.mock.calls[0]![1]).toEqual({ limit: 30, windowSec: 3600 });
  });
  it("limite de débit dépassée : rien d'écrit", async () => {
    m.rate.mockResolvedValue({ allowed: false, count: 6, remaining: 0, resetAt: 0, panne: false });
    expect(await soumettreQuestionnaire(entree())).toMatchObject({ ok: false, motif: "limite" });
    expect(m.tm.create).not.toHaveBeenCalled();
  });
  it("usage unique : un double envoi simultané ne passe qu'une fois", async () => {
    m.inv.updateMany.mockResolvedValue({ count: 0 });
    expect(await soumettreQuestionnaire(entree())).toMatchObject({ ok: false, motif: "neutre" });
    expect(m.tm.create).not.toHaveBeenCalled();
    expect(m.sub.create).not.toHaveBeenCalled();
    expect(m.inv.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: INVITE_ID, usedAt: null, revokedAt: null }),
      }),
    );
  });
  it("invitation expirée ou inconnue : message neutre, aucun jeton limité", async () => {
    m.inv.findUnique.mockResolvedValue(null);
    expect(await soumettreQuestionnaire(entree())).toMatchObject({ ok: false, motif: "neutre" });
  });
  it("fiche DÉJÀ PUBLIÉE : conservée telle quelle, réponse gardée, jamais écrasée", async () => {
    m.inv.findUnique.mockResolvedValue(
      invite({ memberId: "44444444-4444-4444-8444-444444444444" }),
    );
    m.tm.findUnique.mockResolvedValue({
      id: "44444444-4444-4444-8444-444444444444",
      slug: "julie-annecy",
      status: "publie",
      category: "apporteur",
      erasureRequestedAt: null,
    });
    const r = await soumettreQuestionnaire(entree());
    expect(r.ok).toBe(true);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.tm.create).not.toHaveBeenCalled();
    expect(m.sub.create).toHaveBeenCalledTimes(1);
    expect(m.alerte).not.toHaveBeenCalled(); // envoi non appliqué : aucune alerte
  });
  it("fiche existante non publiée : mise à jour en « a_valider »", async () => {
    m.inv.findUnique.mockResolvedValue(
      invite({ memberId: "44444444-4444-4444-8444-444444444444" }),
    );
    m.tm.findUnique.mockResolvedValue({
      id: "44444444-4444-4444-8444-444444444444",
      slug: "julie",
      status: "brouillon",
      category: "apporteur",
      erasureRequestedAt: null,
    });
    await soumettreQuestionnaire(entree());
    expect(m.tm.updateMany.mock.calls[0]![0].data.status).toBe("a_valider");
  });
  it("fiche en cours d'effacement : message neutre, rien d'écrit", async () => {
    m.inv.findUnique.mockResolvedValue(
      invite({ memberId: "44444444-4444-4444-8444-444444444444" }),
    );
    m.tm.findUnique.mockResolvedValue({
      id: "44444444-4444-4444-8444-444444444444",
      status: "brouillon",
      erasureRequestedAt: new Date(),
    });
    expect(await soumettreQuestionnaire(entree())).toMatchObject({ ok: false, motif: "neutre" });
    expect(m.sub.create).not.toHaveBeenCalled();
  });
  it("photo sans case « photo » cochée : refusée avant toute écriture", async () => {
    const r = await soumettreQuestionnaire(entree({ photo: Buffer.from("x") }));
    expect(r).toMatchObject({ ok: false, motif: "invalide" });
    expect(m.inv.updateMany).not.toHaveBeenCalled();
  });
  it("photo avec accord : déposée après la transaction par la fonction de la console", async () => {
    await soumettreQuestionnaire(
      entree({
        photo: Buffer.from("x"),
        reponse: reponse({ consentements: { publication: true, photo: true, linkedin: false } }),
      }),
    );
    expect(m.photo).toHaveBeenCalledWith(
      expect.objectContaining({ acteur: "questionnaire", memberId: expect.any(String) }),
    );
  });

  it("une case « photo » décochée retire l'accord et la photo antérieurs, et le trace", async () => {
    const id = "44444444-4444-4444-8444-444444444444";
    m.inv.findUnique.mockResolvedValue(invite({ memberId: id }));
    m.tm.findUnique.mockResolvedValue({
      id,
      slug: "julie",
      status: "brouillon",
      category: "apporteur",
      erasureRequestedAt: null,
      photoConsentAt: new Date(),
      linkedinConsentAt: null,
      photoKind: "reelle",
      photoStoragePath: "/p",
      contactEmailHash: null,
    });
    await soumettreQuestionnaire(entree());
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data.photoConsentAt).toBeNull();
    expect(data.linkedinConsentAt).toBeNull();
    expect(m.retirer).toHaveBeenCalledWith(expect.objectContaining({ memberId: id }));
    const evts = m.ce.createMany.mock.calls[0]![0].data as Array<{
      formRef: string;
      action: string;
    }>;
    expect(evts.some((e) => e.formRef === "team-profile-photo" && e.action === "optout")).toBe(
      true,
    );
  });
  it("la mise à jour ne touche jamais une fiche devenue publiée entre-temps", async () => {
    const id = "44444444-4444-4444-8444-444444444444";
    m.inv.findUnique.mockResolvedValue(invite({ memberId: id }));
    m.tm.findUnique.mockResolvedValue({
      id,
      slug: "julie",
      status: "brouillon",
      category: "apporteur",
      erasureRequestedAt: null,
      photoConsentAt: null,
      linkedinConsentAt: null,
      photoKind: "avatar",
      photoStoragePath: null,
      contactEmailHash: null,
    });
    await soumettreQuestionnaire(entree());
    expect(m.tm.updateMany.mock.calls[0]![0].where).toMatchObject({ status: { not: "publie" } });
  });
  it("invitation et fiche de catégories différentes : message neutre", async () => {
    const id = "44444444-4444-4444-8444-444444444444";
    m.inv.findUnique.mockResolvedValue(invite({ memberId: id }));
    m.tm.findUnique.mockResolvedValue({
      id,
      slug: "julie",
      status: "brouillon",
      category: "developpeur",
      erasureRequestedAt: null,
    });
    expect(await soumettreQuestionnaire(entree())).toMatchObject({ ok: false, motif: "neutre" });
  });
});

describe("G7 : ville masquée = centre du département", () => {
  const annecy = {
    slug: "annecy",
    name: "Annecy",
    departmentCode: "74",
    latitude: 45.89923,
    longitude: 6.12944,
  };
  const villesDuDepartement = [
    { latitude: 46.0, longitude: 6.0 },
    { latitude: 46.2, longitude: 6.4 },
  ];

  it("resoudreLieu(…, true) : coordonnées du centre du département, jamais celles de la ville", async () => {
    lieux.villes = [annecy];
    m.city.findMany.mockResolvedValueOnce(villesDuDepartement);
    const lieu = await resoudreLieu(TX, "Annecy", true);
    expect(lieu).toMatchObject({
      citySlug: "annecy",
      departmentCode: "74",
      locationLabel: "Annecy (74)",
      latitude: 46.1,
      longitude: 6.2,
    });
  });

  it("resoudreLieu(…, false) : la position de la ville est gardée", async () => {
    lieux.villes = [annecy];
    const lieu = await resoudreLieu(TX, "Annecy", false);
    expect(lieu).toMatchObject({ latitude: 45.9, longitude: 6.13 });
  });

  it("soumettreQuestionnaire : un apporteur sans « Afficher ma ville » n'enregistre que le centre du département", async () => {
    lieux.villes = [{ ...annecy, slug: "annecy" }];
    m.city.findMany.mockResolvedValueOnce(villesDuDepartement);
    const r = await soumettreQuestionnaire(entree());
    expect(r.ok).toBe(true);
    const data = m.tm.create.mock.calls[0]![0].data;
    expect(data.latitude).toBe(46.1);
    expect(data.longitude).toBe(6.2);
  });
});
