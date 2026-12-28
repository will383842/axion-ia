/**
 * Espace client (ADR 0086, lot L8) : présence et satisfaction publiées une fois, figées, contre un vrai Postgres
 * migré, par la VRAIE tâche et la vraie lecture. Seule est doublée l'alerte de la console, pour prouver que la
 * tâche n'en crée pas ; la base est la vraie, observée table par table. Sans `DATABASE_URL`, il ÉCHOUE. Rangé ici, car Gate D joue ce dossier.
 */
import { randomInt, randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  alerte: vi.fn(),
  lues: [] as string[],
  panne: "",
  /** Joué une fois, dans la transaction de publication, avant qu'elle relise. */
  pendant: null as (() => Promise<unknown>) | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({
  default: () => ({ auth: async () => null, handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
  AuthError: class extends Error {},
  CredentialsSignin: class extends Error {},
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
// Stagiaires informés avant toutes ces sessions : sans cela, aucun chiffre ne se lit (`espace-client-lecture`).
vi.mock("@/server/qualiopi/espace-client/information-stagiaires", () => ({
  INFORMATION_STAGIAIRES_DEPUIS: new Date("2000-01-01"),
}));
vi.mock("@/server/espace-client/lecture/alerte-perimetre", () => ({
  signalerPerimetreRefuse: d.alerte,
}));

vi.mock("@/lib/prisma", async (o) => {
  const vrai = await o<typeof import("@/lib/prisma")>();
  const prisma = vrai.prisma.$extends({
    query: {
      $allModels: {
        $allOperations: async ({ model, operation, args, query }) => {
          d.lues.push(model);
          if (d.panne === model) throw Object.assign(new Error("panne"), { code: "P1001" });
          if (model === "EspaceClientRestitution" && operation === "findFirst") {
            const geste = d.pendant;
            d.pendant = null;
            await geste?.();
          }
          return query(args);
        },
      },
    },
  });
  return { ...vrai, prisma };
});

/** GARDE : ce test écrit, supprime et renomme une table. Base locale jetable seulement. */
function verifierBaseJetable(): void {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  const locale = ["localhost", "127.0.0.1"].includes(u.hostname);
  if (!locale || !(/test/i.test(base) || base === "axion_ia_ci")) {
    throw new Error(`REFUS : base jetable seulement. Reçu : « ${u.hostname}/${base} ».`);
  }
}
verifierBaseJetable();

const { prisma } = await import("../../../src/lib/prisma");
const { executerSousDrapeauEffacement } = await import("../../../src/lib/rgpd-erase");
const { CLE_ESPACE_CLIENT } = await import("../../../src/server/espace-client/interrupteur");
const { lireMesPrestations } =
  await import("../../../src/server/espace-client/lecture/prestations");
const { publierRestitutions, RESTITUTION_DEPUIS } =
  await import("../../../src/server/qualiopi/restitution-client/publier");

// ── Le décor ─────────────────────────────────────────────────────────────────

const MARQUE = `ec-restitutions-${Date.now()}`;
const TABLE = `"espace_client_restitutions"`;
/** Aucune autre session de la base de test ne finit ces jours-là. */
const FIN = new Date("2031-03-01T16:00:00Z");
const DEPUIS = new Date("2031-01-01T00:00:00Z");
const J = (jours: number, de = FIN) => new Date(de.getTime() + jours * 86_400_000);

const clients: string[] = [];
const sessions: string[] = [];
let formationId = "";
let reglageDAvant: { value: unknown } | null = null;
let n = 0;
const numero = () => `${MARQUE}-${++n}`;
const siren = () => String(randomInt(100_000_000, 999_999_999));

const regler = (etat: string) =>
  prisma.setting.upsert({
    where: { key: CLE_ESPACE_CLIENT },
    create: { key: CLE_ESPACE_CLIENT, value: { etat } },
    update: { value: { etat } },
  });

async function fiche(plus: Record<string, unknown> = {}, deTest = false): Promise<string> {
  const { id } = await prisma.client.create({
    data: {
      numero: numero(),
      type: "entreprise",
      raisonSociale: "Société d'essai",
      // Née après la trace sûre : aucune borne.
      createdAt: new Date("2031-01-01T00:00:00Z"),
      ...plus,
    } as never,
  });
  clients.push(id);
  if (deTest) await prisma.clientTestInterne.create({ data: { clientId: id } as never });
  return id;
}

/** Une session réalisée le lendemain de sa fin, par défaut intra. */
async function session(plus: Record<string, unknown> = {}, realiseeLe = J(1)): Promise<string> {
  const { id } = await prisma.trainingSession.create({
    data: {
      numero: numero(),
      titreSession: "Session d'essai",
      formationId,
      dateDebut: J(-1),
      dateFin: FIN,
      modalite: "presentiel",
      montantHtCents: 100_000,
      nbParticipantsPrevus: 5,
      statut: "realisee",
      createdAt: J(-20),
      transitions: {
        create: {
          toStatus: "realisee",
          trigger: "essai",
          triggeredBy: "cron",
          createdAt: realiseeLe,
        },
      },
      ...plus,
    } as never,
  });
  sessions.push(id);
  return id;
}

interface Inscrit {
  clientId?: string | null;
  taux?: number | null;
  /** `null` : pas de réponse. */
  note?: number | null;
  envoyeAt?: Date | null;
  attestation?: boolean;
  plus?: Record<string, unknown>;
}
/** Un inscrit mesuré, attesté, qui a répondu. */
async function inscrire(sessionId: string, i: Inscrit = {}): Promise<string> {
  const { clientId = null, taux = 80, note = 4, envoyeAt = J(1), attestation = true } = i;
  const stagiaire = await prisma.trainee.create({
    data: { nom: "Essai", prenom: "Alix", email: `${numero()}@exemple.invalid` },
  });
  const piece = attestation
    ? await prisma.documentGenere.create({
        data: {
          type: "attestation",
          numero: numero(),
          hashSha256: "0".repeat(64),
          suppressionPrevueAt: new Date("2040-01-01"),
          sessionId,
          traineeId: stagiaire.id,
        } as never,
      })
    : null;
  const { id } = await prisma.enrollment.create({
    data: {
      sessionId,
      traineeId: stagiaire.id,
      clientId,
      financementType: "opco",
      tauxPresencePct: taux,
      createdAt: J(-10),
      attestationDocumentId: piece?.id ?? null,
      questionnaires: {
        create: {
          type: "satisfaction_chaud",
          tokenHash: randomUUID(),
          envoyeAt,
          ...(note === null
            ? {}
            : { reponduAt: J(2), origineReponse: "stagiaire", noteGlobale: note }),
        },
      },
      ...i.plus,
    } as never,
  });
  return id;
}
const inscrireN = async (combien: number, sessionId: string, i: Inscrit = {}) => {
  const ids: string[] = [];
  for (let k = 0; k < combien; k++) ids.push(await inscrire(sessionId, i));
  return ids;
};
const repondre = (enrollmentId: string, noteGlobale: number) =>
  prisma.questionnaire.updateMany({
    where: { enrollmentId },
    data: { noteGlobale, reponduAt: J(40), origineReponse: "stagiaire" },
  });

// ── Les gestes ───────────────────────────────────────────────────────────────

const publier = (maintenant = J(31)) => publierRestitutions({ maintenant, depuis: DEPUIS });

/** Toutes les colonnes : une ligne figée ne bouge pas, date et identifiant compris. */
const lignes = (sessionId: string) =>
  prisma.espaceClientRestitution.findMany({ where: { sessionId }, orderBy: { clientId: "asc" } });
const valeurs = async (sessionId: string) =>
  Object.fromEntries(
    (await lignes(sessionId)).map((l) => [
      l.clientId,
      [l.presencePct, l.presenceEffectif, l.satisfactionDixiemes, l.satisfactionEffectif],
    ]),
  );
const MASQUEE = [null, null, null, null];

/** Ce que ce rôle voit de cette session, ou `null` si elle ne lui est pas montrée. */
async function vue(clientId: string, sessionId: string, role = "responsable") {
  const lues = await lireMesPrestations({ membreId: "m", clientId, role: role as never });
  const s = lues?.prestations.flatMap((p) => p.sessions).find((x) => x.id === sessionId);
  if (!s) return null;
  return {
    phrase: s.presence?.phrase ?? null,
    taux: s.presence?.taux?.valeur ?? null,
    satisfaction: s.satisfaction && s.satisfaction.valeur,
  };
}
const SANS_CHIFFRE = { phrase: "Formation réalisée", taux: null, satisfaction: undefined };

beforeAll(async () => {
  reglageDAvant = await prisma.setting.findUnique({
    where: { key: CLE_ESPACE_CLIENT },
    select: { value: true },
  });
  const offre = await prisma.offreSite.create({
    data: {
      code: MARQUE,
      titreFr: "Offre d'essai",
      slug: MARQUE,
      formatPedagogique: "collectif_1jour",
      anglePedagogiqueFr: "Essai",
      publicViseFr: "Essai",
      dureeHeuresMin: 7,
      dureeHeuresMax: 7,
      tarifType: "sur_devis",
      promessePrincipaleFr: "Essai",
    } as never,
  });
  const f = await prisma.formation.create({
    data: {
      numero: MARQUE,
      slug: MARQUE,
      titre: "Formation d'essai",
      offreSiteId: offre.id,
      dureeHeures: 7,
    },
  });
  formationId = f.id;
});

let erreurs: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
  await regler("ouvert");
  d.alerte.mockReset();
  d.panne = "";
  d.pendant = null;
  erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
/** Chaque essai repart sans session : la tâche balaie tout ce qui est dû. */
const menage = () =>
  prisma.$transaction(async (tx) => {
    verifierBaseJetable();
    // Tables en ajout seul, clés RESTRICT : les déclencheurs se taisent le temps du ménage.
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    const dans = { sessionId: { in: sessions } };
    const marque = { startsWith: MARQUE };
    await tx.espaceClientRestitution.deleteMany({ where: dans });
    await tx.sessionDossierEvenement.deleteMany({ where: dans });
    await tx.questionnaire.deleteMany({ where: { enrollment: dans } });
    await tx.enrollment.deleteMany({ where: dans });
    await tx.formationTransition.deleteMany({ where: dans });
    await tx.documentGenere.deleteMany({ where: { numero: marque } });
    await tx.trainingSession.deleteMany({ where: { id: { in: sessions } } });
    await tx.trainee.deleteMany({ where: { email: marque } });
  });
afterEach(async () => {
  erreurs.mockRestore();
  await menage();
});

afterAll(async () => {
  await prisma.$transaction(async (tx) => {
    verifierBaseJetable();
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.clientFusion.deleteMany({ where: { absorbantId: { in: clients } } });
    await tx.clientTestInterne.deleteMany({ where: { clientId: { in: clients } } });
    await tx.activityLog.deleteMany({ where: { targetId: { in: clients } } });
    await tx.client.deleteMany({ where: { id: { in: clients } } });
    await tx.formation.deleteMany({ where: { slug: MARQUE } });
    await tx.offreSite.deleteMany({ where: { code: MARQUE } });
  });
  await prisma.setting.deleteMany({ where: { key: CLE_ESPACE_CLIENT } });
  if (reglageDAvant) {
    await prisma.setting.create({
      data: { key: CLE_ESPACE_CLIENT, value: reglageDAvant.value as never },
    });
  }
  await prisma.$disconnect();
});

// ── La publication ───────────────────────────────────────────────────────────

describe("une seule publication", () => {
  it("5 réponses : publiées ; une 6e après coup, et un second passage, ne changent rien", async () => {
    const a = await fiche();
    const s = await session({ clientId: a });
    await inscrireN(5, s);
    const tardif = await inscrire(s, { taux: null, note: null });
    expect(await publier()).toEqual({
      etat: "fait",
      publiees: 1,
      enAttente: 0,
      perimetresRefuses: 0,
      erreurs: 0,
    });
    expect(await valeurs(s)).toEqual({ [a]: [80, 5, 40, 5] });
    const avant = await lignes(s);

    await repondre(tardif, 1);
    expect(await publier(J(120))).toMatchObject({ publiees: 0, enAttente: 0 });
    expect(await lignes(s)).toEqual(avant);
    expect(await vue(a, s)).toEqual({ phrase: "Formation réalisée", taux: 80, satisfaction: 4 });
  });

  it("4 au figeage puis une 5e : toujours masqué, et l'écran le dit", async () => {
    const a = await fiche();
    const s = await session({ clientId: a });
    await inscrireN(4, s);
    const tardif = await inscrire(s, { taux: null, note: null });
    await publier();
    expect(await valeurs(s)).toEqual({ [a]: MASQUEE });
    await repondre(tardif, 5);
    await publier(J(60));
    expect(await valeurs(s)).toEqual({ [a]: MASQUEE });
    expect(await vue(a, s)).toEqual({ ...SANS_CHIFFRE, satisfaction: null });
  });

  it("deux passages simultanés : une seule série de lignes, aucune erreur", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const s = await session({ interEntreprises: true });
    await inscrireN(5, s, { clientId: a });
    await inscrireN(5, s, { clientId: b, note: 3 });
    const bilans = await Promise.all([publier(), publier(), publier()]);
    expect(bilans.map((x) => x.publiees).sort()).toEqual([0, 0, 1]);
    expect(bilans.every((x) => x.erreurs === 0)).toBe(true);
    expect(await valeurs(s)).toEqual({ [a]: [80, 5, 40, 5], [b]: [80, 5, 30, 5] });
  });

  it("un taux corrigé, ou un dossier rouvert, PENDANT la publication : rien, le lendemain décidera", async () => {
    const a = await fiche();
    const s = await session({ clientId: a });
    const [premier] = await inscrireN(5, s);
    // Une autre connexion : ni l'inscription ni le dossier ne sont bloqués par la publication.
    d.pendant = () =>
      prisma.enrollment.update({ where: { id: premier! }, data: { tauxPresencePct: 30 } });
    expect(await publier()).toMatchObject({ publiees: 0, enAttente: 1, erreurs: 0 });
    d.pendant = () =>
      prisma.sessionDossierEvenement.create({
        data: {
          sessionId: s,
          type: "reouverture",
          motif: "Correction d'essai, motif assez long",
          auteurNom: "Équipe",
        },
      });
    expect(await publier()).toMatchObject({ publiees: 0, enAttente: 1, erreurs: 0 });
    expect(d.pendant).toBeNull();
    expect(await lignes(s)).toEqual([]);
  });

  it("un résultat parfait est borné avant d'être écrit", async () => {
    const a = await fiche();
    const s = await session({ clientId: a });
    await inscrireN(5, s, { taux: 100, note: 5 });
    await publier();
    expect(await valeurs(s)).toEqual({ [a]: [95, 5, 48, 5] });
  });
});

describe("quand", () => {
  it("J+29 : rien ; J+30 : publié", async () => {
    const a = await fiche();
    const s = await session({ clientId: a }, J(0));
    await inscrireN(5, s);
    await publier(J(29));
    expect(await lignes(s)).toEqual([]);
    await publier(J(30));
    expect(await lignes(s)).toHaveLength(1);
  });

  it("« réalisée » à J+28 : rien à J+30, publié à J+58", async () => {
    const a = await fiche();
    const s = await session({ clientId: a }, J(28));
    await inscrireN(5, s);
    await publier(J(30));
    expect(await lignes(s)).toEqual([]);
    await publier(J(58));
    expect(await lignes(s)).toHaveLength(1);
  });

  it("questionnaire envoyé il y a 13 jours : rien ; le lendemain : publié", async () => {
    const a = await fiche();
    const s = await session({ clientId: a });
    await inscrireN(5, s);
    await inscrire(s, { note: null, envoyeAt: J(27) });
    await publier(J(40));
    expect(await lignes(s)).toEqual([]);
    await publier(J(41));
    expect(await lignes(s)).toHaveLength(1);
  });

  it("questionnaire jamais envoyé : publié à J+90", async () => {
    const a = await fiche();
    const s = await session({ clientId: a }, J(0));
    await inscrireN(5, s);
    await inscrire(s, { note: null, envoyeAt: null });
    await publier(J(89));
    expect(await lignes(s)).toEqual([]);
    await publier(J(90));
    expect(await valeurs(s)).toEqual({ [a]: [80, 6, 40, 5] });
  });

  it("dossier à recueillir, puis clos, puis rouvert : rien", async () => {
    const a = await fiche();
    const s = await session({ clientId: a });
    await inscrireN(5, s);
    const sansAttestation = await inscrire(s, { attestation: false });
    expect(await publier()).toMatchObject({ publiees: 0, enAttente: 1 });
    await prisma.enrollment.delete({ where: { id: sansAttestation } });
    await prisma.sessionDossierEvenement.create({
      data: {
        sessionId: s,
        type: "reouverture",
        motif: "Correction d'essai, motif assez long",
        auteurNom: "Équipe",
      },
    });
    expect(await publier()).toMatchObject({ publiees: 0, enAttente: 1 });
    expect(await lignes(s)).toEqual([]);
  });

  it.each([
    ["commencée avant l'information des stagiaires", { dateDebut: J(-90) }],
    ["annulée", { statut: "annulee" }],
    ["en cours", { statut: "en_cours" }],
    ["d'essai", { estTestInterne: true }],
  ])("session %s : jamais", async (_cas, plus) => {
    const a = await fiche();
    const s = await session({ clientId: a, ...plus });
    await inscrireN(5, s);
    await publier(J(200));
    expect(await lignes(s)).toEqual([]);
  });
});

describe("l'interrupteur et la date d'information", () => {
  /** Les tables lues pendant `f`. */
  async function lues(f: () => Promise<unknown>): Promise<string[]> {
    d.lues.length = 0;
    await f();
    return [...new Set(d.lues)];
  }

  it("date vide : aucune requête du tout ; elle est vide aujourd'hui", async () => {
    const a = await fiche();
    const s = await session({ clientId: a });
    await inscrireN(5, s);
    expect(RESTITUTION_DEPUIS).toBeNull();
    expect(await lues(() => publierRestitutions({ maintenant: J(31) }))).toEqual([]);
    expect(await lignes(s)).toEqual([]);
  });

  it("espace éteint : le réglage est lu, rien d'autre", async () => {
    const a = await fiche();
    const s = await session({ clientId: a });
    await inscrireN(5, s);
    await regler("eteint");
    expect(await lues(publier)).toEqual(["Setting"]);
    expect(await lignes(s)).toEqual([]);
    // Contre-témoin : ouvert, l'espion voit les lectures.
    await regler("ouvert");
    expect(await lues(publier)).toEqual(expect.arrayContaining(["Setting", "TrainingSession"]));
  });

  it("essai : seulement si TOUTES les entreprises sont des fiches de test", async () => {
    await regler("essai");
    const [test, vraie] = [await fiche({}, true), await fiche()];
    const deTest = await session({ clientId: test });
    await inscrireN(5, deTest);
    const reelle = await session({ clientId: vraie });
    await inscrireN(5, reelle);
    const melee = await session({ interEntreprises: true });
    await inscrireN(5, melee, { clientId: test });
    await inscrireN(5, melee, { clientId: vraie });
    expect(await publier()).toMatchObject({ publiees: 1, enAttente: 2 });
    expect(await valeurs(deTest)).toEqual({ [test]: [80, 5, 40, 5] });
    expect([...(await lignes(reelle)), ...(await lignes(melee))]).toEqual([]);
  });
});

describe("périmètre refusé", () => {
  it("A saine, B incohérente : zéro ligne, sans alerte ; B réparée : les deux ensemble", async () => {
    const [a, b] = [await fiche(), await fiche()];
    // Le journal dit « particulier », la fiche « entreprise ».
    const trace = await prisma.activityLog.create({
      data: {
        action: "qualiopi.client.type_change",
        targetType: "Client",
        targetId: b,
        changes: { typeApres: "particulier" },
      },
    });
    const s = await session({ interEntreprises: true });
    await inscrireN(5, s, { clientId: a });
    await inscrireN(5, s, { clientId: b });
    expect(await publier()).toMatchObject({ publiees: 0, enAttente: 1, perimetresRefuses: 1 });
    expect(await lignes(s)).toEqual([]);
    expect(d.alerte).not.toHaveBeenCalled();
    // Contre-témoin : une visite, elle, prévient l'équipe.
    expect(await vue(b, s)).toBeNull();
    expect(d.alerte).toHaveBeenCalledTimes(1);

    await prisma.activityLog.delete({ where: { id: trace.id } });
    await publier();
    const publiees = await lignes(s);
    expect(publiees.map((l) => l.clientId).sort()).toEqual([a, b].sort());
    expect(new Set(publiees.map((l) => l.publieLe.getTime())).size).toBe(1);
  });

  it("fiche absorbée incohérente : on attend ; réparée : ses inscrits sont comptés", async () => {
    const commun = siren();
    const [a, b] = [await fiche({ siren: commun }), await fiche({ siren: commun })];
    await prisma.clientFusion.create({
      data: {
        absorbeId: b,
        absorbantId: a,
        parAdminId: randomUUID(),
        motif: "Essai",
        sirenAbsorbeAvant: commun,
      },
    });
    const trace = await prisma.activityLog.create({
      data: {
        action: "qualiopi.client.type_change",
        targetType: "Client",
        targetId: b,
        changes: { typeApres: "particulier" },
      },
    });
    const s = await session({ interEntreprises: true });
    await inscrireN(5, s, { clientId: a });
    await inscrireN(3, s, { clientId: b });
    expect(await publier()).toMatchObject({ publiees: 0, enAttente: 1, perimetresRefuses: 1 });
    expect(await lignes(s)).toEqual([]);
    expect(d.alerte).not.toHaveBeenCalled();

    await prisma.activityLog.delete({ where: { id: trace.id } });
    await publier();
    expect(await valeurs(s)).toEqual({ [a]: [80, 8, 40, 8] });
  });

  it("une fiche de particulier est ignorée, sans retenir les autres", async () => {
    const [a, p] = [await fiche(), await fiche({ type: "particulier" })];
    const s = await session({ interEntreprises: true });
    await inscrireN(5, s, { clientId: a });
    await inscrireN(5, s, { clientId: p });
    expect(await publier()).toMatchObject({ publiees: 1, perimetresRefuses: 0 });
    expect(Object.keys(await valeurs(s))).toEqual([a]);
  });
});

// ── Après ────────────────────────────────────────────────────────────────────

describe("ce qui arrive après la publication ne change pas la ligne", () => {
  async function publiee(plus: Record<string, unknown> = {}) {
    const numeroSiren = siren();
    const a = await fiche({ siren: numeroSiren });
    const s = await session({ clientId: a, ...plus });
    const inscrits = await inscrireN(6, s, { clientId: a });
    await publier();
    const avant = await lignes(s);
    expect(avant).toHaveLength(1);
    const intacte = async () => {
      await publier(J(200));
      expect(await lignes(s)).toEqual(avant);
    };
    return { a, s, siren: numeroSiren, inscrits, intacte };
  }
  const CHIFFRES = { phrase: "Formation réalisée", taux: 80, satisfaction: 4 };

  it("stagiaires effacés : la ligne reste, et se lit", async () => {
    const { a, s, inscrits, intacte } = await publiee();
    await prisma.trainee.updateMany({
      where: { enrollments: { some: { id: { in: inscrits.slice(0, 3) } } } },
      data: { deletedAt: J(50) },
    });
    await intacte();
    expect(await vue(a, s)).toEqual(CHIFFRES);
  });

  it("dossier rouvert, taux corrigé : la ligne reste", async () => {
    const { a, s, inscrits, intacte } = await publiee();
    await prisma.sessionDossierEvenement.create({
      data: {
        sessionId: s,
        type: "reouverture",
        motif: "Correction d'essai, motif assez long",
        auteurNom: "Équipe",
      },
    });
    await prisma.enrollment.update({ where: { id: inscrits[0]! }, data: { tauxPresencePct: 10 } });
    await intacte();
    expect(await vue(a, s)).toEqual(CHIFFRES);
  });

  it("inter : tous les inscrits passent chez B. A ne voit plus la session, B n'a aucun chiffre", async () => {
    const { a, s, intacte } = await publiee({ interEntreprises: true, clientId: null });
    const b = await fiche();
    expect(await vue(a, s)).toEqual(CHIFFRES);
    await prisma.enrollment.updateMany({ where: { sessionId: s }, data: { clientId: b } });
    await intacte();
    expect(await vue(a, s)).toBeNull();
    expect(await vue(b, s)).toEqual(SANS_CHIFFRE);
  });

  it("bascule intra vers inter : aucune seconde publication", async () => {
    const { a, s, intacte } = await publiee();
    await prisma.trainingSession.update({ where: { id: s }, data: { interEntreprises: true } });
    await inscrireN(5, s, { clientId: await fiche() });
    await intacte();
    expect(await vue(a, s)).toEqual(CHIFFRES);
  });

  it("statut quitté : plus rien n'est montré, ni phrase ni chiffre", async () => {
    const { a, s } = await publiee();
    await prisma.trainingSession.update({ where: { id: s }, data: { statut: "annulee" } });
    // Une session annulée seule n'est plus une prestation.
    expect(await vue(a, s)).toBeNull();
  });

  const fusionner = (absorbeId: string, absorbantId: string, sirenAbsorbeAvant: string) =>
    prisma.clientFusion.create({
      data: { absorbeId, absorbantId, parAdminId: randomUUID(), motif: "Essai", sirenAbsorbeAvant },
    });

  it("fiche fusionnée : la ligne reste à l'ancienne fiche et se lit depuis la nouvelle", async () => {
    const { a, s, siren: commun, intacte } = await publiee();
    const c = await fiche({ siren: commun });
    await fusionner(a, c, commun);
    await intacte();
    expect(await vue(c, s)).toEqual(CHIFFRES);
  });

  it("deux lignes pour une session après une fusion : aucun chiffre, jamais d'addition", async () => {
    const commun = siren();
    const [a, b] = [await fiche({ siren: commun }), await fiche({ siren: commun })];
    const s = await session({ interEntreprises: true });
    await inscrireN(5, s, { clientId: a });
    await inscrireN(5, s, { clientId: b });
    await publier();
    expect(await lignes(s)).toHaveLength(2);
    await fusionner(b, a, commun);
    expect(await vue(a, s)).toEqual(SANS_CHIFFRE);
  });

  it("une fiche déjà fusionnée publie sous sa fiche principale, en une ligne", async () => {
    const commun = siren();
    const [a, b] = [await fiche({ siren: commun }), await fiche({ siren: commun })];
    await fusionner(b, a, commun);
    const s = await session({ interEntreprises: true });
    await inscrireN(3, s, { clientId: a });
    await inscrireN(3, s, { clientId: b });
    await publier();
    expect(await valeurs(s)).toEqual({ [a]: [80, 6, 40, 6] });
  });

  it("publiée avant que la fiche soit cette entreprise : aucun chiffre", async () => {
    const { a, s } = await publiee({ createdAt: new Date("2041-01-01") });
    // Le SIREN change bien après la publication ; la session, elle, date d'après.
    await prisma.activityLog.create({
      data: {
        action: "qualiopi.client.siren_change",
        targetType: "Client",
        targetId: a,
        changes: { sirenAvant: "111111111", sirenApres: "222222222" },
        createdAt: new Date("2040-01-01"),
      },
    });
    expect(await vue(a, s)).toEqual(SANS_CHIFFRE);
  });
});

// ── La lecture ───────────────────────────────────────────────────────────────

describe("qui lit quoi", () => {
  it("chacune sa ligne ; la facturation rien, et sans interroger la table ; les trois autres, oui", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const s = await session({ interEntreprises: true });
    await inscrireN(5, s, { clientId: a });
    await inscrireN(5, s, { clientId: b, taux: 60, note: 2 });
    await publier();
    const lectures = () => d.lues.filter((m) => m === "EspaceClientRestitution").length;
    d.lues.length = 0;
    expect(await vue(a, s, "facturation")).toEqual({
      phrase: null,
      taux: null,
      satisfaction: undefined,
    });
    expect(d.lues).toContain("TrainingSession");
    expect(lectures()).toBe(0);
    for (const role of ["responsable", "formation_rh", "lecteur"]) {
      expect(await vue(a, s, role), role).toMatchObject({ taux: 80, satisfaction: 4 });
      expect(await vue(b, s, role), role).toMatchObject({ taux: 60, satisfaction: 2 });
    }
    expect(lectures()).toBe(6);
  });

  it("table absente : lecture sans chiffre, tâche sans erreur ; toute autre panne remonte", async () => {
    const a = await fiche();
    const s = await session({ clientId: a });
    await inscrireN(5, s);
    const renommer = (de: string, vers: string) =>
      prisma.$executeRawUnsafe(`ALTER TABLE "${de}" RENAME TO "${vers}"`);
    await renommer("espace_client_restitutions", "ecr_de_cote");
    try {
      expect(await vue(a, s)).toEqual(SANS_CHIFFRE);
      expect(await publier()).toMatchObject({ etat: "table_absente", erreurs: 0 });
    } finally {
      await renommer("ecr_de_cote", "espace_client_restitutions");
    }
    d.panne = "EspaceClientRestitution";
    await expect(vue(a, s)).rejects.toThrow("panne");
    await expect(publier()).rejects.toThrow("panne");
    d.panne = "";
  });
});

// ── La table ─────────────────────────────────────────────────────────────────

describe("la table refuse ce qu'elle doit refuser", () => {
  /** Écrit puis ANNULE : le nom de la contrainte violée, ou « admis ». */
  const essayer = (plus: Record<string, unknown>): Promise<string> =>
    prisma
      .$transaction(async (tx) => {
        await tx.espaceClientRestitution.create({
          data: { sessionId: randomUUID(), clientId: randomUUID(), ...plus },
        });
        throw new Error("admis");
      })
      .then(
        () => "",
        (e: Error) => /espace_client_restitutions_(\w+)_check/.exec(e.message)?.[1] ?? e.message,
      );

  it.each([
    ["presence_seuil", { presencePct: 80, presenceEffectif: 4 }],
    ["presence_paire", { presencePct: 80 }],
    ["presence_paire", { presenceEffectif: 5 }],
    ["presence", { presencePct: 100, presenceEffectif: 5 }],
    ["presence", { presencePct: 4, presenceEffectif: 5 }],
    ["satisfaction_seuil", { satisfactionDixiemes: 40, satisfactionEffectif: 4 }],
    ["satisfaction_paire", { satisfactionDixiemes: 40 }],
    ["satisfaction_paire", { satisfactionEffectif: 5 }],
    ["satisfaction", { satisfactionDixiemes: 50, satisfactionEffectif: 5 }],
    ["satisfaction", { satisfactionDixiemes: 11, satisfactionEffectif: 5 }],
  ])("CHECK %s : %o", async (contrainte, plus) => {
    expect(await essayer(plus)).toBe(contrainte);
  });

  it.each([
    {},
    { presencePct: 95, presenceEffectif: 5 },
    { satisfactionDixiemes: 12, satisfactionEffectif: 5 },
  ])("admis : %o", async (plus) => {
    expect(await essayer(plus)).toBe("admis");
  });

  it("UPDATE, DELETE et TRUNCATE sont refusés, même sous le drapeau d'effacement", async () => {
    const geste = (drapeau: boolean, sql: string) => {
      const f = async (tx: unknown): Promise<never> => {
        const db = tx as typeof prisma;
        await db.espaceClientRestitution.create({
          data: { sessionId: randomUUID(), clientId: randomUUID() },
        });
        await db.$executeRawUnsafe(sql);
        throw new Error("permis");
      };
      const joue: Promise<unknown> = drapeau
        ? executerSousDrapeauEffacement(prisma, f as never)
        : prisma.$transaction(f);
      return joue.then(
        () => "",
        (e: Error) => /ajout seul \(\w+ refusé\)|permis/.exec(e.message)?.[0] ?? e.message,
      );
    };
    for (const drapeau of [false, true]) {
      expect(await geste(drapeau, `UPDATE ${TABLE} SET "presence_pct" = 50`)).toBe(
        "ajout seul (UPDATE refusé)",
      );
      expect(await geste(drapeau, `DELETE FROM ${TABLE}`)).toBe("ajout seul (DELETE refusé)");
      expect(await geste(drapeau, `TRUNCATE ${TABLE}`)).toBe("ajout seul (TRUNCATE refusé)");
    }
  });
});
