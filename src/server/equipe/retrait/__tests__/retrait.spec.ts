/**
 * @vitest-environment node
 */
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tm: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  ev: { create: vi.fn(), deleteMany: vi.fn() },
  ce: { createMany: vi.fn(), deleteMany: vi.fn() },
  inv: { findMany: vi.fn(), deleteMany: vi.fn() },
  sub: { findMany: vi.fn(), deleteMany: vi.fn() },
  red: { findUnique: vi.fn(), createMany: vi.fn() },
  accord: { updateMany: vi.fn() },
  refus: { upsert: vi.fn(), findFirst: vi.fn() },
  signaler: vi.fn(),
  dejaSignalee: vi.fn(),
  vider: vi.fn(),
  rate: vi.fn(),
  turnstile: vi.fn(),
  retirerPhoto: vi.fn(),
  purger: vi.fn(),
  notify: vi.fn(),
  revalider: vi.fn(),
  sendEmail: vi.fn(),
  photos: vi.fn(
    async (): Promise<Array<{ jeton: string | null; originalPath: string | null }>> => [],
  ),
}));
// Historique « Ma photo » : l'effacement compte ce qui reste, sans rien effacer.
vi.mock("../../photo-auto/fichiers", () => ({
  originalLisible: async (c: string | null) => c !== null,
  ecartees: async () => false,
}));
// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMember: m.tm,
    teamMemberEvent: m.ev,
    consentEvent: m.ce,
    teamQuestionnaireInvite: m.inv,
    teamQuestionnaireSubmission: m.sub,
    teamMemberRedirection: m.red,
    apporteurPageProvisoireAccord: m.accord,
    teamPageRefus: m.refus,
    teamMemberPhoto: { findMany: m.photos },
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
// B3 : le signalement d'un RETRAIT ne dépend pas de l'interrupteur ; il part si la fiche a déjà été signalée.
vi.mock("@/lib/equipe/signaler-retrait", () => ({
  signalerRetraitAuxMoteurs: m.signaler,
  ficheAEteSignalee: m.dejaSignalee,
}));
// B2 : l'effacement vide aussi le brouillon « Ma page » (fichier privé).
vi.mock("@/features/apporteurs-reseau/page-equipe-brouillon-vidage", () => ({
  viderBrouillon: m.vider,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: m.turnstile }));
vi.mock("@/server/notifications", () => ({ notify: m.notify }));
vi.mock("@/lib/equipe/revalider", () => ({ revaliderFicheEquipe: m.revalider }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (s: string) => s.replace("enc:", "") }));
vi.mock("../../photo-collaborateur", () => ({
  retirerPhotoCollaborateur: m.retirerPhoto,
  purgerFichiers: m.purger,
}));

import { empreinteSlug } from "@/lib/equipe/redirections";
import { genererJetonQuestionnaire, hacherJetonQuestionnaire } from "../../questionnaire/jeton";
import {
  clePersonneInvitation,
  effacerDefinitivement,
  lireLienRetrait,
  retirerParLien,
  retirerUnConsentement,
} from "../retrait";

const JETON = genererJetonQuestionnaire();
const HASH = hacherJetonQuestionnaire(JETON);
const ID = "11111111-1111-4111-8111-111111111111";
const INVITE = "22222222-2222-4222-8222-222222222222";

const fiche = (over: Record<string, unknown> = {}) => ({
  id: ID,
  slug: "manon-lyon",
  citySlug: "lyon",
  departmentCode: "69",
  afficherVille: true,
  firstName: "Manon",
  status: "publie",
  publishedAt: new Date("2026-11-01T10:00:00Z"),
  previousSlugs: [] as string[],
  erasureRequestedAt: null,
  photoKind: "reelle",
  photoConsentAt: new Date(),
  photoUrl256: "/api/equipe/photo/" + "a".repeat(32) + "/256",
  photoUrl1024: null,
  photoStoragePath: "/prive/x/original.jpg",
  linkedinConsentAt: new Date(),
  linkedinUrl: "https://www.linkedin.com/in/x",
  contactEmailHash: "h".repeat(64),
  withdrawTokenHash: HASH,
  updatedAt: new Date(),
  ...over,
});

// D2 : image de partage + douze adresses de la photo (jeton « a »×32, accord neutre).
const MEDIAS = [
  "/api/og/equipe/manon-lyon",
  ...[1024, 640, 256].flatMap((l) =>
    ["avif", "webp"].map(
      (f) => `/equipe/photo/manon-lyon-collaborateur-axion-ia-aaaaaaaa-l2-${l}.${f}`,
    ),
  ),
  // puis les six adresses anciennes (sans marqueur de logo)
  ...[1024, 640, 256].flatMap((l) =>
    ["avif", "webp"].map(
      (f) => `/equipe/photo/manon-lyon-collaborateur-axion-ia-aaaaaaaa-${l}.${f}`,
    ),
  ),
];

const entree = (over: Record<string, unknown> = {}) => ({
  jeton: JETON,
  portee: "total",
  turnstile: "ok",
  ip: "203.0.113.9",
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env["PII_EMPREINTE_SECRET"] = "secret-de-test-redirections";
  m.red.createMany.mockResolvedValue({ count: 1 });
  m.signaler.mockResolvedValue(false);
  m.dejaSignalee.mockResolvedValue(false);
  m.vider.mockResolvedValue(undefined);
  m.revalider.mockResolvedValue({
    cheminsRevalides: [],
    urlsPurgees: [],
    edgeConfigure: false,
    urlsEcartees: 0,
  });
  m.rate.mockResolvedValue({ allowed: true });
  m.turnstile.mockResolvedValue(true);
  m.tm.findUnique.mockResolvedValue(fiche());
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.retirerPhoto.mockResolvedValue({ ok: true, slug: "manon-lyon" });
  m.purger.mockResolvedValue([]);
  m.ev.create.mockResolvedValue({});
  m.ev.deleteMany.mockResolvedValue({ count: 0 });
  m.ce.createMany.mockResolvedValue({ count: 1 });
  m.ce.deleteMany.mockResolvedValue({ count: 0 });
  m.sub.deleteMany.mockResolvedValue({ count: 0 });
  m.inv.deleteMany.mockResolvedValue({ count: 0 });
  m.tm.update.mockResolvedValue({});
  m.tm.findFirst.mockResolvedValue(null);
  m.tm.delete.mockResolvedValue({});
  m.sendEmail.mockResolvedValue(undefined);
  m.notify.mockResolvedValue({ ok: true });
  m.inv.findMany.mockResolvedValue([{ id: INVITE, emailHash: null }]);
  m.sub.findMany.mockResolvedValue([{ photoStoragePath: "/prive/y/original.png" }]);
});

describe("lien de retrait : jeton", () => {
  it("un jeton mal formé ne touche pas la base", async () => {
    expect(await lireLienRetrait("court")).toEqual({ etat: "neutre" });
    expect(await retirerParLien(entree({ jeton: "court" }))).toEqual({
      ok: false,
      motif: "neutre",
    });
    expect(m.tm.findUnique).not.toHaveBeenCalled();
  });

  it("la fiche est trouvée par l'empreinte du jeton, jamais par le jeton en clair", async () => {
    await lireLienRetrait(JETON);
    expect(m.tm.findUnique).toHaveBeenCalledWith({ where: { withdrawTokenHash: HASH } });
  });

  it.each([
    ["inconnu", null],
    ["déjà retirée", fiche({ status: "retire" })],
    ["effacement en cours", fiche({ erasureRequestedAt: new Date() })],
  ])("jeton %s : même message neutre, rien n'est écrit", async (_n, ligne) => {
    m.tm.findUnique.mockResolvedValue(ligne);
    expect(await lireLienRetrait(JETON)).toEqual({ etat: "neutre" });
    expect(await retirerParLien(entree())).toEqual({ ok: false, motif: "neutre" });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ["absente", () => m.turnstile.mockResolvedValue(false), null],
    ["refusée", () => m.turnstile.mockResolvedValue(false), "perime"],
    ["en panne", () => m.turnstile.mockRejectedValue(new Error("x")), "ok"],
  ])("🔴 vérification anti-spam %s : le retrait est fait", async (_nom, preparer, turnstile) => {
    preparer();
    expect(await retirerParLien(entree({ turnstile }))).toEqual({ ok: true, portee: "total" });
    expect(m.tm.updateMany).toHaveBeenCalled();
  });

  it("les limites sont exigées avant toute lecture", async () => {
    m.rate.mockResolvedValue({ allowed: false });
    expect(await retirerParLien(entree())).toEqual({ ok: false, motif: "limite" });
    expect(m.tm.findUnique).not.toHaveBeenCalled();
  });

  it("une portée inconnue est refusée", async () => {
    expect(await retirerParLien(entree({ portee: "tout" }))).toEqual({
      ok: false,
      motif: "invalide",
    });
  });
});

describe("retrait TOTAL par lien", () => {
  it("retire la fiche, l'accord, la carte ; consomme le jeton ; revalide ; alerte", async () => {
    expect(await retirerParLien(entree())).toEqual({ ok: true, portee: "total" });
    const appel = m.tm.updateMany.mock.calls[0]![0];
    expect(appel.where).toMatchObject({ id: ID, withdrawTokenHash: HASH });
    expect(appel.data).toMatchObject({
      status: "retire",
      withdrawnBy: "personne",
      publicationConsentAt: null,
      showOnMap: false,
      withdrawTokenHash: null,
    });
    expect(m.revalider).toHaveBeenCalledWith("manon-lyon", [
      ...MEDIAS,
      ...cheminsZoneCollaborateur({ departmentCode: "69", citySlug: "lyon", afficherVille: true }),
    ]);
    expect(m.notify).toHaveBeenCalledTimes(1);
    // Preuve d'opposition : la clé est l'EMPREINTE d'e-mail, jamais l'adresse en clair.
    expect(m.ce.createMany.mock.calls[0]![0].data[0]).toMatchObject({
      action: "optout",
      formRef: "team-profile-publication",
      personKey: "h".repeat(64),
    });
    expect(JSON.stringify(m.ce.createMany.mock.calls[0]![0])).not.toMatch(/@/);
    // Le journal ne porte que la portée.
    expect(m.ev.create.mock.calls[0]![0].data.details).toEqual({ portee: "total" });
  });

  it("un second usage du même lien (course) est neutre", async () => {
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    expect(await retirerParLien(entree())).toEqual({ ok: false, motif: "neutre" });
    expect(m.notify).not.toHaveBeenCalled();
  });

  it("une panne de l'alerte ne défait pas le retrait", async () => {
    m.notify.mockRejectedValue(new Error("telegram"));
    expect(await retirerParLien(entree())).toEqual({ ok: true, portee: "total" });
  });
});

describe("audit ZA : S3, D1, D2, D3", () => {
  it("S3 : sans IP lisible, aucune limite par IP (seule celle du jeton s'applique)", async () => {
    const r = await retirerParLien(entree({ ip: "" }));
    expect(r.ok).toBe(true);
    const cles = m.rate.mock.calls.map((c) => String(c[0]));
    expect(cles.some((c) => c.includes(":ip:"))).toBe(false);
    expect(cles.some((c) => c.includes(":jeton:"))).toBe(true);
  });

  it("S3 : avec une IP lisible, la limite par IP s'applique", async () => {
    await retirerParLien(entree());
    expect(m.rate.mock.calls.some((c) => String(c[0]).includes("equipe-retrait:ip:"))).toBe(true);
  });

  it("D1 : invalidation en échec au retrait par lien → trace « revalidation_a_refaire »", async () => {
    m.revalider.mockRejectedValue(new Error("boom"));
    const r = await retirerParLien(entree());
    expect(r.ok).toBe(true);
    expect(m.ev.create).toHaveBeenCalledWith({
      data: { memberId: ID, action: "revalidation_a_refaire", actor: "systeme", details: {} },
    });
  });

  it("D1 : edge configurée mais rien purgé → trace, retrait console aussi", async () => {
    m.revalider.mockResolvedValue({
      cheminsRevalides: ["/x"],
      urlsPurgees: [],
      edgeConfigure: true,
      urlsEcartees: 0,
    });
    const r = await retirerUnConsentement({ memberId: ID, consentement: "total", acteur: "adm" });
    expect(r.ok).toBe(true);
    const actions = m.ev.create.mock.calls.map((c) => c[0].data.action);
    expect(actions).toContain("revalidation_a_refaire");
  });

  it("D1 : invalidation réussie → aucune trace de rattrapage", async () => {
    await retirerParLien(entree());
    const actions = m.ev.create.mock.calls.map((c) => c[0].data.action);
    expect(actions).not.toContain("revalidation_a_refaire");
  });

  it("D2 : le retrait LinkedIn seul ne purge pas les médias", async () => {
    await retirerParLien(entree({ portee: "linkedin" }));
    const extras = m.revalider.mock.calls[0]![1] as string[];
    expect(extras.some((c) => c.startsWith("/api/og/") || c.startsWith("/equipe/photo/"))).toBe(
      false,
    );
  });

  it("D3 : à l'effacement, le hub du type est lu AVANT la suppression de la fiche", async () => {
    // Sous la base factice du build (`stub.invalid`, variable posée par la CI), la lecture des hubs rend
    // « aucun hub » sans rien lire : ce test regarde l'ORDRE des lectures, il lui faut une vraie base (mockée).
    vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
    const ordre: string[] = [];
    m.tm.findFirst.mockImplementation(async (a: { where?: { OR?: unknown } }) => {
      if (a?.where?.OR) ordre.push("lecture-hub");
      return null;
    });
    m.tm.delete.mockImplementation(async () => {
      ordre.push("delete");
      return {};
    });
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    vi.unstubAllEnvs();
    expect(ordre).toEqual(["lecture-hub", "delete"]);
  });
});

describe("retrait PARTIEL par lien", () => {
  it("photo seule : passe par le retrait de photo (avatar), la fiche reste publiée", async () => {
    expect(await retirerParLien(entree({ portee: "photo" }))).toEqual({
      ok: true,
      portee: "photo",
    });
    expect(m.retirerPhoto).toHaveBeenCalledWith({ memberId: ID, acteur: "personne" });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.revalider).toHaveBeenCalledWith("manon-lyon", [
      ...MEDIAS,
      ...cheminsZoneCollaborateur({ departmentCode: "69", citySlug: "lyon", afficherVille: true }),
    ]);
  });

  it("LinkedIn seul : lien et accord effacés, statut intact, jeton conservé", async () => {
    expect(await retirerParLien(entree({ portee: "linkedin" }))).toEqual({
      ok: true,
      portee: "linkedin",
    });
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data).toEqual({
      linkedinUrl: null,
      linkedinConsentAt: null,
      linkedinConsentVersion: null,
    });
  });
});

describe("retrait d'un seul consentement (console)", () => {
  it("« total » = retrait + accord de publication retiré : republier exige un NOUVEL accord", async () => {
    const r = await retirerUnConsentement({ memberId: ID, consentement: "total", acteur: "adm" });
    expect(r).toEqual({ ok: true, slug: "manon-lyon" });
    expect(m.tm.updateMany.mock.calls[0]![0].data).toMatchObject({
      status: "retire",
      withdrawnBy: "admin",
      publicationConsentAt: null,
    });
  });

  it("une fiche en cours d'effacement est refusée", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ erasureRequestedAt: new Date() }));
    const r = await retirerUnConsentement({ memberId: ID, consentement: "photo", acteur: "adm" });
    expect(r.ok).toBe(false);
  });
});

describe("effacement RÉEL", () => {
  const demande = (over: Record<string, unknown> = {}) => ({
    memberId: ID,
    confirmation: "EFFACER",
    acteur: "adm",
    ...over,
  });

  it("exige la confirmation explicite, avant toute lecture", async () => {
    const r = await effacerDefinitivement(demande({ confirmation: "oui" }));
    expect(r.ok).toBe(false);
    expect(m.tm.findUnique).not.toHaveBeenCalled();
  });

  it("supprime fiche, réponses, invitations, journal, preuves et fichiers", async () => {
    const r = await effacerDefinitivement(demande({ demandeLe: "2026-11-01T08:00:00.000Z" }));
    expect(r).toEqual({ ok: true, photosNonSupprimees: 0, photosGardees: 0 });
    // originaux privés + variantes publiques de la fiche, et photo de chaque réponse
    expect(m.purger).toHaveBeenCalledTimes(2);
    expect(m.sub.deleteMany).toHaveBeenCalledWith({ where: { memberId: ID } });
    expect(m.inv.deleteMany).toHaveBeenCalledWith({ where: { id: { in: [INVITE] } } });
    expect(m.ev.deleteMany).toHaveBeenCalledWith({ where: { memberId: ID } });
    expect(m.tm.delete).toHaveBeenCalledWith({ where: { id: ID } });
    const cles = m.ce.deleteMany.mock.calls[0]![0].where.personKey.in as string[];
    expect(cles).toContain("h".repeat(64));
    expect(cles).toContain(clePersonneInvitation(INVITE));
    expect(m.ce.deleteMany.mock.calls[0]![0].where.formRef).toEqual({
      startsWith: "team-profile-",
    });
    expect(m.revalider).toHaveBeenCalledWith("manon-lyon", [
      ...MEDIAS,
      ...cheminsZoneCollaborateur({ departmentCode: "69", citySlug: "lyon", afficherVille: true }),
    ]);
  });

  it("ne garde qu'une trace minimale : dates et fichiers restants, aucun prénom, slug, e-mail ni identifiant", async () => {
    await effacerDefinitivement(demande({ demandeLe: "2026-11-01T08:00:00.000Z" }));
    const trace = m.ev.create.mock.calls[0]![0].data;
    expect(trace).toMatchObject({ memberId: null, action: "effacement", actor: "adm" });
    expect(Object.keys(trace.details).sort()).toEqual([
      "demandeLe",
      "fichiersRestants",
      "traiteLe",
    ]);
    expect(trace.details.fichiersRestants).toEqual([]);
    const brut = JSON.stringify(trace);
    expect(brut).not.toMatch(/Manon|manon|lyon|@|h{10}/);
    expect(brut).not.toContain(ID);
    expect(trace.details.demandeLe).toBe("2026-11-01T08:00:00.000Z");
  });

  it("dit combien d'anciennes photos restent gardées, sans en effacer aucune", async () => {
    m.photos.mockResolvedValueOnce([
      { jeton: null, originalPath: "/prive/a.jpg" },
      { jeton: null, originalPath: "/prive/b.jpg" },
      { jeton: null, originalPath: null },
    ]);
    const r = await effacerDefinitivement(demande());
    expect(r).toEqual({ ok: true, photosNonSupprimees: 0, photosGardees: 2 });
    expect(m.purger).toHaveBeenCalledTimes(2);
  });

  it("historique illisible : l'effacement reste fait, le nombre est « inconnu »", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.photos.mockRejectedValueOnce(new Error("panne"));
    const r = await effacerDefinitivement(demande());
    expect(r).toEqual({ ok: true, photosNonSupprimees: 0, photosGardees: null });
    consoleError.mockRestore();
  });

  it("un fichier qui résiste : l'effacement continue et le chemin est remonté, journalisé", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.purger.mockResolvedValueOnce(["/public/x-256.webp"]);
    const r = await effacerDefinitivement(demande());
    expect(r).toEqual({ ok: true, photosNonSupprimees: 1, photosGardees: 0 });
    // Les données sont bien supprimées en base.
    expect(m.tm.delete).toHaveBeenCalled();
    expect(m.sub.deleteMany).toHaveBeenCalled();
    expect(m.ce.deleteMany).toHaveBeenCalled();
    // Le chemin (aléatoire, sans donnée personnelle) est consigné dans la trace.
    const trace = m.ev.create.mock.calls[0]![0].data;
    expect(trace.details.fichiersRestants).toEqual(["/public/x-256.webp"]);
    expect(JSON.stringify(trace)).not.toMatch(/@|Manon|manon/);
    // … et journalisé sans adresse ni prénom.
    expect(consoleError).toHaveBeenCalled();
    expect(JSON.stringify(consoleError.mock.calls)).not.toMatch(/@|Manon|manon/);
    consoleError.mockRestore();
  });

  it("refuse d'effacer si une autre fiche partage la même adresse", async () => {
    m.tm.findFirst.mockResolvedValue({ id: "autre" });
    expect((await effacerDefinitivement(demande())).ok).toBe(false);
    expect(m.tm.delete).not.toHaveBeenCalled();
  });

  it("une fiche modifiée pendant l'effacement annule tout (pas d'exception)", async () => {
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    expect((await effacerDefinitivement(demande())).ok).toBe(false);
    expect(m.tm.delete).not.toHaveBeenCalled();
  });

  it("l'alerte ne porte aucune donnée personnelle", async () => {
    await retirerParLien(entree());
    expect(JSON.stringify(m.notify.mock.calls[0]![0])).not.toMatch(/Manon|manon|11111111/);
  });

  it("refuse une date de demande dans le futur", async () => {
    const r = await effacerDefinitivement(demande({ demandeLe: "2999-01-01" }));
    expect(r.ok).toBe(false);
    expect(m.tm.delete).not.toHaveBeenCalled();
  });

  it("fiche inconnue : rien n'est supprimé", async () => {
    m.tm.findUnique.mockResolvedValue(null);
    expect((await effacerDefinitivement(demande())).ok).toBe(false);
    expect(m.tm.delete).not.toHaveBeenCalled();
  });
});

describe("D9 : l'adresse retirée n'est jamais redonnée (empreinte, jamais le slug)", () => {
  const empreintes = () =>
    m.red.createMany.mock.calls.map(
      (c) => c[0] as { data: Array<{ empreinte: string; motif: string }> },
    );

  it("retrait total par lien : une empreinte de 64 hexadécimaux, sans le slug, puis les moteurs sont prévenus", async () => {
    await retirerParLien(entree());
    const calls = empreintes();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.data[0]!.empreinte).toMatch(/^[0-9a-f]{64}$/);
    expect(calls[0]!.data[0]!.motif).toBe("retrait");
    expect(JSON.stringify(m.red.createMany.mock.calls)).not.toContain("manon");
    expect(m.signaler).toHaveBeenCalledWith("manon-lyon", expect.any(Array), {});
  });

  it("B3 : l'effacement signale le retrait, avec l'état « déjà signalée » lu AVANT la suppression du journal", async () => {
    const ordre: string[] = [];
    m.dejaSignalee.mockImplementation(async () => {
      ordre.push("lecture");
      return true;
    });
    m.ev.deleteMany.mockImplementation(async () => {
      ordre.push("suppression-journal");
      return { count: 1 };
    });
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    expect(ordre.indexOf("lecture")).toBeLessThan(ordre.indexOf("suppression-journal"));
    expect(m.signaler).toHaveBeenCalledWith("manon-lyon", expect.any(Array), {
      dejaSignalee: true,
    });
  });

  it("B2 : l'effacement vide le brouillon « Ma page » de la personne (par apporteurReseauId)", async () => {
    const APPORTEUR = "33333333-3333-4333-8333-333333333333";
    m.tm.findUnique.mockResolvedValue(fiche({ apporteurReseauId: APPORTEUR }));
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    expect(m.vider).toHaveBeenCalledWith(APPORTEUR);
  });

  it("l'effacement retire aussi l'accord de la page provisoire (le filet quotidien ne la recrée pas)", async () => {
    const APPORTEUR = "33333333-3333-4333-8333-333333333333";
    m.tm.findUnique.mockResolvedValue(fiche({ apporteurReseauId: APPORTEUR }));
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    expect(m.accord.updateMany).toHaveBeenCalledWith({
      where: { apporteurId: APPORTEUR, retireAt: null },
      data: { retireAt: expect.any(Date) },
    });
  });

  it("l'effacement vaut refus de page : sans accord enregistré, le filet quotidien ne recrée pas la page", async () => {
    const APPORTEUR = "33333333-3333-4333-8333-333333333333";
    m.tm.findUnique.mockResolvedValue(fiche({ apporteurReseauId: APPORTEUR }));
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    expect(m.refus.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { apporteurId: APPORTEUR } }),
    );
  });

  it("10 : un refus déjà actif garde sa date et sa source : l'effacement ne l'écrase pas", async () => {
    const APPORTEUR = "33333333-3333-4333-8333-333333333333";
    m.tm.findUnique.mockResolvedValue(fiche({ apporteurReseauId: APPORTEUR }));
    m.refus.findFirst.mockResolvedValue({ apporteurId: APPORTEUR });
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    expect(m.refus.upsert).not.toHaveBeenCalled();
  });

  it("B2 : fiche sans apporteur lié : aucun brouillon à vider", async () => {
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    expect(m.vider).not.toHaveBeenCalled();
  });

  it("retrait de la photo ou de LinkedIn seul : aucune empreinte, aucun signalement", async () => {
    await retirerParLien(entree({ portee: "photo" }));
    await retirerParLien(entree({ portee: "linkedin" }));
    expect(m.red.createMany).not.toHaveBeenCalled();
    expect(m.signaler).not.toHaveBeenCalled();
  });

  it("page provisoire mise en ligne : empreinte notée, par le lien comme par la console", async () => {
    m.tm.findUnique.mockResolvedValue(
      fiche({ publishedAt: null, provisoireEnLigneAt: new Date("2026-12-10T10:00:00Z") }),
    );
    await retirerParLien(entree());
    expect(empreintes()).toHaveLength(1);
    m.red.createMany.mockClear();
    await retirerUnConsentement({ memberId: ID, consentement: "total", acteur: "adm" });
    expect(empreintes()).toHaveLength(1);
  });

  it("effacement d'une page provisoire déjà retirée (date remise à zéro) : empreinte notée", async () => {
    m.tm.findUnique.mockResolvedValue(
      fiche({ publishedAt: null, provisoireEnLigneAt: null, provisoireGabarit: "provisoire-v1" }),
    );
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    expect(empreintes()).toHaveLength(1);
  });

  it("fiche déplacée puis effacée : une empreinte par adresse, l'actuelle et les anciennes, avant la suppression", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ previousSlugs: ["manon-paris"] }));
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    const notees = empreintes().flatMap((e) => e.data);
    expect(notees.map((d) => d.empreinte)).toEqual([
      empreinteSlug("manon-lyon"),
      empreinteSlug("manon-paris"),
    ]);
    expect(notees.every((d) => d.motif === "effacement")).toBe(true);
    expect(m.red.createMany.mock.invocationCallOrder[1]!).toBeLessThan(
      m.tm.delete.mock.invocationCallOrder[0]!,
    );
  });

  it("fiche jamais publiée : aucune empreinte", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ publishedAt: null }));
    await retirerParLien(entree());
    expect(m.red.createMany).not.toHaveBeenCalled();
  });

  it("retrait d'un consentement « total » par la console : empreinte et signalement ; « linkedin » : rien", async () => {
    await retirerUnConsentement({ memberId: ID, consentement: "total", acteur: "adm" });
    expect(empreintes()).toHaveLength(1);
    expect(m.signaler).toHaveBeenCalledTimes(1);
    m.red.createMany.mockClear();
    m.signaler.mockClear();
    await retirerUnConsentement({ memberId: ID, consentement: "linkedin", acteur: "adm" });
    expect(m.red.createMany).not.toHaveBeenCalled();
    expect(m.signaler).not.toHaveBeenCalled();
  });

  it("course perdue (aucune ligne modifiée) : aucune empreinte", async () => {
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    await retirerParLien(entree());
    expect(m.red.createMany).not.toHaveBeenCalled();
  });

  it("effacement : une empreinte « effacement » écrite avant la suppression ; le slug n'apparaît que dans les chemins de revalidation", async () => {
    const ordre: string[] = [];
    m.red.createMany.mockImplementation(async () => {
      ordre.push("empreinte");
      return { count: 1 };
    });
    m.tm.delete.mockImplementation(async () => {
      ordre.push("delete");
      return {};
    });
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    expect(ordre).toEqual(["empreinte", "delete"]);
    expect(empreintes()[0]!.data[0]!.motif).toBe("effacement");
    const ecritures = JSON.stringify([
      m.red.createMany.mock.calls,
      m.ev.create.mock.calls,
      m.ev.deleteMany.mock.calls,
      m.ce.deleteMany.mock.calls,
      m.tm.delete.mock.calls,
    ]);
    expect(ecritures).not.toContain("manon-lyon");
  });

  it("effacement d'une page provisoire (jamais publiée mais en ligne) : l'empreinte bloque la reprise de l'adresse", async () => {
    m.tm.findUnique.mockResolvedValue(
      fiche({ publishedAt: null, provisoireEnLigneAt: new Date("2026-12-10T10:00:00Z") }),
    );
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    expect(empreintes()).toHaveLength(1);
    expect(empreintes()[0]!.data[0]!.motif).toBe("effacement");
  });

  it("effacement d'une fiche jamais en ligne (ni publiée ni provisoire) : aucune empreinte", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ publishedAt: null, provisoireEnLigneAt: null }));
    await effacerDefinitivement({ memberId: ID, confirmation: "EFFACER", acteur: "adm" });
    expect(m.red.createMany).not.toHaveBeenCalled();
  });
});
