/**
 * Espace client (ADR 0086, lots L7 et L9) : lire et télécharger, contre un vrai Postgres migré, par la VRAIE route
 * et les vrais services. Seuls sont doublés le stockage des fichiers, le compteur de débit et la panne du
 * journal, qui se commandent. Sans `DATABASE_URL`, il ÉCHOUE. Rangé ici, car Gate D joue ce dossier.
 */
import { createHash, randomInt, randomUUID } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  existe: vi.fn(),
  signer: vi.fn(),
  debit: vi.fn(),
  journalEnPanne: false,
  informesDepuis: null as Date | null,
}));
vi.mock("@/server/qualiopi/espace-client/information-stagiaires", () => ({
  get INFORMATION_STAGIAIRES_DEPUIS() {
    return d.informesDepuis;
  },
}));
vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({
  default: () => ({ auth: async () => null, handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
  AuthError: class extends Error {},
  CredentialsSignin: class extends Error {},
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@/lib/rate-limit", async (o) => ({
  ...(await o<typeof import("@/lib/rate-limit")>()),
  checkRateLimit: d.debit,
}));
vi.mock("@/lib/r2-storage", async (o) => ({
  ...(await o<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  existsInR2: d.existe,
  getSignedUrlR2: d.signer,
}));
vi.mock("@/server/espace-client/acces/journal", async (o) => {
  const vrai = await o<typeof import("@/server/espace-client/acces/journal")>();
  return {
    ...vrai,
    tracerAcces: async (...a: Parameters<typeof vrai.tracerAcces>) => {
      if (d.journalEnPanne) throw new Error("journal en panne");
      return vrai.tracerAcces(...a);
    },
  };
});

/** GARDE : ce test écrit et supprime. Base locale jetable seulement. */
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
process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);

const { prisma } = await import("../../../src/lib/prisma");
const { hashEmailForLookup } = await import("../../../src/lib/security/email-hash");
const { SITE_URL } = await import("../../../src/lib/site-url");
const { hacherToken } = await import("../../../src/server/qualiopi/tokens/hacher-token");
const { nouveauJeton } = await import("../../../src/server/espace-client/acces/regles");
const { CLE_ESPACE_CLIENT } = await import("../../../src/server/espace-client/interrupteur");
const R = await import("../../../src/server/espace-client/routes");
const T = await import("../../../src/server/espace-client/lecture/types");
const { lirePerimetre, REGLE_SANS_PIECE_DEPUIS } =
  await import("../../../src/server/espace-client/lecture/perimetre");
const { lireMesPieces, lireMaPrestation } =
  await import("../../../src/server/espace-client/lecture/pieces");
const { lireMesPrestations } =
  await import("../../../src/server/espace-client/lecture/prestations");
const { lireMonCompte } = await import("../../../src/server/espace-client/lecture/compte");
const { CODE_ALERTE_PERIMETRE } =
  await import("../../../src/server/espace-client/lecture/alerte-perimetre");
const Bornes = await import("../../../src/server/qualiopi/espace-client/perimetre-espace-client");
const { GET } = await import(
  /* @vite-ignore */ "../../../src/app/[locale]/espace-client/pieces/[genre]/[id]/route"
);

type Role = "responsable" | "facturation" | "formation_rh" | "lecteur";
type Genre = "devis" | "facture" | "document" | "document_projet";
interface Piece {
  readonly genre: Genre;
  readonly id: string;
}

// ── Le décor ─────────────────────────────────────────────────────────────────

const MARQUE = `ec-lecture-${Date.now()}`;
/** Une facture de place se reconnaît au SIREN : chaque essai a les siens. */
const siren = () => String(randomInt(100_000_000, 999_999_999));
const clients: string[] = [];
const sessions: string[] = [];
let formationId = "";
let reglageDAvant: { value: unknown } | null = null;
let n = 0;
const numero = () => `${MARQUE}-${++n}`;

async function fiche(plus: Record<string, unknown> = {}): Promise<string> {
  const { id } = await prisma.client.create({
    data: { numero: numero(), type: "entreprise", raisonSociale: "Société d'essai", ...plus },
  });
  clients.push(id);
  return id;
}

async function membre(clientId: string, role: Role = "responsable") {
  const email = `${randomUUID()}@exemple.invalid`;
  const emailHash = hashEmailForLookup(email) as string;
  const contact = await prisma.clientContact.create({
    data: {
      clientId,
      nom: "Camille Dupré",
      origine: "saisie",
      adresses: { create: { email, emailHash, nature: "pro" } },
    },
  });
  const m = await prisma.espaceClientMembre.create({
    data: { clientId, contactId: contact.id, emailHash, role },
  });
  const jeton = nouveauJeton();
  const { id: sessionId } = await prisma.espaceClientSession.create({
    data: {
      membreId: m.id,
      tokenHash: hacherToken(jeton),
      expiresAt: new Date(Date.now() + 86_400_000),
    },
  });
  const personne = "Camille Dupré";
  const entreprise = "Société d'essai";
  return { sessionId, membreId: m.id, clientId, role, jeton, email, personne, entreprise };
}
type Membre = Awaited<ReturnType<typeof membre>>;

const document = async (type: string, plus: Record<string, unknown> = {}): Promise<Piece> => {
  const { id } = await prisma.documentGenere.create({
    data: {
      type,
      numero: numero(),
      hashSha256: "0".repeat(64),
      suppressionPrevueAt: new Date("2031-01-01"),
      ...plus,
    } as never,
  });
  return { genre: "document", id };
};

async function devis(clientId: string, plus: Record<string, unknown> = {}): Promise<Piece> {
  const pdf = await document("devis", { clientId });
  const { id } = await prisma.devis.create({
    data: {
      numero: numero(),
      clientId,
      statut: "envoye",
      lignes: [],
      montantTotalHtCents: 1000,
      mentionTva: "TVA 20 %",
      dateValidite: new Date("2027-06-01"),
      documentGenereId: pdf.id,
      ...plus,
    } as never,
  });
  return { genre: "devis", id };
}

async function facture(plus: Record<string, unknown>): Promise<Piece> {
  const pdf = await document(plus["avoirDeId"] ? "avoir" : "facture");
  const { id } = await prisma.factureFormation.create({
    data: {
      numero: numero(),
      destinataire: "entreprise",
      destinataireNom: "Société d'essai",
      montantHtCents: 1000,
      statut: "emise",
      emiseAt: new Date(),
      documentId: pdf.id,
      ...plus,
    } as never,
  });
  return { genre: "facture", id };
}

async function session(plus: Record<string, unknown>): Promise<string> {
  const { id } = await prisma.trainingSession.create({
    data: {
      numero: numero(),
      titreSession: "Session d'essai",
      formationId,
      dateDebut: new Date("2026-12-28T08:00:00Z"),
      dateFin: new Date("2026-12-28T16:00:00Z"),
      modalite: "presentiel",
      montantHtCents: 100_000,
      nbParticipantsPrevus: 5,
      ...plus,
    } as never,
  });
  sessions.push(id);
  return id;
}

/** Une convention naît toujours d'une session : ici, intra, de cette entreprise, avec un inscrit informé. */
async function convention(clientId: string, plus: Record<string, unknown> = {}): Promise<Piece> {
  const sessionId = (plus["sessionId"] as string | undefined) ?? (await session({ clientId }));
  await informer(sessionId);
  return document("convention", { clientId, ...plus, sessionId });
}

/** Un inscrit qui a reçu sa convocation, sans certificat. */
async function informer(sessionId: string): Promise<void> {
  const t = await prisma.trainee.create({
    data: { nom: "Essai", prenom: "Alix", email: `${numero()}@exemple.invalid` },
  });
  await prisma.enrollment.create({
    data: { sessionId, traineeId: t.id, financementType: "opco" },
  });
  await convoquer(sessionId, t.id);
}

/** La trace de l'envoi au journal des e-mails, pour l'inscription de ce stagiaire. */
async function tracerEnvoi(
  sessionId: string,
  traineeId: string,
  plus: Record<string, unknown> = {},
): Promise<void> {
  const inscrit = await prisma.enrollment.findFirst({
    where: { sessionId, traineeId },
    select: { id: true },
  });
  if (inscrit === null) return;
  await prisma.emailLog.create({
    data: {
      template: "qualiopi-convocation",
      recipient: `${MARQUE}@exemple.invalid`,
      entityType: "Enrollment",
      entityId: inscrit.id,
      status: "sent",
      sentAt: new Date("2027-01-06T08:00:00Z"),
      createdAt: new Date("2027-01-06T08:00:00Z"),
      ...plus,
    } as never,
  });
}

/** La convocation de ce stagiaire pour cette session, partie : sa preuve d'information. */
async function convoquer(
  sessionId: string,
  traineeId: string,
  plus: Record<string, unknown> = {},
  envoi: Record<string, unknown> | null = {},
): Promise<void> {
  await document("convocation", {
    sessionId,
    traineeId,
    envoyeAt: new Date(),
    createdAt: new Date("2027-01-05T08:00:00Z"),
    ...plus,
  });
  if (envoi !== null) await tracerEnvoi(sessionId, traineeId, envoi);
}

/** Une inscription, informée, et son certificat de réalisation. */
async function inscrire(sessionId: string, clientId: string | null = null, informe = true) {
  const t = await prisma.trainee.create({
    data: { nom: "Essai", prenom: "Alix", email: `${numero()}@exemple.invalid` },
  });
  const { id } = await prisma.enrollment.create({
    data: { sessionId, traineeId: t.id, clientId, financementType: "opco", tauxPresencePct: 40 },
  });
  if (informe) await convoquer(sessionId, t.id);
  const certificat = await document("certificat_realisation", { sessionId, traineeId: t.id });
  return { id, traineeId: t.id, certificat };
}

const trace = (action: string, targetType: string, targetId: string, changes: object, le?: Date) =>
  prisma.activityLog.create({
    data: { action, targetType, targetId, changes, ...(le ? { createdAt: le } : {}) },
  });

// ── Les gestes ───────────────────────────────────────────────────────────────

const URL_SIGNEE = "https://stockage.invalid/signee";

async function ouvrir(m: Membre, p: { genre: string; id: string }, suite = "", locale = "fr") {
  const url = `${SITE_URL}${R.CHEMIN_ESPACE_CLIENT}/pieces/${p.genre}/${p.id}${suite}`;
  const requete = new NextRequest(url, { headers: { cookie: `${R.COOKIE_SESSION}=${m.jeton}` } });
  const reponse = await GET(requete, {
    params: Promise.resolve({ locale, genre: p.genre, id: p.id }),
  });
  return {
    statut: reponse.status,
    vers: reponse.headers.get("location"),
    entetes: Object.fromEntries(reponse.headers),
    corps: Buffer.from(await reponse.arrayBuffer()).toString("latin1"),
  };
}
const ECHEC = `${SITE_URL}${T.CHEMIN_DOCUMENTS_ECHEC}`;

const cle = (p: Piece) => `${p.genre}/${p.id}`;
async function listees(m: Membre): Promise<string[]> {
  const lues = await lireMesPieces(m);
  if (lues === null) throw new Error("périmètre attendu");
  return lues.pieces.map(cle).sort();
}
/** Les pièces de `candidates` que la route sert vraiment. */
async function servies(m: Membre, candidates: readonly Piece[]): Promise<string[]> {
  const out: string[] = [];
  for (const p of candidates) {
    const r = await ouvrir(m, p);
    // 200 : les octets d'un document de projet ; 302 : l'adresse signée de toute autre pièce.
    const servie = p.genre === "document_projet" ? 200 : 302;
    expect([servie, 404], `${cle(p)} : ${r.statut} ${r.vers}`).toContain(r.statut);
    if (r.statut === servie) out.push(cle(p));
  }
  return out.sort();
}
const ouvertures = (m: Membre) =>
  prisma.espaceClientJournal.findMany({
    where: { membreId: m.membreId, action: "piece_ouverte" },
    select: { pieceType: true, pieceId: true, clientId: true, acteurType: true, acteurId: true },
  });

let erreurs: ReturnType<typeof vi.spyOn>;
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
const regler = (etat: string) =>
  prisma.setting.upsert({
    where: { key: CLE_ESPACE_CLIENT },
    create: { key: CLE_ESPACE_CLIENT, value: { etat } },
    update: { value: { etat } },
  });
beforeEach(async () => {
  await regler("ouvert");
  d.journalEnPanne = false;
  // Informés avant toutes les sessions d'ici : la borne a ses propres essais, plus bas.
  d.informesDepuis = new Date("2026-01-01");
  d.existe.mockReset().mockResolvedValue(true);
  d.signer.mockReset().mockResolvedValue(URL_SIGNEE);
  d.debit.mockReset().mockResolvedValue({ allowed: true });
  erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => erreurs.mockRestore());

afterAll(async () => {
  verifierBaseJetable();
  const dans = { clientId: { in: clients } };
  const marque = { startsWith: MARQUE };
  await prisma.$transaction(async (tx) => {
    // Journaux en ajout seul, clés étrangères RESTRICT : les déclencheurs se taisent le temps du ménage.
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.espaceClientJournal.deleteMany({ where: dans });
    await tx.espaceClientSession.deleteMany({ where: { membre: dans } });
    await tx.espaceClientMembre.deleteMany({ where: dans });
    await tx.clientContactAdresse.deleteMany({ where: { contact: dans } });
    await tx.clientContact.deleteMany({ where: dans });
    await tx.clientFusionElement.deleteMany({
      where: { fusion: { absorbantId: { in: clients } } },
    });
    await tx.clientFusion.deleteMany({ where: { absorbantId: { in: clients } } });
    await tx.documentSignature.deleteMany({ where: { documentGenere: { numero: marque } } });
    await tx.documentSignatureToken.deleteMany({ where: { documentGenere: { numero: marque } } });
    await tx.factureFormation.deleteMany({ where: { numero: marque } });
    await tx.emailLog.deleteMany({ where: { recipient: `${MARQUE}@exemple.invalid` } });
    await tx.enrollment.deleteMany({ where: { sessionId: { in: sessions } } });
    await tx.projetDevis.deleteMany({ where: dans });
    const documents = await tx.documentProjet.findMany({ where: dans, select: { id: true } });
    const deCesDocuments = { documentId: { in: documents.map((x) => x.id) } };
    await tx.documentProjetContenu.deleteMany({ where: deCesDocuments });
    await tx.documentProjet.deleteMany({ where: dans });
    await tx.projetSuivi.deleteMany({ where: { projet: dans } });
    await tx.coachingSession.deleteMany({ where: { devis: { numero: marque } } });
    await tx.devis.deleteMany({ where: { numero: marque } });
    await tx.documentGenere.deleteMany({ where: { numero: marque } });
    await tx.trainingSession.deleteMany({ where: { id: { in: sessions } } });
    await tx.projet.deleteMany({ where: { numero: marque } });
    await tx.formation.deleteMany({ where: { slug: marque } });
    await tx.offreSite.deleteMany({ where: { code: MARQUE } });
    await tx.trainee.deleteMany({ where: { email: marque } });
    await tx.alerteSysteme.deleteMany({ where: { cibleId: { in: clients } } });
    await tx.activityLog.deleteMany({ where: { targetId: { in: [...clients, ...sessions] } } });
    await tx.client.deleteMany({ where: { id: { in: clients } } });
  });
  await prisma.setting.deleteMany({ where: { key: CLE_ESPACE_CLIENT } });
  if (reglageDAvant) {
    await prisma.setting.create({
      data: { key: CLE_ESPACE_CLIENT, value: reglageDAvant.value as never },
    });
  }
  await prisma.$disconnect();
});

// ── Deux entreprises ─────────────────────────────────────────────────────────

/** Tout ce qu'une entreprise possède : une session intra, sa part d'une session inter, un devis. */
async function pieces(clientId: string, sirenDuClient: string, inter: string) {
  const intra = await session({ clientId, statut: "realisee" });
  const salarie = await inscrire(intra);
  const enInter = await inscrire(inter, clientId);
  const libre = await facture({ clientId, sessionId: intra });
  const place = await facture({
    sessionId: inter,
    enrollmentId: enInter.id,
    destinataireSiret: `${sirenDuClient}00011`,
  });
  return {
    intra,
    enInter,
    vues: {
      devis: await devis(clientId),
      factures: [libre, place, await facture({ clientId, avoirDeId: place.id })],
      conventions: [
        await document("convention", { clientId, sessionId: intra }),
        await document("programme", { sessionId: intra }),
        await document("programme", { clientId, sessionId: inter }),
      ],
      certificat: salarie.certificat,
    },
    jamais: [
      enInter.certificat,
      // Elle nomme tous les inscrits, ceux de l'autre entreprise compris.
      await document("convention", { clientId, sessionId: inter }),
      await document("attestation", { sessionId: intra, traineeId: salarie.traineeId }),
      await document("attestation_partielle", { sessionId: intra, traineeId: salarie.traineeId }),
      await document("emargement", { sessionId: intra, clientId }),
      await document("convocation", { sessionId: intra, clientId }),
      await devis(clientId, { statut: "brouillon" }),
      await facture({ clientId, statut: "brouillon" }),
      await facture({ clientId, destinataire: "opco" }),
      await facture({ clientId, destinataire: "stagiaire" }),
    ],
  };
}
type Pieces = Awaited<ReturnType<typeof pieces>>;
const visibles = (p: Pieces): Piece[] => [
  p.vues.devis,
  ...p.vues.factures,
  ...p.vues.conventions,
  p.vues.certificat,
];

describe("deux entreprises, une session inter commune", () => {
  let a = "";
  let deA: Pieces;
  let deB: Pieces;
  let toutes: Piece[] = [];
  let membreA: Membre;
  let membreB: Membre;

  beforeAll(async () => {
    const [sA, sB] = [siren(), siren()];
    a = await fiche({ siren: sA });
    const b = await fiche({ siren: sB });
    const inter = await session({ interEntreprises: true, clientId: a });
    deA = await pieces(a, sA, inter);
    deB = await pieces(b, sB, inter);
    toutes = [deA, deB].flatMap((p) => [...visibles(p), ...p.jamais]);
    membreA = await membre(a);
    membreB = await membre(b);
  });

  it("chacune liste ses pièces, toutes, et rien d'autre", async () => {
    expect(await listees(membreA)).toEqual(visibles(deA).map(cle).sort());
    expect(await listees(membreB)).toEqual(visibles(deB).map(cle).sort());
  });

  it("par adresse directe, la route sert exactement ce que la liste montre", async () => {
    expect(await servies(membreA, toutes)).toEqual(visibles(deA).map(cle).sort());
    expect(await servies(membreB, toutes)).toEqual(visibles(deB).map(cle).sort());
  });

  it("chaque rôle : les familles de la matrice, en liste comme par adresse directe", async () => {
    const { devis: dv, factures, conventions, certificat } = deA.vues;
    const attendu: Record<Role, Piece[]> = {
      responsable: visibles(deA),
      facturation: [dv, ...factures, ...conventions],
      formation_rh: [...conventions, certificat],
      lecteur: [],
    };
    for (const [role, siennes] of Object.entries(attendu)) {
      const m = await membre(a, role as Role);
      expect(await listees(m), role).toEqual(siennes.map(cle).sort());
      expect(await servies(m, toutes), role).toEqual(siennes.map(cle).sort());
    }
  });

  it("pièce de B, absente, mal formée, genre inconnu : la même réponse, sans trace", async () => {
    const avant = await ouvertures(membreA);
    const absente = await ouvrir(membreA, { genre: "document", id: randomUUID() });
    expect(absente.statut).toBe(404);
    expect(absente.entetes).toMatchObject({
      "cache-control": "private, no-store",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex, nofollow",
    });
    for (const p of [
      deB.vues.devis,
      deB.vues.certificat,
      ...deB.vues.factures,
      ...deA.jamais,
      { genre: "document", id: "pas-un-uuid" },
      { genre: "session", id: deA.intra },
      // Un identifiant juste, sous le mauvais genre.
      { genre: "facture", id: deA.vues.devis.id },
    ]) {
      expect(await ouvrir(membreA, p), `${p.genre}/${p.id}`).toEqual(absente);
    }
    expect(await ouvertures(membreA)).toEqual(avant);
    await regler("eteint");
    // Éteint : réponse brute comme partout dans l'espace ; la page « Page introuvable » n'existe qu'ouvert.
    expect(await ouvrir(membreA, deA.vues.devis)).toEqual({
      statut: 404,
      vers: null,
      corps: "not found",
      entetes: {
        "cache-control": "private, no-store",
        "content-type": "text/plain; charset=utf-8",
        "referrer-policy": "no-referrer",
        "x-robots-tag": "noindex, nofollow",
      },
    });
    expect(await ouvertures(membreA)).toEqual(avant);
  });

  it("prestations : la session inter montre une seule inscription à chacune, aucun taux", async () => {
    for (const m of [membreA, membreB]) {
      const lues = await lireMesPrestations(m);
      const vues = lues!.prestations.flatMap((p) => p.sessions);
      expect(vues.map((s) => s.nbInscrits)).toEqual([1, 1]);
      expect(vues.map((s) => s.presence?.taux ?? null)).toEqual([null, null]);
      expect(vues.map((s) => s.satisfaction)).toEqual([undefined, undefined]);
      expect(vues.some((s) => s.presence?.phrase === "Formation réalisée")).toBe(true);
    }
  });

  it("une prestation s'ouvre par son adresse, celle de l'autre non", async () => {
    const cles = async (m: Membre) =>
      (await lireMesPrestations(m))!.prestations.map(
        (p) => T.cheminPrestation(p.cle).split("/")[4]!,
      );
    const deChezA = await cles(membreA);
    expect(deChezA).toContain(`session-${deA.intra}`);
    const ouverte = await lireMaPrestation(membreA, `session-${deA.intra}`);
    expect(ouverte?.pieces.map(cle).sort()).toEqual(
      [deA.vues.factures[0]!, ...deA.vues.conventions.slice(0, 2), deA.vues.certificat]
        .map(cle)
        .sort(),
    );
    for (const segment of [`session-${deB.intra}`, `session-${randomUUID()}`, "session", ""]) {
      expect(await lireMaPrestation(membreA, segment), segment).toBeNull();
    }
  });
});

// ── Les stagiaires sont informés d'abord (Q1) ────────────────────────────────

describe("pièces au nom des stagiaires", () => {
  /** Une entreprise, une session intra et une place en inter, qui commencent à `debut`. */
  async function decor(debut: string) {
    const s = siren();
    const a = await fiche({ siren: s });
    const dates = { dateDebut: new Date(debut), dateFin: new Date(Date.parse(debut) + 3_600_000) };
    const intra = await session({ clientId: a, statut: "realisee", ...dates });
    const inter = await session({ interEntreprises: true, ...dates });
    const { certificat } = await inscrire(intra);
    const place = await inscrire(inter, a);
    // Un certificat de session inter est toujours remis autrement : il a ses propres essais.
    await prisma.documentGenere.delete({ where: { id: place.certificat.id } });
    const deSession = await facture({ clientId: a, sessionId: intra });
    const dePlace = await facture({
      sessionId: inter,
      enrollmentId: place.id,
      destinataireSiret: `${s}00011`,
    });
    // Un avoir ne porte pas la session : elle se lit sur sa facture d'origine.
    const avoirs = [
      await facture({ clientId: a, avoirDeId: deSession.id }),
      await facture({ clientId: a, avoirDeId: dePlace.id }),
    ];
    return {
      a,
      intra,
      nominatives: [
        await document("convention", {
          clientId: a,
          sessionId: intra,
          statutSignature: "en_attente",
        }),
        await document("convention_tripartite", { clientId: a, sessionId: intra }),
        certificat,
      ],
      facturesNominatives: [deSession, dePlace, ...avoirs],
      libres: [
        await devis(a),
        await facture({ clientId: a }),
        await document("programme", { clientId: a, sessionId: intra }),
      ],
      jamais: await Promise.all(
        ["attestation", "emargement", "convocation"].map((type) =>
          document(type, { clientId: a, sessionId: intra }),
        ),
      ),
    };
  }
  type Decor = Awaited<ReturnType<typeof decor>>;

  /** La liste, la page de la prestation et la route, sur le même décor. */
  async function verifier(x: Decor, ouvertes: boolean) {
    const m = await membre(x.a);
    const lues = (await lireMesPieces(m))!;
    const montrees = [...x.libres, ...x.facturesNominatives, ...(ouvertes ? x.nominatives : [])];
    expect(lues.pieces.map(cle).sort()).toEqual(montrees.map(cle).sort());
    expect(lues.remisAutrement).toBe(!ouvertes);

    const servable = new Map(lues.pieces.map((p) => [p.id, p.servable]));
    expect(x.libres.map((p) => servable.get(p.id))).toEqual([true, true, true]);
    expect(x.facturesNominatives.map((p) => servable.get(p.id))).toEqual(
      x.facturesNominatives.map(() => ouvertes),
    );
    expect(lues.pieces.filter((p) => p.signature?.etat === "a_signer")).toHaveLength(
      ouvertes ? 1 : 0,
    );

    // Par adresse directe, identifiant connu.
    for (const p of x.libres) expect((await ouvrir(m, p)).vers, cle(p)).toBe(URL_SIGNEE);
    for (const p of x.nominatives) {
      expect((await ouvrir(m, p)).statut, cle(p)).toBe(ouvertes ? 302 : 404);
    }
    for (const p of x.facturesNominatives) {
      expect((await ouvrir(m, p)).vers, cle(p)).toBe(ouvertes ? URL_SIGNEE : ECHEC);
    }
    for (const p of x.jamais) expect((await ouvrir(m, p)).statut, cle(p)).toBe(404);
    const servies = x.libres.length + (ouvertes ? 7 : 0);
    expect(await ouvertures(m)).toHaveLength(servies);
    expect(d.signer).toHaveBeenCalledTimes(servies);

    const ma = (await lireMaPrestation(m, `session-${x.intra}`))!;
    expect(ma.pieces.some((p) => p.type === "convention")).toBe(ouvertes);
    expect(ma.prestation.sessions[0]).toMatchObject({
      nomsOuverts: ouvertes,
      nbInscrits: ouvertes ? 1 : null,
    });
  }

  it("pas informés : aucune ne sort, même loin dans l'avenir ; devis, factures et programme restent", async () => {
    d.informesDepuis = null;
    await verifier(await decor("2099-01-01T08:00:00Z"), false);
  });

  it.each([
    ["la veille au soir, à Paris", "2027-01-31T22:59:59.999Z", false],
    ["le jour même, à minuit à Paris", "2027-01-31T23:00:00Z", true],
    ["le lendemain", "2027-02-02T08:00:00Z", true],
  ])("informés le 1er février, session commencée %s", async (_cas, debut, ouvertes) => {
    d.informesDepuis = new Date("2027-02-01");
    await verifier(await decor(debut), ouvertes);
  });

  it("chaque rôle : aucune pièce nominative ; le Lecteur, qui n'en voit jamais, n'en est pas averti", async () => {
    d.informesDepuis = null;
    const x = await decor("2027-02-01T08:00:00Z");
    for (const role of ["responsable", "facturation", "formation_rh", "lecteur"] as const) {
      const m = await membre(x.a, role);
      const lues = (await lireMesPieces(m))!;
      expect(lues.remisAutrement, role).toBe(role !== "lecteur");
      expect(await servies(m, x.nominatives), role).toEqual([]);
      const ids = lues.pieces.map((p) => p.id);
      expect(
        x.nominatives.filter((p) => ids.includes(p.id)),
        role,
      ).toEqual([]);
    }
  });

  it("la session avancée avant la date pendant la requête : 404, sans trace", async () => {
    d.informesDepuis = new Date("2027-02-01");
    const x = await decor("2027-02-01T08:00:00Z");
    const m = await membre(x.a);
    d.existe.mockImplementationOnce(async () => {
      await prisma.trainingSession.update({
        where: { id: x.intra },
        data: { dateDebut: new Date("2027-01-20T08:00:00Z") },
      });
      return true;
    });
    expect((await ouvrir(m, x.nominatives[0]!)).statut).toBe(404);
    expect(d.signer).not.toHaveBeenCalled();
    expect(await ouvertures(m)).toEqual([]);
  });
});

// ── Chaque inscrit informé, aucun effacé ni payant lui-même ──────────────────

describe("une pièce qui nomme les inscrits", () => {
  /** Une session intra à deux inscrits, sa convention et sa facture, plus une place facturée. */
  async function decor(dates: Record<string, unknown> = {}) {
    const s = siren();
    const a = await fiche({ siren: s });
    const intra = await session({ clientId: a, ...dates });
    const un = await inscrire(intra);
    const deux = await inscrire(intra, a, false);
    const convention = await document("convention", { clientId: a, sessionId: intra });
    const deSession = await facture({ clientId: a, sessionId: intra });
    const dePlace = await facture({
      sessionId: intra,
      enrollmentId: deux.id,
      destinataireSiret: `${s}00011`,
    });
    return { a, s, intra, un, deux, convention, deSession, dePlace };
  }
  type Decor = Awaited<ReturnType<typeof decor>>;

  /** La liste, le téléchargement et le bouton disent la même chose. */
  async function sorties(x: Decor) {
    const m = await membre(x.a);
    const lues = (await lireMesPieces(m))!;
    const servable = new Set(lues.pieces.filter((p) => p.servable).map(cle));
    const toutes = {
      convention: x.convention,
      certificatUn: x.un.certificat,
      certificatDeux: x.deux.certificat,
      factureDeSession: x.deSession,
      factureDePlace: x.dePlace,
    };
    const out: string[] = [];
    for (const [nom, p] of Object.entries(toutes)) {
      const r = await ouvrir(m, p);
      expect(servable.has(cle(p)), nom).toBe(r.vers === URL_SIGNEE);
      if (servable.has(cle(p))) out.push(nom);
    }
    return { out, remisAutrement: lues.remisAutrement };
  }
  const TOUTES = [
    "convention",
    "certificatUn",
    "certificatDeux",
    "factureDeSession",
    "factureDePlace",
  ];

  it("tous informés, aucun financement saisi : tout sort (NULL n'écarte rien)", async () => {
    const x = await decor();
    await convoquer(x.intra, x.deux.traineeId);
    await prisma.enrollment.updateMany({
      where: { sessionId: x.intra },
      data: { financementType: null },
    });
    expect(await sorties(x)).toEqual({ out: TOUTES, remisAutrement: false });
  });

  it.each([
    ["aucune convocation", null],
    ["convocation jamais partie", { envoyeAt: null }],
    ["convocation produite avant la phrase", { createdAt: new Date("2026-12-20T08:00:00Z") }],
  ])("un inscrit avec %s : seul le certificat de l'autre sort", async (_cas, plus) => {
    const x = await decor();
    if (plus !== null) await convoquer(x.intra, x.deux.traineeId, plus);
    expect(await sorties(x)).toEqual({ out: ["certificatUn"], remisAutrement: true });
  });

  it("la convocation d'une AUTRE session n'informe pas pour celle-ci", async () => {
    const x = await decor();
    await convoquer(await session({ clientId: x.a }), x.deux.traineeId);
    expect((await sorties(x)).out).toEqual(["certificatUn"]);
  });

  it("un inscrit parti sans avoir été informé ferme aussi la pièce de session", async () => {
    const x = await decor();
    await prisma.enrollment.update({
      where: { id: x.deux.id },
      data: { statut: "abandon", sortieAt: new Date(), sortieMotif: "Essai" },
    });
    expect((await sorties(x)).out).toEqual(["certificatUn"]);
  });

  it("inscrit effacé : ni convention, ni facture de session, ni facture de sa place", async () => {
    const x = await decor();
    await convoquer(x.intra, x.deux.traineeId);
    await prisma.trainee.update({
      where: { id: x.deux.traineeId },
      data: { deletedAt: new Date() },
    });
    expect(await sorties(x)).toEqual({ out: ["certificatUn"], remisAutrement: true });
  });

  it.each([
    ["CPF sur l'inscription", { financementType: "cpf" as const }, null],
    ["CPF sur la session, rien sur l'inscription", { financementType: null }, "cpf" as const],
  ])("%s : ni convention ni facture de session", async (_cas, inscription, deLaSession) => {
    const x = await decor();
    await convoquer(x.intra, x.deux.traineeId);
    await prisma.enrollment.update({ where: { id: x.deux.id }, data: inscription });
    await prisma.trainingSession.update({
      where: { id: x.intra },
      data: { financementType: deLaSession },
    });
    const { out } = await sorties(x);
    expect(out).not.toContain("convention");
    expect(out).not.toContain("factureDeSession");
    expect(out).toContain("certificatUn");
  });

  it("facture au nom d'un stagiaire : ni convention ni facture de session", async () => {
    const x = await decor();
    await convoquer(x.intra, x.deux.traineeId);
    await facture({ sessionId: x.intra, enrollmentId: x.deux.id, destinataire: "stagiaire" });
    const { out } = await sorties(x);
    expect(out).toEqual(["certificatUn", "factureDePlace"]);
  });

  it("fiche absorbée au même SIREN : la règle vaut aussi pour ses sessions", async () => {
    const commun = siren();
    const a = await fiche({ siren: commun });
    const c = await fiche({ siren: commun });
    await prisma.clientFusion.create({
      data: {
        absorbantId: a,
        absorbeId: c,
        parAdminId: randomUUID(),
        motif: "essai",
        sirenAbsorbeAvant: commun,
      },
    });
    const intra = await session({ clientId: c });
    await inscrire(intra);
    const deux = await inscrire(intra, c, false);
    const convention = await document("convention", { clientId: c, sessionId: intra });
    const m = await membre(a);
    expect(await servies(m, [convention])).toEqual([]);
    await convoquer(intra, deux.traineeId);
    expect(await servies(m, [convention])).toEqual([cle(convention)]);
  });
});

// ── Employeurs et sessions qui changent ──────────────────────────────────────

// ── Session reportée, vide, inter, envoi non arrivé (REFONTE-472) ────────────

/** Liste et téléchargement d'une même pièce, plus la phrase. */
async function lu(m: Membre, p: Piece) {
  const lues = (await lireMesPieces(m))!;
  const ligne = lues.pieces.find((x) => x.id === p.id);
  const route = await ouvrir(m, p);
  return {
    listee: ligne !== undefined,
    servable: ligne?.servable ?? false,
    servie: route.vers === URL_SIGNEE,
    remisAutrement: lues.remisAutrement,
  };
}
const FERMEE = { servable: false, servie: false, remisAutrement: true };
const OUVERTE = { listee: true, servable: true, servie: true };

/** Une session intra, deux pièces au niveau de la session. */
async function deSession(a: string, plus: Record<string, unknown> = {}) {
  const intra = await session({ clientId: a, ...plus });
  return {
    intra,
    convention: await document("convention", { clientId: a, sessionId: intra }),
    facture: await facture({ clientId: a, sessionId: intra }),
  };
}

describe("session reportée, ou sans aucun inscrit", () => {
  it.each(["avec un devis", "seule"])(
    "reportée (%s) : ni convention ni facture de session",
    async (cas) => {
      const a = await fiche();
      const d1 =
        cas === "avec un devis"
          ? { devisId: (await devis(a)).id }
          : ({} as Record<string, unknown>);
      const x = await deSession(a, d1);
      const un = await inscrire(x.intra);
      const m = await membre(a);
      expect(await lu(m, x.convention)).toMatchObject(OUVERTE);
      // Le report : l'inscrit part sur la nouvelle session, l'ancienne n'en a plus aucun.
      const nouvelle = await session({ clientId: a, sessionReporteeId: x.intra });
      await prisma.enrollment.update({ where: { id: un.id }, data: { sessionId: nouvelle } });
      await prisma.trainingSession.update({
        where: { id: x.intra },
        data: { statut: "reportee" },
      });
      expect(await lu(m, x.convention)).toMatchObject({ ...FERMEE, listee: false });
      expect(await lu(m, x.facture)).toMatchObject({ ...FERMEE, listee: true });
    },
  );

  it("reportée en gardant un inscrit informé : fermée aussi", async () => {
    const a = await fiche();
    const x = await deSession(a);
    await inscrire(x.intra);
    await prisma.trainingSession.update({ where: { id: x.intra }, data: { statut: "reportee" } });
    const m = await membre(a);
    expect(await lu(m, x.convention)).toMatchObject(FERMEE);
    expect(await lu(m, x.facture)).toMatchObject(FERMEE);
  });

  it("aucun inscrit : la convention et la facture restent hors de l'espace, et on le dit", async () => {
    const a = await fiche();
    const x = await deSession(a);
    const m = await membre(a);
    expect(await lu(m, x.convention)).toMatchObject({ ...FERMEE, listee: false });
    expect(await lu(m, x.facture)).toMatchObject({ ...FERMEE, listee: true });
  });
});

describe("la preuve d'envoi au journal des e-mails", () => {
  it.each<[string, Record<string, unknown> | null]>([
    ["aucune trace", null],
    ["en attente", { status: "pending", sentAt: null }],
    ["échoué", { status: "failed", sentAt: null }],
    ["rebondi", { status: "sent", bouncedAt: new Date("2027-01-06T09:00:00Z") }],
    ["antérieur à la convocation", { createdAt: new Date("2027-01-01T08:00:00Z") }],
    ["d'un autre gabarit", { template: "qualiopi-rappel-j1" }],
  ])("envoi %s : le stagiaire n'est pas informé", async (_cas, envoi) => {
    const a = await fiche();
    const x = await deSession(a);
    const un = await inscrire(x.intra, null, false);
    await convoquer(x.intra, un.traineeId, {}, envoi);
    const m = await membre(a);
    expect(await lu(m, x.convention)).toMatchObject({ ...FERMEE, listee: false });
    expect(await lu(m, un.certificat)).toMatchObject({ ...FERMEE, listee: false });
    // Un nouvel envoi arrivé suffit.
    await tracerEnvoi(x.intra, un.traineeId);
    expect(await lu(m, x.convention)).toMatchObject(OUVERTE);
    expect(await lu(m, un.certificat)).toMatchObject(OUVERTE);
  });
});

describe("session inter : ce qui n'est pas servi se dit", () => {
  const PRESTATION = async (m: Membre, inter: string) =>
    (await lireMaPrestation(m, `session-${inter}`))!.remisAutrement;

  async function decor(informe: boolean) {
    const s = siren();
    const a = await fiche({ siren: s });
    const inter = await session({ interEntreprises: true });
    const place = await inscrire(inter, a, informe);
    // Une autre entreprise, pas informée : elle ne change rien pour celle-ci.
    await inscrire(inter, await fiche({ siren: siren() }), false);
    const dePlace = await facture({
      sessionId: inter,
      enrollmentId: place.id,
      destinataireSiret: `${s}00011`,
    });
    return { a, inter, place, dePlace };
  }
  const avoir = (a: string, p: Piece) => facture({ clientId: a, avoirDeId: p.id });

  it.each([
    ["non informé", false],
    ["effacé", true],
  ])("inscrit %s : facture, avoir et certificat ; liste et prestation", async (cas, informe) => {
    const x = await decor(informe);
    const sonAvoir = await avoir(x.a, x.dePlace);
    if (cas === "effacé") {
      await prisma.trainee.update({
        where: { id: x.place.traineeId },
        data: { deletedAt: new Date() },
      });
    }
    for (const role of ["responsable", "facturation", "formation_rh"] as const) {
      const m = await membre(x.a, role);
      expect((await lireMesPieces(m))!.remisAutrement, role).toBe(true);
      expect(await PRESTATION(m, x.inter), role).toBe(true);
    }
    const m = await membre(x.a);
    expect(await lu(m, x.dePlace)).toMatchObject({ ...FERMEE, listee: true });
    expect(await lu(m, sonAvoir)).toMatchObject({ ...FERMEE, listee: true });
  });

  it("la phrase suit le rôle : sans facture, seul qui voit les certificats est averti", async () => {
    const x = await decor(true);
    await prisma.factureFormation.delete({ where: { id: x.dePlace.id } });
    for (const [role, attendu] of [
      ["responsable", true],
      ["formation_rh", true],
      ["facturation", false],
      ["lecteur", false],
    ] as const) {
      const m = await membre(x.a, role);
      expect((await lireMesPieces(m))!.remisAutrement, role).toBe(attendu);
      expect(await PRESTATION(m, x.inter), role).toBe(attendu);
    }
  });

  it("tout est servi : aucune phrase", async () => {
    const x = await decor(true);
    await prisma.documentGenere.delete({ where: { id: x.place.certificat.id } });
    for (const role of ["responsable", "facturation", "formation_rh"] as const) {
      const m = await membre(x.a, role);
      expect((await lireMesPieces(m))!.remisAutrement, role).toBe(false);
      expect(await PRESTATION(m, x.inter), role).toBe(false);
    }
    expect(await lu(await membre(x.a), x.dePlace)).toMatchObject(OUVERTE);
  });
});

describe("ce qui a changé de mains", () => {
  it("facture et avoir de A, inscription passée à B : B ne voit rien, A garde les deux", async () => {
    const sA = siren();
    const a = await fiche({ siren: sA });
    const b = await fiche({ siren: siren() });
    const inter = await session({ interEntreprises: true });
    const place = await inscrire(inter, a);
    const f = await facture({
      sessionId: inter,
      enrollmentId: place.id,
      destinataireSiret: `${sA}00011`,
      statut: "annulee",
    });
    const avoir = await facture({
      sessionId: inter,
      enrollmentId: place.id,
      destinataireSiret: `${sA}00011`,
      avoirDeId: f.id,
    });
    await prisma.enrollment.update({ where: { id: place.id }, data: { clientId: b } });

    const [mA, mB] = [await membre(a), await membre(b)];
    expect(await listees(mB)).toEqual([]);
    expect(await servies(mB, [f, avoir])).toEqual([]);
    expect(await listees(mA)).toEqual([f, avoir].map(cle).sort());
    expect(await servies(mA, [f, avoir])).toEqual([f, avoir].map(cle).sort());
  });

  it("intra : l'inscription sans employeur reste ; après une bascule ou un report d'inter, non", async () => {
    const a = await fiche();
    const intra = await session({ clientId: a });
    const basculee = await session({ clientId: a });
    const inter = await session({ clientId: a, interEntreprises: true });
    const reportee = await session({ clientId: a, sessionReporteeId: inter });
    const reporteeDeux = await session({ clientId: a, sessionReporteeId: reportee });
    const reportIntra = await session({ clientId: a, sessionReporteeId: intra });
    await trace("qualiopi.session.inter_entreprises", "TrainingSession", basculee, {
      interEntreprises: false,
    });
    const m = await membre(a);
    const inscrits = async (s: string) => {
      const sans = await inscrire(s);
      const avec = await inscrire(s, a);
      const vues = await listees(m);
      expect(await servies(m, [sans.certificat, avec.certificat])).toEqual(
        [sans.certificat, avec.certificat]
          .map(cle)
          .filter((c) => vues.includes(c))
          .sort(),
      );
      return [vues.includes(cle(sans.certificat)), vues.includes(cle(avec.certificat))];
    };
    expect(await inscrits(intra)).toEqual([true, true]);
    expect(await inscrits(reportIntra)).toEqual([true, true]);
    expect(await inscrits(basculee)).toEqual([false, true]);
    expect(await inscrits(reportee)).toEqual([false, true]);
    expect(await inscrits(reporteeDeux)).toEqual([false, true]);
  });

  it("convention : jamais dès que la session est, a été, ou reporte une inter, ou compte un salarié d'ailleurs", async () => {
    const [sA, sB] = [siren(), siren()];
    const a = await fiche({ siren: sA });
    const b = await fiche({ siren: sB });
    const intra = await session({ clientId: a });
    await inscrire(intra);
    await inscrire(intra, a);
    const inter = await session({ clientId: a, interEntreprises: true });
    const basculee = await session({ clientId: a });
    await trace("qualiopi.session.inter_entreprises", "TrainingSession", basculee, {
      interEntreprises: false,
    });
    const reportee = await session({ clientId: a, sessionReporteeId: inter });
    const melee = await session({ clientId: a });
    const chezB = await session({ clientId: b });
    for (const s of [inter, basculee, reportee, melee]) {
      await inscrire(s, a);
      await inscrire(s, b);
    }
    const signee = { statutSignature: "signee", exemplaireSigneKey: "signes/x.pdf" };
    const deLaSession = async (sessionId: string | null) => [
      await document("convention", { clientId: a, sessionId }),
      await document("convention", { clientId: a, sessionId, ...signee }),
      await document("convention_tripartite", { clientId: a, sessionId }),
      await document("convention", { sessionId }),
    ];
    const siennes = await deLaSession(intra);
    const autres: Piece[] = [];
    for (const s of [inter, basculee, reportee, melee, chezB, null]) {
      autres.push(...(await deLaSession(s)));
    }
    // La facture d'une session nomme tous ses inscrits : la ligne reste, son fichier non. L'avoir la suit.
    const factures = async (sessionId: string) => {
      const f = await facture({ clientId: a, sessionId });
      return [f, await facture({ clientId: a, sessionId, avoirDeId: f.id })];
    };
    const lisibles = await factures(intra);
    const sansFichier = (
      await Promise.all([inter, basculee, reportee, melee].map(factures))
    ).flat();

    const [mA, mB] = [await membre(a), await membre(b)];
    const lues = (await lireMesPieces(mA))!.pieces;
    const conventions = lues.filter((p) => p.famille === "conventions");
    expect(conventions.map(cle).sort()).toEqual(siennes.map(cle).sort());
    expect(await servies(mA, [...siennes, ...autres])).toEqual(siennes.map(cle).sort());
    expect(await servies(mB, [...siennes, ...autres])).toEqual(
      (await listees(mB))
        .filter((c) => c.startsWith("document/"))
        .filter((c) => [...siennes, ...autres].map(cle).includes(c)),
    );
    expect(await servies(mB, siennes)).toEqual([]);

    const servable = new Map(lues.map((p) => [p.id, p.servable]));
    expect(lisibles.map((p) => servable.get(p.id))).toEqual([true, true]);
    expect(sansFichier.map((p) => servable.get(p.id))).toEqual(sansFichier.map(() => false));
    for (const p of lisibles) expect((await ouvrir(mA, p)).statut).toBe(302);
    for (const p of sansFichier) expect((await ouvrir(mA, p)).vers).toBe(ECHEC);
  });

  it("fusion vivante au même SIREN : les pièces suivent ; défaite, elles repartent", async () => {
    const commun = siren();
    const a = await fiche({ siren: commun });
    const c = await fiche({ siren: commun });
    const sans = await fiche({ siren: commun });
    const [deC, deSans] = [await devis(c), await devis(sans)];
    const fusionner = (absorbeId: string, sirenAbsorbeAvant: string | null) =>
      prisma.clientFusion.create({
        data: {
          absorbeId,
          absorbantId: a,
          parAdminId: randomUUID(),
          motif: "essai",
          sirenAbsorbeAvant,
        },
      });
    const f = await fusionner(c, commun);
    await fusionner(sans, null);
    const m = await membre(a);
    expect(await servies(m, [deC, deSans])).toEqual([cle(deC)]);
    expect(await lirePerimetre(c)).toBeNull();
    await prisma.clientFusion.update({ where: { id: f.id }, data: { defaiteLe: new Date() } });
    expect(await servies(m, [deC, deSans])).toEqual([]);
  });
});

// ── L'état d'une pièce ───────────────────────────────────────────────────────

describe("l'état d'une pièce", () => {
  const ANNULEE = { annuleeAt: new Date(), annuleeMotif: "Annulée pour l'essai" };
  const ETATS: Array<[string, Record<string, unknown>, boolean]> = [
    ["en vigueur, sans métadonnée", {}, true],
    ["en vigueur, métadonnées sans rapport", { metadata: { renderData: { data: {} } } }, true],
    ["marquée « pas un spécimen »", { metadata: { specimen: false } }, true],
    ["annulée", ANNULEE, false],
    ["remplacée", { remplaceeParNumero: "AUTRE" }, false],
    ["spécimen", { metadata: { specimen: true } }, false],
    ["rendue spécimen", { metadata: { renderData: { data: { estSpecimen: true } } } }, false],
    ["marque illisible", { metadata: { specimen: "oui" } }, false],
  ];

  it.each(ETATS)("convention %s : %s", async (_nom, etat, servie) => {
    const a = await fiche();
    const p = await convention(a, etat);
    const m = await membre(a);
    expect(await listees(m)).toEqual(servie ? [cle(p)] : []);
    expect((await ouvrir(m, p)).statut).toBe(servie ? 302 : 404);
  });

  it.each(ETATS)("fichier d'un devis et d'une facture, %s : %s", async (_nom, etat, servie) => {
    const a = await fiche();
    const pdfDevis = await document("devis", { clientId: a, ...etat });
    const pdfFacture = await document("facture", etat);
    const dv = await devis(a, { documentGenereId: pdfDevis.id });
    const f = await facture({ clientId: a, documentId: pdfFacture.id });
    const m = await membre(a);
    const lues = (await lireMesPieces(m))!.pieces;
    // La ligne reste, sans bouton : le devis et la facture existent toujours.
    expect(lues.map((p) => p.servable)).toEqual([servie, servie]);
    for (const p of [dv, f]) {
      const r = await ouvrir(m, p);
      expect([r.statut, r.vers]).toEqual(servie ? [302, URL_SIGNEE] : [303, ECHEC]);
    }
    expect(await ouvertures(m)).toHaveLength(servie ? 2 : 0);
  });

  it("les pièces d'une séance du banc d'essai ne sortent pas", async () => {
    const sA = siren();
    const a = await fiche({ siren: sA });
    const [vraie, essai] = [
      await session({ clientId: a }),
      await session({ clientId: a, estTestInterne: true }),
    ];
    const dela = await convention(a, { sessionId: vraie });
    const programme = await document("programme", { clientId: a, sessionId: essai });
    const deEssai = await convention(a, { sessionId: essai });
    const { id: enrollmentId, certificat } = await inscrire(essai, a);
    // Facturée à la main, avec son avoir : au client, puis à la place.
    const global = { clientId: a, sessionId: essai };
    const place = { sessionId: essai, enrollmentId, destinataireSiret: `${sA}00011` };
    const factures: Piece[] = [];
    for (const de of [global, place]) {
      const f = await facture(de);
      factures.push(f, await facture({ ...de, avoirDeId: f.id }));
    }
    const sansSeance = await facture({ clientId: a });
    const m = await membre(a);
    expect(await listees(m)).toEqual([dela, sansSeance].map(cle).sort());
    for (const p of [programme, deEssai, certificat, ...factures]) {
      expect((await ouvrir(m, p)).statut).toBe(404);
    }
  });

  it("un fichier d'un autre type rattaché par erreur n'est pas servi", async () => {
    const a = await fiche();
    const attestation = await document("attestation");
    const m = await membre(a);
    for (const p of [
      await devis(a, { documentGenereId: attestation.id }),
      await facture({ clientId: a, documentId: attestation.id }),
      await facture({ clientId: a, documentId: null }),
    ]) {
      expect((await ouvrir(m, p)).vers).toBe(ECHEC);
    }
    expect(d.signer).not.toHaveBeenCalled();
  });

  it("à signer : seulement si le client n'a pas signé, et le lien seulement s'il est valide", async () => {
    const a = await fiche();
    const attente = { clientId: a, statutSignature: "en_attente" };
    const [avecLien, lienMort] = [await convention(a, attente), await convention(a, attente)];
    const jeton = (documentGenereId: string, expiresAt: Date) =>
      prisma.documentSignatureToken.create({
        data: {
          documentGenereId,
          partie: "client",
          tokenHash: hacherToken(nouveauJeton()),
          signataireNom: "Camille Dupré",
          expiresAt,
        },
      });
    await jeton(avecLien.id, new Date(Date.now() + 86_400_000));
    await jeton(lienMort.id, new Date(Date.now() - 1000));
    const refuse = await devis(a, {
      statut: "refuse",
      documentGenereId: (await document("devis", attente)).id,
    });
    // Signée par le client, pas encore par nous : il n'a plus rien à faire. Révoquée : il doit resigner.
    const signer = async (plus: Record<string, unknown>) => {
      const p = await convention(a, { statutSignature: "partielle" });
      await prisma.documentSignature.create({
        data: {
          documentGenereId: p.id,
          provider: "interne",
          partie: "client",
          methode: "confirmation_accessible",
          signataireNom: "Camille Dupré",
          documentHashSha256: "0".repeat(64),
          selfHash: "0".repeat(64),
          hashVersion: 1,
          mentionVersion: "essai",
          consentementVersion: "essai",
          signeAt: new Date(),
          suppressionPrevueAt: new Date("2031-01-01"),
          ...plus,
        },
      });
      return p.id;
    };
    const dejaSignee = await signer({});
    const revoquee = await signer({ revokedAt: new Date(), revokedMotif: "essai" });
    const lues = new Map((await lireMesPieces(await membre(a)))!.pieces.map((p) => [p.id, p]));
    expect(lues.get(avecLien.id)?.signature).toEqual({ etat: "a_signer", lienEnvoye: true });
    expect(lues.get(lienMort.id)?.signature).toEqual({ etat: "a_signer", lienEnvoye: false });
    expect(lues.get(refuse.id)?.signature).toBeNull();
    expect(lues.get(dejaSignee)?.signature).toBeNull();
    expect(lues.get(revoquee)?.signature).toEqual({ etat: "a_signer", lienEnvoye: false });
  });
});

// ── La trace, le stockage, le débit ──────────────────────────────────────────

describe("servir une pièce", () => {
  let a = "";
  beforeEach(async () => {
    a = await fiche();
  });

  it("la trace dit qui, quoi, sans titre ; l'adresse signée est courte et la réponse hors cache", async () => {
    const [m, p] = [await membre(a), await convention(a)];
    const lecture = await ouvrir(m, p);
    expect([lecture.statut, lecture.vers]).toEqual([302, URL_SIGNEE]);
    expect(lecture.entetes).toMatchObject({
      "cache-control": "private, no-store",
      "referrer-policy": "no-referrer",
    });
    await ouvrir(m, p, "?dl=1");
    const { numero: num } = await prisma.documentGenere.findUniqueOrThrow({ where: { id: p.id } });
    const cleAttendue = `documents/${new Date().getFullYear()}/convention/${num}.pdf`;
    expect(
      d.signer.mock.calls.map(([k, s, o]) => [k, s, o.fichier.disposition, o.cacheControl]),
    ).toEqual([
      [cleAttendue, 120, "inline", "private, no-store"],
      [cleAttendue, 120, "attachment", "private, no-store"],
    ]);
    const ligne = {
      pieceType: "convention",
      pieceId: p.id,
      clientId: a,
      acteurType: "membre",
      acteurId: m.membreId,
    };
    expect(await ouvertures(m)).toEqual([ligne, ligne]);
  });

  it("l'exemplaire signé passe avant l'original", async () => {
    const p = await convention(a, { exemplaireSigneKey: "signes/x.pdf" });
    await ouvrir(await membre(a), p);
    expect(d.signer.mock.calls[0]?.[0]).toBe("signes/x.pdf");
  });

  it("journal en panne : aucune adresse signée, aucune pièce", async () => {
    const [m, p] = [await membre(a), await devis(a)];
    d.journalEnPanne = true;
    const r = await ouvrir(m, p);
    expect([r.statut, r.vers]).toEqual([303, ECHEC]);
    expect(d.signer).not.toHaveBeenCalled();
    expect(await ouvertures(m)).toEqual([]);
  });

  it.each([
    ["retiré", { retireLe: new Date(), retireMotif: "retrait" }],
    ["passé lecteur", { role: "lecteur" }],
  ])("membre %s pendant la requête : 404, sans trace", async (_cas, data) => {
    const [m, p] = [await membre(a), await devis(a)];
    d.existe.mockImplementation(async () => {
      await prisma.espaceClientMembre.update({ where: { id: m.membreId }, data });
      return true;
    });
    expect((await ouvrir(m, p)).statut).toBe(404);
    expect(d.signer).not.toHaveBeenCalled();
    expect(await ouvertures(m)).toEqual([]);
  });

  it.each<[string, (m: Membre, p: Piece) => Promise<unknown>]>([
    [
      "session révoquée",
      (m) =>
        prisma.espaceClientSession.updateMany({
          where: { membreId: m.membreId },
          data: { revokedAt: new Date() },
        }),
    ],
    [
      "session expirée",
      (m) =>
        prisma.espaceClientSession.updateMany({
          where: { membreId: m.membreId },
          data: { creeLe: new Date(Date.now() - 10_000), expiresAt: new Date(Date.now() - 1000) },
        }),
    ],
    [
      "pièce annulée",
      (_m, p) =>
        prisma.documentGenere.update({
          where: { id: p.id },
          data: { annuleeAt: new Date(), annuleeMotif: "Annulée pour l'essai" },
        }),
    ],
    [
      "session de formation passée en inter",
      async (_m, p) => {
        const { sessionId } = await prisma.documentGenere.findUniqueOrThrow({
          where: { id: p.id },
        });
        await prisma.trainingSession.update({
          where: { id: sessionId! },
          data: { interEntreprises: true },
        });
      },
    ],
  ])("%s pendant la requête : 404, sans trace", async (_cas, geste) => {
    const [m, p] = [await membre(a), await convention(a)];
    d.existe.mockImplementation(async () => {
      await geste(m, p);
      return true;
    });
    expect((await ouvrir(m, p)).statut).toBe(404);
    expect(d.signer).not.toHaveBeenCalled();
    expect(await ouvertures(m)).toEqual([]);
  });

  it("une autre session du même membre, révoquée, ne ferme pas celle-ci", async () => {
    const [m, p] = [await membre(a), await convention(a)];
    await prisma.espaceClientSession.create({
      data: {
        membreId: m.membreId,
        tokenHash: hacherToken(nouveauJeton()),
        expiresAt: new Date(Date.now() + 86_400_000),
        revokedAt: new Date(),
      },
    });
    expect((await ouvrir(m, p)).statut).toBe(302);
  });

  it("le fichier change pendant la requête : l'écran d'échec, jamais l'ancien fichier", async () => {
    const [m, p] = [await membre(a), await convention(a)];
    d.existe.mockImplementation(async () => {
      await prisma.documentGenere.update({
        where: { id: p.id },
        data: { exemplaireSigneKey: "signes/neuf.pdf" },
      });
      return true;
    });
    expect((await ouvrir(m, p)).vers).toBe(ECHEC);
    expect(d.signer).not.toHaveBeenCalled();
    expect(await ouvertures(m)).toEqual([]);
  });

  it.each(["espace_client_sessions", "client_fusions", "documents_generes"])(
    "base en panne (%s) : l'écran d'échec, hors cache, sans détail technique",
    async (table) => {
      const [m, p] = [await membre(a), await convention(a)];
      await prisma.$executeRawUnsafe(`ALTER TABLE ${table} RENAME TO ${table}_en_panne`);
      try {
        const r = await ouvrir(m, p);
        expect([r.statut, r.vers, r.corps]).toEqual([303, ECHEC, ""]);
        expect(r.entetes["cache-control"]).toBe("private, no-store");
      } finally {
        await prisma.$executeRawUnsafe(`ALTER TABLE ${table}_en_panne RENAME TO ${table}`);
      }
      expect(d.signer).not.toHaveBeenCalled();
      expect(erreurs.mock.calls.length).toBeGreaterThan(0);
      expect(JSON.stringify(erreurs.mock.calls)).not.toContain(table);
    },
  );

  describe("interrupteur illisible", () => {
    const renommer = (de: string, vers: string) =>
      prisma.$executeRawUnsafe(`ALTER TABLE ${de} RENAME TO ${vers}`);
    async function sansReglages<T>(faire: () => Promise<T>): Promise<T> {
      await renommer("settings", "settings_en_panne");
      try {
        return await faire();
      } finally {
        await renommer("settings_en_panne", "settings");
      }
    }

    it("le membre voit l'écran d'échec ; sans session bien formée, le 404 d'un espace éteint", async () => {
      const [m, p] = [await membre(a), await convention(a)];
      const sansSession = { ...m, jeton: "" };
      const [au, anonyme] = await sansReglages(async () => [
        await ouvrir(m, p),
        await ouvrir(sansSession, p),
      ]);
      expect([au.statut, au.vers, au.corps]).toEqual([303, ECHEC, ""]);
      expect(d.signer).not.toHaveBeenCalled();
      await regler("eteint");
      const eteint = await ouvrir(m, p);
      expect(eteint.statut).toBe(404);
      expect(anonyme).toEqual(eteint);
      expect(await ouvrir(sansSession, p)).toEqual(eteint);
    });

    it("panne ou extinction pendant la requête : l'échec, ou le 404 ; jamais la pièce", async () => {
      const [m, p] = [await membre(a), await convention(a)];
      d.existe.mockImplementationOnce(async () => {
        await renommer("settings", "settings_en_panne");
        return true;
      });
      try {
        expect((await ouvrir(m, p)).vers).toBe(ECHEC);
      } finally {
        await renommer("settings_en_panne", "settings");
      }
      d.existe.mockImplementationOnce(async () => {
        await regler("eteint");
        return true;
      });
      expect((await ouvrir(m, p)).statut).toBe(404);
      expect(d.signer).not.toHaveBeenCalled();
      expect(await ouvertures(m)).toEqual([]);
    });
  });

  it("membre retiré entre la liste et le clic : renvoyé vers la demande de lien", async () => {
    const [m, p] = [await membre(a), await devis(a)];
    expect(await listees(m)).toEqual([cle(p)]);
    await prisma.espaceClientMembre.update({
      where: { id: m.membreId },
      data: { retireLe: new Date(), retireMotif: "retrait" },
    });
    expect((await ouvrir(m, p)).vers).toBe(`${SITE_URL}${R.CHEMIN_DEMANDER}`);
  });

  it("fichier absent, stockage ou signature en panne : l'écran d'échec, et jamais la clé au journal technique", async () => {
    const [m, p] = [await membre(a), await convention(a)];
    const { numero: num } = await prisma.documentGenere.findUniqueOrThrow({ where: { id: p.id } });
    const panne = () => Promise.reject(new Error(`documents/2026/convention/${num}.pdf illisible`));
    d.existe.mockResolvedValueOnce(false);
    expect((await ouvrir(m, p)).vers).toBe(ECHEC);
    d.existe.mockImplementationOnce(panne);
    expect((await ouvrir(m, p)).vers).toBe(ECHEC);
    expect(await ouvertures(m)).toEqual([]);
    d.signer.mockImplementationOnce(panne);
    expect((await ouvrir(m, p)).vers).toBe(ECHEC);
    expect(erreurs.mock.calls).toHaveLength(3);
    expect(JSON.stringify(erreurs.mock.calls)).not.toContain(num);
  });

  it("débit dépassé : avant toute lecture ; un compteur en panne refuse", async () => {
    const [m, p] = [await membre(a), await devis(a)];
    d.debit.mockResolvedValue({ allowed: false });
    expect((await ouvrir(m, p)).vers).toBe(ECHEC);
    expect(d.existe).not.toHaveBeenCalled();
    expect(d.debit).toHaveBeenCalledWith(
      `espace-client:piece:${m.membreId}`,
      expect.objectContaining({ surPanne: "refuser" }),
    );
  });
});

// ── Le passage en entreprise ─────────────────────────────────────────────────

describe("depuis quand la fiche est cette entreprise", () => {
  const AVANT = new Date("2026-10-01T00:00:00Z");
  const ANCIENNE = { createdAt: AVANT };
  const jour = (iso: string) => ({ createdAt: new Date(iso) });

  it("fiche ancienne sans trace : bornée à la date sûre", async () => {
    const a = await fiche(ANCIENNE);
    const vieux = await devis(a, jour("2026-11-18T23:59:59Z"));
    const recent = await devis(a, { createdAt: REGLE_SANS_PIECE_DEPUIS });
    const m = await membre(a);
    expect(await listees(m)).toEqual([cle(recent)]);
    expect(await servies(m, [vieux, recent])).toEqual([cle(recent)]);
  });

  it("deux passages : le dernier décide", async () => {
    const a = await fiche(ANCIENNE);
    const passer = (typeApres: string, iso: string) =>
      trace("qualiopi.client.type_change", "Client", a, { typeApres }, new Date(iso));
    await passer("entreprise", "2026-11-20T00:00:00Z");
    await passer("particulier", "2026-11-25T00:00:00Z");
    await passer("entreprise", "2026-12-01T00:00:00Z");
    const entre = await devis(a, jour("2026-11-22T00:00:00Z"));
    const apres = await devis(a, jour("2026-12-02T00:00:00Z"));
    expect(await servies(await membre(a), [entre, apres])).toEqual([cle(apres)]);
  });

  it("SIREN remplacé : rien d'antérieur", async () => {
    const a = await fiche();
    const avant = await devis(a, jour("2026-12-20T00:00:00Z"));
    await trace("qualiopi.client.siren_change", "Client", a, {
      sirenAvant: siren(),
      sirenApres: siren(),
    });
    const apres = await devis(a);
    expect(await servies(await membre(a), [avant, apres])).toEqual([cle(apres)]);
  });

  it("le journal dit « particulier » : aucun périmètre, une alerte, et aucune pièce", async () => {
    const a = await fiche();
    await trace("qualiopi.client.type_change", "Client", a, { typeApres: "particulier" });
    const [m, p] = [await membre(a), await devis(a)];
    expect(await lireMesPieces(m)).toBeNull();
    expect(await lireMesPrestations(m)).toBeNull();
    expect(await lireMonCompte(m)).toBeNull();
    expect((await ouvrir(m, p)).statut).toBe(404);
    const alertes = await prisma.alerteSysteme.findMany({ where: { cibleId: a } });
    expect(alertes.map((x) => x.code)).toEqual([CODE_ALERTE_PERIMETRE]);
  });

  it("journal illisible : l'erreur remonte, jamais « rien à montrer »", async () => {
    const m = await membre(await fiche());
    await prisma.$executeRawUnsafe("ALTER TABLE activity_logs RENAME TO activity_logs_en_panne");
    try {
      await expect(lireMesPieces(m)).rejects.toThrow();
      await expect(lireMesPrestations(m)).rejects.toThrow();
    } finally {
      await prisma.$executeRawUnsafe("ALTER TABLE activity_logs_en_panne RENAME TO activity_logs");
    }
    expect(await lireMesPieces(m)).toEqual({ pieces: [], tronque: false, remisAutrement: false });
  });
});

// ── Prestations et compte ────────────────────────────────────────────────────

describe("prestations", () => {
  const projet = async (clientId: string, statut = "ouvert") =>
    (
      await prisma.projet.create({
        data: { numero: numero(), clientId, titre: "Titre interne", statut } as never,
      })
    ).id;

  it("un projet ne se montre que s'il porte une pièce, jamais son titre, ni un projet perdu", async () => {
    const a = await fiche();
    const [porte, , perdu] = [await projet(a), await projet(a), await projet(a, "perdu")];
    const [dPorte, dPerdu] = [await devis(a), await devis(a)];
    await prisma.projetDevis.createMany({
      data: [
        { devisId: dPorte.id, projetId: porte, clientId: a },
        { devisId: dPerdu.id, projetId: perdu, clientId: a },
      ],
    });
    // Un devis refusé seul n'est pas une prestation ; il reste une pièce.
    const refuse = await devis(a, { statut: "refuse" });
    const m = await membre(a);
    const lues = await lireMesPrestations(m);
    expect(lues?.prestations.map((p) => p.cle)).toEqual([`projet:${porte}`]);
    expect(JSON.stringify(lues)).not.toContain("Titre interne");
    expect(await listees(m)).toEqual([dPorte, dPerdu, refuse].map(cle).sort());
    // Un autre rôle voit la même liste de prestations, sans les devis.
    const rh = await lireMesPrestations(await membre(a, "formation_rh"));
    expect(rh?.prestations.map((p) => [p.cle, p.devis])).toEqual([[`projet:${porte}`, []]]);
  });

  it("session annulée sans devis vivant : pas une prestation, ni en liste ni par adresse ; ses factures restent", async () => {
    const a = await fiche();
    const annulee = await session({ clientId: a, statut: "annulee" });
    await informer(annulee);
    const f = await facture({ clientId: a, sessionId: annulee });
    const avoir = await facture({ clientId: a, sessionId: annulee, avoirDeId: f.id });
    const refuse = await devis(a, { statut: "refuse" });
    const sansSuite = await session({ clientId: a, statut: "annulee", devisId: refuse.id });
    const vivant = await devis(a, { statut: "accepte" });
    await session({ clientId: a, statut: "annulee", devisId: vivant.id });
    const prevue = await session({ clientId: a });
    for (const role of ["responsable", "formation_rh"] as const) {
      const m = await membre(a, role);
      const lues = (await lireMesPrestations(m))!.prestations.map((p) => p.cle).sort();
      expect(lues, role).toEqual([`devis:${vivant.id}`, `session:${prevue}`].sort());
      for (const s of [`session-${annulee}`, `session-${sansSuite}`, `devis-${refuse.id}`]) {
        expect(await lireMaPrestation(m, s), s).toBeNull();
      }
    }
    const m = await membre(a);
    const pieces = new Map((await lireMesPieces(m))!.pieces.map((p) => [p.id, p]));
    for (const p of [f, avoir]) {
      expect(pieces.get(p.id)).toMatchObject({ servable: true, prestation: null });
      expect((await ouvrir(m, p)).statut).toBe(302);
    }
  });

  it("session reportée : jamais seule ; sa remplaçante rejoint son devis ou son projet, même au second report", async () => {
    const [a, autre] = [await fiche(), await fiche()];
    const reporter = (id: string, statut = "planifiee") =>
      session({ clientId: a, sessionReporteeId: id, statut });
    const vendu = await devis(a, { statut: "accepte" });
    const un = await session({ clientId: a, statut: "reportee", devisId: vendu.id });
    const deux = await reporter(un, "reportee");
    const trois = await reporter(deux, "realisee");
    const seule = await session({ clientId: a, statut: "reportee" });
    const remplacante = await reporter(seule);
    const p = await projet(a);
    const quatre = await session({ clientId: a, statut: "reportee", projetId: p });
    const cinq = await reporter(quatre);
    // Le devis d'une autre entreprise, porté par la session d'origine, ne se suit pas.
    const dAilleurs = await devis(autre, { statut: "accepte" });
    const six = await session({ clientId: autre, statut: "reportee", devisId: dAilleurs.id });
    const sept = await reporter(six);
    // Reportée, pas encore remplacée : le devis vivant la garde montrée.
    const enAttente = await devis(a, { statut: "accepte" });
    const huit = await session({ clientId: a, statut: "reportee", devisId: enAttente.id });
    const m = await membre(a);
    const vues = (await lireMesPrestations(m))!.prestations.map((v) => [
      v.cle,
      v.etape,
      v.sessions.map((s) => s.id).sort(),
    ]);
    expect(vues.sort()).toEqual(
      [
        [`devis:${vendu.id}`, "terminee", [un, deux, trois].sort()],
        [`devis:${enAttente.id}`, "accepte", [huit]],
        [`projet:${p}`, "accepte", [quatre, cinq].sort()],
        [`session:${remplacante}`, "accepte", [remplacante]],
        [`session:${sept}`, "accepte", [sept]],
      ].sort(),
    );
    expect(await lireMaPrestation(m, `session-${seule}`)).toBeNull();
  });

  it("certificat d'une inscription ancienne, derrière plus de 200 autres : listé, sans fausse coupure", async () => {
    const a = await fiche();
    const [avec, sans] = [await session({ clientId: a }), await session({ clientId: a })];
    const { id, certificat } = await inscrire(avec);
    await prisma.enrollment.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - 60_000) },
    });
    for (const sessionId of [avec, sans]) {
      const inscrits = Array.from({ length: 210 }, () => ({
        id: randomUUID(),
        nom: "Essai",
        prenom: "Alix",
        email: `${numero()}@exemple.invalid`,
      }));
      await prisma.trainee.createMany({ data: inscrits });
      await prisma.enrollment.createMany({
        data: inscrits.map((t) => ({ sessionId, traineeId: t.id })),
      });
    }
    const m = await membre(a);
    const lues = await lireMesPieces(m);
    expect([lues?.pieces.map(cle), lues?.tronque]).toEqual([[cle(certificat)], false]);
    expect(await servies(m, [certificat])).toEqual([cle(certificat)]);
  });

  it("au-delà de 200 : 200 lignes, et on le dit", async () => {
    const a = await fiche();
    const sessionId = await session({ clientId: a });
    await informer(sessionId);
    await prisma.documentGenere.createMany({
      data: Array.from({ length: 200 }, () => ({
        type: "convention" as const,
        numero: numero(),
        clientId: a,
        sessionId,
        hashSha256: "0".repeat(64),
        suppressionPrevueAt: new Date("2031-01-01"),
      })),
    });
    const m = await membre(a);
    expect(await lireMesPieces(m)).toMatchObject({ tronque: false });
    await document("convention", { clientId: a, sessionId });
    const lues = await lireMesPieces(m);
    expect([lues?.pieces.length, lues?.tronque]).toEqual([200, true]);
  });

  it("compte : la fiche et l'adresse invitée, rien des autres membres", async () => {
    const a = await fiche({ adresseRue: "1 rue de l'Essai", adresseVille: "Lyon" });
    const [m, autre] = [await membre(a), await membre(a, "lecteur")];
    const lu = await lireMonCompte(m);
    expect(lu).toEqual({
      entreprise: "Société d'essai",
      adresse: "1 rue de l'Essai, Lyon",
      personne: m.personne,
      email: m.email,
      role: "responsable",
    });
    expect(JSON.stringify(lu)).not.toContain(autre.email);
  });
});

// ── Les documents de projet (L9) ─────────────────────────────────────────────

describe("documents de projet", () => {
  const { DOCUMENTS_SURS_DEPUIS, TRACE_SURE_DEPUIS } = Bornes;
  const SUR = new Date("2027-01-10T09:00:00Z");
  const JOUR_D_ENVOI = new Date("2027-01-12T00:00:00Z");
  /** Des octets qui ne sont pas du texte : rien ne doit les réécrire. */
  const OCTETS = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x00, 0xff, 0xfe, 0x80, 0x0a]);
  const INTERNE = "TITRE-INTERNE-DE-L-EQUIPE";
  const avant = (t: Date) => new Date(t.getTime() - 1);
  const ROLES: Role[] = ["responsable", "facturation", "formation_rh", "lecteur"];
  const ONT_DROIT: Role[] = ["responsable", "formation_rh"];

  async function projet(
    clientId: string,
    plus: Record<string, unknown> = {},
    type: string | null = "formation",
  ): Promise<string> {
    const { id } = await prisma.projet.create({
      data: {
        numero: numero().slice(-40),
        clientId,
        titre: INTERNE,
        createdAt: SUR,
        ...(type === null ? {} : { suivi: { create: { type } } }),
        ...plus,
      } as never,
    });
    return id;
  }

  async function documentDe(
    clientId: string,
    projetId: string,
    plus: Record<string, unknown> = {},
  ): Promise<Piece> {
    const data = {
      clientId,
      projetId,
      cote: "envoye_au_client",
      nature: "compte_rendu",
      titre: INTERNE,
      envoyeLe: JOUR_D_ENVOI,
      fichierNom: `${INTERNE}.pdf`,
      fichierFormat: "pdf",
      fichierTailleOctets: OCTETS.length,
      fichierSha256: createHash("sha256").update(OCTETS).digest("hex"),
      analyseAntivirus: "sain",
      analyseLe: SUR,
      createdAt: SUR,
      ...plus,
    };
    const { id } = await prisma.documentProjet.create({
      data: {
        ...data,
        ...(data.fichierNom === null ? {} : { contenu: { create: { octets: OCTETS } } }),
      } as never,
    });
    return { genre: "document_projet", id };
  }

  const LIEN = {
    lienUrl: "https://exemple.invalid/x",
    fichierNom: null,
    fichierFormat: null,
    fichierTailleOctets: null,
    fichierSha256: null,
    analyseAntivirus: null,
    analyseLe: null,
  };

  /** Chaque cas ne diffère du document montré que par une chose. */
  async function casInterdits(a: string): Promise<Record<string, Piece>> {
    const bon = await projet(a);
    const nature = (n: string) => documentDe(a, bon, { nature: n });
    const format = (f: string) => documentDe(a, bon, { fichierFormat: f });
    const deProjet = async (plus: Record<string, unknown>, type?: string | null) =>
      documentDe(a, await projet(a, plus, type));
    const parDevis = async (plus: Record<string, unknown>, avecSeance: boolean) => {
      const projetId = await projet(a);
      const { id: devisId } = await devis(a, { statut: "brouillon", ...plus });
      await prisma.projetDevis.create({ data: { devisId, projetId, clientId: a } });
      if (avecSeance) {
        await prisma.$transaction(async (tx) => {
          // Sans formateur en base : seul le devis compte ici.
          await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
          await tx.coachingSession.create({
            data: {
              devisId,
              trainerId: randomUUID(),
              interventionSlug: "essai",
              dateSeance: SUR,
            } as never,
          });
        });
      }
      return documentDe(a, projetId);
    };
    const chezB = await fiche();
    return {
      "d'une autre fiche": await documentDe(chezB, await projet(chezB)),
      interne: await documentDe(a, bon, { cote: "interne", envoyeLe: null }),
      archivé: await documentDe(a, bon, { archiveLe: SUR }),
      infecté: await documentDe(a, bon, { analyseAntivirus: "infecte", archiveLe: SUR }),
      "non analysé": await documentDe(a, bon, { analyseAntivirus: "non_analyse", analyseLe: null }),
      lien: await documentDe(a, bon, LIEN),
      "d'avant sa date sûre": await documentDe(a, bon, { createdAt: avant(DOCUMENTS_SURS_DEPUIS) }),
      "d'un projet d'avant sa date sûre": await deProjet({ createdAt: avant(TRACE_SURE_DEPUIS) }),
      "PDF de devis « deviné »": await nature("pdf"),
      "nature autre": await nature("autre"),
      "nature devis": await nature("devis"),
      "nature email": await nature("email"),
      "nature note": await nature("note"),
      "nature page_en_ligne": await nature("page_en_ligne"),
      eml: await format("eml"),
      html: await format("html"),
      txt: await format("txt"),
      md: await format("md"),
      csv: await format("csv"),
      "projet de coaching": await deProjet({}, "coaching"),
      "projet sans suivi": await deProjet({}, null),
      "projet facturé en un à un": await deProjet({ activite: "un_a_un" }),
      "projet dont le devis est en un à un": await parDevis({ activite: "un_a_un" }, false),
      "projet dont le devis a une séance de coaching": await parDevis({}, true),
    };
  }

  let a = "";
  let montre: Piece;
  let interdits: Record<string, Piece> = {};
  beforeAll(async () => {
    a = await fiche();
    montre = await documentDe(a, await projet(a));
    interdits = await casInterdits(a);
  });

  it.each(ROLES)(
    "%s : chaque cas interdit est absent de la liste ET rend le même 404",
    async (role) => {
      const m = await membre(a, role);
      const droit = ONT_DROIT.includes(role);
      const absente = await ouvrir(m, { genre: "document_projet", id: randomUUID() });
      expect(absente.statut).toBe(404);
      const vues = (await listees(m)).filter((c) => c.startsWith("document_projet/"));
      expect(vues).toEqual(droit ? [cle(montre)] : []);
      for (const [cas, p] of Object.entries(interdits)) {
        expect(await ouvrir(m, p), cas).toEqual(absente);
      }
      if (!droit) expect(await ouvrir(m, montre)).toEqual(absente);
      expect(await ouvertures(m)).toEqual([]);
      expect(await servies(m, [montre])).toEqual(droit ? [cle(montre)] : []);
    },
  );

  it.each(ROLES)("%s d'une AUTRE fiche : rien de A, ni en liste ni par adresse", async (role) => {
    const m = await membre(await fiche(), role);
    expect(await listees(m)).toEqual([]);
    expect(await servies(m, [montre, ...Object.values(interdits)])).toEqual([]);
  });

  it("le mauvais genre pour un bon identifiant : 404", async () => {
    const m = await membre(a);
    for (const genre of ["document", "devis", "facture", "documents_projet"]) {
      expect((await ouvrir(m, { genre, id: montre.id })).statut, genre).toBe(404);
    }
  });

  it("aux bornes exactes, le document et son projet se montrent", async () => {
    const autre = await fiche();
    const p = await projet(autre, { createdAt: TRACE_SURE_DEPUIS });
    const piece = await documentDe(autre, p, { createdAt: DOCUMENTS_SURS_DEPUIS });
    const m = await membre(autre);
    expect(await listees(m)).toEqual([cle(piece)]);
    expect(await servies(m, [piece])).toEqual([cle(piece)]);
  });

  it("fusion : un projet venu d'une fiche refusée reste caché ; d'une fiche au même SIREN, montré", async () => {
    const commun = siren();
    const [absorbante, meme, sans] = [
      await fiche({ siren: commun }),
      await fiche({ siren: commun }),
      await fiche({ siren: commun }),
    ];
    const pieces: Piece[] = [];
    for (const [absorbeId, sirenAbsorbeAvant] of [
      [meme, commun],
      [sans, null],
    ] as const) {
      const p = await projet(absorbeId);
      pieces.push(await documentDe(absorbeId, p));
      const f = await prisma.clientFusion.create({
        data: {
          absorbeId,
          absorbantId: absorbante,
          parAdminId: randomUUID(),
          motif: "essai",
          sirenAbsorbeAvant,
        },
      });
      await prisma.clientFusionElement.create({
        data: { fusionId: f.id, type: "projet", elementId: p },
      });
      await prisma.projet.update({ where: { id: p }, data: { clientId: absorbante } });
    }
    const m = await membre(absorbante);
    expect(await listees(m)).toEqual([cle(pieces[0]!)]);
    expect(await servies(m, pieces)).toEqual([cle(pieces[0]!)]);
  });

  it("ouvert : les octets exacts, en pièce jointe même si l'adresse demande l'affichage, et une trace", async () => {
    const m = await membre(a);
    for (const suite of ["", "?dl=0", "?dl=1"]) {
      const r = await ouvrir(m, montre, suite);
      expect([r.statut, r.corps]).toEqual([200, OCTETS.toString("latin1")]);
      const nom = "document-axion-ia-2027-01-12.pdf";
      expect(r.entetes).toEqual({
        "cache-control": "private, no-store",
        "content-disposition": `attachment; filename="${nom}"; filename*=UTF-8''${nom}`,
        "content-length": String(OCTETS.length),
        "content-security-policy": "default-src 'none'; sandbox",
        "content-type": "application/octet-stream",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
        "x-robots-tag": "noindex, nofollow",
      });
    }
    const ligne = {
      pieceType: "document_projet",
      pieceId: montre.id,
      clientId: a,
      acteurType: "membre",
      acteurId: m.membreId,
    };
    expect(await ouvertures(m)).toEqual([ligne, ligne, ligne]);
    // Ni le stockage de fichiers, ni le journal de la console.
    expect(d.existe).not.toHaveBeenCalled();
    expect(d.signer).not.toHaveBeenCalled();
    expect(await prisma.projetEvenement.count({ where: { documentId: montre.id } })).toBe(0);
  });

  it("en liste : ni titre interne, ni nom de fichier, ni empreinte, ni nom de projet", async () => {
    const lues = await lireMesPieces(await membre(a));
    const vue = lues!.pieces.find((p) => p.id === montre.id);
    expect(vue).toEqual({
      genre: "document_projet",
      id: montre.id,
      type: "document_projet",
      famille: "livrables",
      numero: "",
      date: JOUR_D_ENVOI,
      format: "PDF",
      servable: true,
      statut: null,
      signature: null,
      prestation: null,
    });
    expect(JSON.stringify(lues)).not.toMatch(new RegExp(`${INTERNE}|[0-9a-f]{64}`));
  });

  it("rattaché à sa prestation quand elle est montrée", async () => {
    const autre = await fiche();
    const p = await projet(autre);
    await session({ clientId: autre, projetId: p });
    const piece = await documentDe(autre, p);
    const m = await membre(autre, "formation_rh");
    const ma = await lireMaPrestation(m, `projet-${p}`);
    expect(ma?.pieces.map(cle)).toEqual([cle(piece)]);
    expect(ma?.pieces[0]?.prestation?.libelle).toBe("Formations IA");
    expect(JSON.stringify(ma)).not.toContain(INTERNE);
  });

  describe("rien n'est servi, rien n'est tracé", () => {
    /** La base refuse d'elle-même un contenu qui ne va pas : on fait taire ses gardes. */
    const forcer = (sql: string, id: string) =>
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
        await tx.$executeRawUnsafe(sql, id);
      });
    const TABLE = "documents_projet_contenus";
    it.each([
      [
        "un octet changé",
        `UPDATE ${TABLE} SET octets = set_byte(octets, 3, 1) WHERE document_id = $1::uuid`,
      ],
      [
        "un octet de plus",
        `UPDATE ${TABLE} SET octets = octets || '\\x00'::bytea WHERE document_id = $1::uuid`,
      ],
      ["contenu absent", `DELETE FROM ${TABLE} WHERE document_id = $1::uuid`],
      [
        "taille annoncée fausse",
        "UPDATE documents_projet SET fichier_taille_octets = 9 WHERE id = $1::uuid",
      ],
      [
        "empreinte annoncée fausse",
        "UPDATE documents_projet SET fichier_sha256 = repeat('0', 64) WHERE id = $1::uuid",
      ],
    ])("%s", async (_cas, sql) => {
      const autre = await fiche();
      const piece = await documentDe(autre, await projet(autre));
      const m = await membre(autre);
      await forcer(sql, piece.id);
      const r = await ouvrir(m, piece);
      expect([r.statut, r.vers, r.corps]).toEqual([303, ECHEC, ""]);
      expect(await ouvertures(m)).toEqual([]);
      expect(erreurs.mock.calls).toHaveLength(1);
      expect(JSON.stringify(erreurs.mock.calls)).not.toMatch(new RegExp(`${INTERNE}|[0-9a-f]{64}`));
    });

    it("journal en panne", async () => {
      const m = await membre(a);
      d.journalEnPanne = true;
      const r = await ouvrir(m, montre);
      expect([r.statut, r.vers, r.corps]).toEqual([303, ECHEC, ""]);
      expect(await ouvertures(m)).toEqual([]);
    });

    it("débit dépassé", async () => {
      const m = await membre(a);
      d.debit.mockResolvedValue({ allowed: false });
      expect((await ouvrir(m, montre)).vers).toBe(ECHEC);
      expect(await ouvertures(m)).toEqual([]);
    });

    it("archivé entre la liste et le clic, ou rôle changé pendant la requête : 404", async () => {
      const autre = await fiche();
      const piece = await documentDe(autre, await projet(autre));
      const m = await membre(autre);
      expect(await listees(m)).toEqual([cle(piece)]);
      // La session est déjà lue quand le débit se compte : seul le contrôle de la transaction peut refuser.
      d.debit.mockImplementationOnce(async () => {
        await prisma.espaceClientMembre.update({
          where: { id: m.membreId },
          data: { role: "facturation" },
        });
        return { allowed: true };
      });
      expect((await ouvrir(m, piece)).statut).toBe(404);
      const autreMembre = await membre(autre);
      await prisma.documentProjet.update({ where: { id: piece.id }, data: { archiveLe: SUR } });
      expect((await ouvrir(autreMembre, piece)).statut).toBe(404);
      expect(await ouvertures(m)).toEqual([]);
      expect(await ouvertures(autreMembre)).toEqual([]);
    });
  });
});
