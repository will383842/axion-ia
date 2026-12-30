/**
 * Espace client : recette (fiche 426, §3), contre un vrai Postgres migré. Les autres essais de ce dossier
 * prouvent les règles ; ceux-ci les rejouent au bout : les VRAIES pages rendues en HTML, les adresses de
 * prestation de toutes les formes, les états vides, et le fichier de chaque type de pièce. Doublés : le cookie
 * lu par les pages, le stockage, le compteur de débit, la file d'e-mails et `after`. Aucun e-mail ne part.
 */
import { createHash, randomInt, randomUUID } from "node:crypto";

import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  cookie: "",
  signer: vi.fn(),
  file: vi.fn(),
  apres: [] as (() => Promise<unknown>)[],
}));
vi.mock("@/server/qualiopi/espace-client/information-stagiaires", () => ({
  INFORMATION_STAGIAIRES_DEPUIS: new Date("2026-01-01"),
}));
vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({
  default: () => ({ auth: async () => null, handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
  AuthError: class extends Error {},
  CredentialsSignin: class extends Error {},
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (d.cookie ? { value: d.cookie } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", async (o) => ({
  ...(await o<typeof import("next/navigation")>()),
  redirect: (vers: string) => {
    throw new Error(`REDIRIGE ${vers}`);
  },
  notFound: () => {
    throw new Error("INTROUVABLE");
  },
}));
vi.mock("next/server", async (o) => ({
  ...(await o<typeof import("next/server")>()),
  after: (tache: () => Promise<unknown>) => void d.apres.push(tache),
}));
vi.mock("@/server/queue/queues", async (o) => ({
  ...(await o<typeof import("@/server/queue/queues")>()),
  enqueueEmail: d.file,
}));
vi.mock("@/lib/rate-limit", async (o) => ({
  ...(await o<typeof import("@/lib/rate-limit")>()),
  checkRateLimit: async () => ({ allowed: true }),
}));
vi.mock("@/lib/r2-storage", async (o) => ({
  ...(await o<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  existsInR2: async () => true,
  getSignedUrlR2: d.signer,
}));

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
const { inviterMembre } = await import("../../../src/server/espace-client/acces/inviter");
const { CLE_ESPACE_CLIENT } = await import("../../../src/server/espace-client/interrupteur");
const R = await import("../../../src/server/espace-client/routes");
const { lireMesPieces } = await import("../../../src/server/espace-client/lecture/pieces");
const { lireMesPrestations } =
  await import("../../../src/server/espace-client/lecture/prestations");

const APP = "../../../src/app/[locale]/espace-client";
const Accueil = (await import(/* @vite-ignore */ `${APP}/page`)).default;
const Documents = (await import(/* @vite-ignore */ `${APP}/documents/page`)).default;
const Prestation = (await import(/* @vite-ignore */ `${APP}/prestations/[cle]/page`)).default;
const Compte = (await import(/* @vite-ignore */ `${APP}/compte/page`)).default;
const PIECE = await import(/* @vite-ignore */ `${APP}/pieces/[genre]/[id]/route`);
const LIEN = await import(/* @vite-ignore */ `${APP}/acces/[jeton]/route`);
const VALIDER = await import(/* @vite-ignore */ `${APP}/acces/valider/route`);
const DEMANDE = await import(/* @vite-ignore */ `${APP}/demander-acces/envoi/route`);
const QUITTER = await import(/* @vite-ignore */ `${APP}/quitter/route`);

// ── Le décor ─────────────────────────────────────────────────────────────────

const MARQUE = `ec-recette-${Date.now()}`;
const clients: string[] = [];
const sessions: string[] = [];
let formationId = "";
let reglageDAvant: { value: unknown } | null = null;
let n = 0;
const siren = () => String(randomInt(100_000_000, 999_999_999));

type Role = "responsable" | "facturation" | "formation_rh" | "lecteur";
const ROLES: Role[] = ["responsable", "facturation", "formation_rh", "lecteur"];
interface Piece {
  readonly genre: string;
  readonly id: string;
  readonly numero: string;
}

/** Tout ce qui ne doit JAMAIS paraître chez une autre entreprise. */
function entrepriseVide(lettre: string) {
  const traces: string[] = [];
  const numero = () => {
    const v = `${MARQUE}-${lettre}-${++n}`;
    traces.push(v);
    return v;
  };
  return { lettre, traces, numero };
}

async function fiche(e: ReturnType<typeof entrepriseVide>, plus: Record<string, unknown> = {}) {
  const raisonSociale = `Entreprise-${e.lettre}-${randomUUID().slice(0, 8)}`;
  const { id } = await prisma.client.create({
    data: {
      numero: e.numero(),
      type: "entreprise",
      raisonSociale,
      adresseVille: `Ville-${e.lettre}-${randomUUID().slice(0, 6)}`,
      ...plus,
    } as never,
  });
  clients.push(id);
  e.traces.push(id, raisonSociale);
  return { id, raisonSociale };
}

async function membre(clientId: string, role: Role, nom: string) {
  const email = `${randomUUID()}@exemple.invalid`;
  const emailHash = hashEmailForLookup(email) as string;
  const contact = await prisma.clientContact.create({
    data: {
      clientId,
      nom,
      origine: "saisie",
      adresses: { create: { email, emailHash, nature: "pro" } },
    },
  });
  const m = await prisma.espaceClientMembre.create({
    data: { clientId, contactId: contact.id, emailHash, role, derniereConnexionLe: new Date() },
  });
  const jeton = nouveauJeton();
  await prisma.espaceClientSession.create({
    data: {
      membreId: m.id,
      tokenHash: hacherToken(jeton),
      expiresAt: new Date(Date.now() + 86_400_000),
    },
  });
  return { membreId: m.id, contactId: contact.id, clientId, role, jeton, email, nom };
}
type Membre = Awaited<ReturnType<typeof membre>>;

async function document(numero: string, type: string, plus: Record<string, unknown> = {}) {
  const { id } = await prisma.documentGenere.create({
    data: {
      type,
      numero,
      hashSha256: "0".repeat(64),
      suppressionPrevueAt: new Date("2031-01-01"),
      ...plus,
    } as never,
  });
  return { genre: "document", id, numero };
}

async function session(numero: string, plus: Record<string, unknown>) {
  const { id } = await prisma.trainingSession.create({
    data: {
      numero,
      titreSession: "Titre interne de session",
      formationId,
      statut: "realisee",
      dateDebut: new Date("2026-03-02T08:00:00Z"),
      dateFin: new Date("2026-03-02T16:00:00Z"),
      modalite: "presentiel",
      montantHtCents: 100_000,
      nbParticipantsPrevus: 5,
      ...plus,
    } as never,
  });
  sessions.push(id);
  return id;
}

const OCTETS = Buffer.from("%PDF-1.4 compte rendu d'essai");

/** Une entreprise complète : une prestation de chaque forme, une pièce de chaque type. */
async function entreprise(lettre: string) {
  const e = entrepriseVide(lettre);
  const s = siren();
  const f = await fiche(e, { siren: s });
  const clientId = f.id;

  const devisSimple = async (plus: Record<string, unknown> = {}) => {
    const pdf = await document(e.numero(), "devis", { clientId });
    const numero = e.numero();
    const { id } = await prisma.devis.create({
      data: {
        numero,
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
    return { genre: "devis", id, numero };
  };
  const facture = async (type: "facture" | "avoir", plus: Record<string, unknown>) => {
    const numero = e.numero();
    const pdf = await document(e.numero(), type, {});
    const { id } = await prisma.factureFormation.create({
      data: {
        numero,
        clientId,
        destinataire: "entreprise",
        destinataireNom: f.raisonSociale,
        montantHtCents: 1000,
        statut: "emise",
        emiseAt: new Date(),
        documentId: pdf.id,
        ...plus,
      } as never,
    });
    return { genre: "facture", id, numero };
  };

  const devis = await devisSimple();
  const numeroSession = e.numero();
  const intra = await session(numeroSession, { clientId });
  const { id: traineeId } = await prisma.trainee.create({
    data: { nom: `Salarie-${lettre}`, prenom: "Alix", email: `${e.numero()}@exemple.invalid` },
  });
  const { id: inscriptionId } = await prisma.enrollment.create({
    data: { sessionId: intra, traineeId, financementType: "opco" },
  });
  // Convoqué, envoi arrivé : sans quoi aucune pièce qui le nomme ne s'affiche (ADR 0086).
  await document(e.numero(), "convocation", {
    sessionId: intra,
    traineeId,
    envoyeAt: new Date(),
    createdAt: new Date("2027-01-05T08:00:00Z"),
  });
  await prisma.emailLog.create({
    data: {
      template: "qualiopi-convocation",
      recipient: `${MARQUE}@exemple.invalid`,
      entityType: "Enrollment",
      entityId: inscriptionId,
      status: "sent",
      sentAt: new Date("2027-01-06T08:00:00Z"),
      createdAt: new Date("2027-01-06T08:00:00Z"),
    } as never,
  });
  const deSession = await facture("facture", { sessionId: intra });
  const avoir = await facture("avoir", { avoirDeId: deSession.id });
  const convention = await document(e.numero(), "convention", { clientId, sessionId: intra });
  const tripartite = await document(e.numero(), "convention_tripartite", {
    clientId,
    sessionId: intra,
  });
  const programme = await document(e.numero(), "programme", { sessionId: intra });
  const certificat = await document(e.numero(), "certificat_realisation", {
    sessionId: intra,
    traineeId,
  });

  // Un projet avec son compte rendu.
  const numeroProjet = e.numero().slice(-40);
  const { id: projetId } = await prisma.projet.create({
    data: {
      numero: numeroProjet,
      clientId,
      titre: `Titre interne ${lettre}`,
      createdAt: new Date("2027-01-05"),
      suivi: { create: { type: "formation" } },
    } as never,
  });
  const devisDeProjet = await devisSimple();
  await prisma.projetDevis.create({ data: { devisId: devisDeProjet.id, projetId, clientId } });
  const { id: documentProjetId } = await prisma.documentProjet.create({
    data: {
      clientId,
      projetId,
      cote: "envoye_au_client",
      nature: "compte_rendu",
      titre: `Titre interne ${lettre}`,
      envoyeLe: new Date("2027-01-06"),
      createdAt: new Date("2027-01-06"),
      fichierNom: `interne-${lettre}.pdf`,
      fichierFormat: "pdf",
      fichierTailleOctets: OCTETS.length,
      fichierSha256: createHash("sha256").update(OCTETS).digest("hex"),
      analyseAntivirus: "sain",
      analyseLe: new Date("2027-01-06"),
      contenu: { create: { octets: OCTETS } },
    } as never,
  });

  const numeroMission = e.numero();
  const { id: missionId } = await prisma.auditMission.create({
    data: {
      numero: numeroMission,
      clientId,
      titre: `Titre interne ${lettre}`,
      dateDebut: new Date("2027-05-03"),
      dateFin: new Date("2027-05-04"),
      montantHtCents: 1000,
    },
  });
  const numeroCoaching = e.numero();
  const { id: coachingId } = await prisma.coachingContract.create({
    data: { numero: numeroCoaching, clientId, interventionSlug: MARQUE, montantHtCents: 1000 },
  });

  const membres = {} as Record<Role, Membre>;
  for (const role of ROLES) {
    membres[role] = await membre(clientId, role, `Personne ${lettre} ${role}`);
  }
  for (const m of Object.values(membres)) e.traces.push(m.membreId, m.email, m.nom);
  e.traces.push(devis.id, intra, projetId, missionId, coachingId, traineeId, documentProjetId);
  const documents = [convention, tripartite, programme, certificat];
  e.traces.push(...documents.map((p) => p.id), deSession.id, avoir.id);
  // Le nom du salarié et les titres internes ne sortent jamais, pas même chez soi.
  const jamais = [`Salarie-${lettre}`, `Titre interne ${lettre}`, `interne-${lettre}.pdf`, s];

  return {
    ...f,
    traces: e.traces,
    jamais,
    membres,
    pieces: { devis, deSession, avoir, convention, tripartite, programme, certificat },
    documentProjet: { genre: "document_projet", id: documentProjetId },
    cles: [
      `projet-${projetId}`,
      `devis-${devis.id}`,
      `session-${intra}`,
      `mission-${missionId}`,
      `coaching-${coachingId}`,
    ],
  };
}
type Entreprise = Awaited<ReturnType<typeof entreprise>>;

// ── Les gestes ───────────────────────────────────────────────────────────────

const P = Promise.resolve({ locale: "fr" });
const q = (o: Record<string, string> = {}) => Promise.resolve(o);
const html = async (m: Membre | { jeton: string }, page: () => Promise<unknown>) => {
  d.cookie = m.jeton;
  return renderToStaticMarkup((await page()) as never);
};

/** Toutes les pages qu'un membre peut ouvrir, rendues. */
async function toutesLesPages(m: Membre, cles: readonly string[], demandes: string[] = []) {
  const pages: [string, () => Promise<unknown>][] = [
    ["accueil", () => Accueil({ params: P, searchParams: q() })],
    ["accueil?toutes=1", () => Accueil({ params: P, searchParams: q({ toutes: "1" }) })],
    ["documents", () => Documents({ params: P, searchParams: q() })],
    ["compte", () => Compte({ params: P, searchParams: q() })],
  ];
  for (const famille of ["devis", "factures", "conventions", "attestations", "livrables"]) {
    pages.push([
      `documents?famille=${famille}`,
      () => Documents({ params: P, searchParams: q({ famille }) }),
    ]);
  }
  for (const cle of cles) {
    pages.push([cle, () => Prestation({ params: Promise.resolve({ locale: "fr", cle }) })]);
  }
  for (const id of demandes) {
    for (const o of [
      { personne: id },
      { personne: id, retirer: "1" },
      { etat: "invitation_envoyee", qui: id },
    ]) {
      pages.push([`compte?${id}`, () => Compte({ params: P, searchParams: q(o) })]);
    }
  }
  const rendues: { nom: string; html: string }[] = [];
  for (const [nom, page] of pages) {
    try {
      rendues.push({ nom, html: await html(m, page) });
    } catch (e) {
      if (!(e instanceof Error) || e.message !== "INTROUVABLE") throw e;
    }
  }
  return rendues;
}

/** Une valeur vide ou brute à l'écran. */
const TROU = />\s*(undefined|null|NaN)\s*<|Invalid Date|\[object |N°(\s|\u00a0|&nbsp;)*</;

async function telecharger(m: Membre, p: { genre: string; id: string }, suite = "") {
  const url = `${SITE_URL}${R.CHEMIN_ESPACE_CLIENT}/pieces/${p.genre}/${p.id}${suite}`;
  const requete = new NextRequest(url, { headers: { cookie: `${R.COOKIE_SESSION}=${m.jeton}` } });
  return PIECE.GET(requete, {
    params: Promise.resolve({ locale: "fr", genre: p.genre, id: p.id }),
  });
}

let A: Entreprise;
let B: Entreprise;

beforeAll(async () => {
  reglageDAvant = await prisma.setting.findUnique({
    where: { key: CLE_ESPACE_CLIENT },
    select: { value: true },
  });
  await prisma.setting.upsert({
    where: { key: CLE_ESPACE_CLIENT },
    create: { key: CLE_ESPACE_CLIENT, value: { etat: "ouvert" } },
    update: { value: { etat: "ouvert" } },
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
  formationId = (
    await prisma.formation.create({
      data: {
        numero: MARQUE,
        slug: MARQUE,
        titre: "Formation d'essai",
        offreSiteId: offre.id,
        dureeHeures: 7,
      },
    })
  ).id;
  A = await entreprise("A");
  B = await entreprise("B");
});

beforeEach(() => {
  d.cookie = "";
  d.apres.length = 0;
  d.signer.mockReset().mockResolvedValue("https://stockage.invalid/signee");
  d.file.mockReset().mockResolvedValue({ enqueued: true });
});

afterAll(async () => {
  verifierBaseJetable();
  const dans = { clientId: { in: clients } };
  const marque = { startsWith: MARQUE };
  await prisma.$transaction(async (tx) => {
    // Journaux en ajout seul, clés étrangères RESTRICT : les déclencheurs se taisent le temps du ménage.
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.espaceClientJournal.deleteMany({ where: dans });
    await tx.espaceClientSession.deleteMany({ where: { membre: dans } });
    await tx.espaceClientLien.deleteMany({ where: { membre: dans } });
    await tx.espaceClientMembre.deleteMany({ where: dans });
    await tx.clientContactAdresse.deleteMany({ where: { contact: dans } });
    await tx.clientContact.deleteMany({ where: dans });
    await tx.factureFormation.deleteMany({ where: dans });
    await tx.emailLog.deleteMany({ where: { recipient: `${MARQUE}@exemple.invalid` } });
    await tx.enrollment.deleteMany({ where: { sessionId: { in: sessions } } });
    await tx.projetDevis.deleteMany({ where: dans });
    const documents = await tx.documentProjet.findMany({ where: dans, select: { id: true } });
    const deCesDocuments = { documentId: { in: documents.map((x) => x.id) } };
    await tx.documentProjetContenu.deleteMany({ where: deCesDocuments });
    await tx.documentProjet.deleteMany({ where: dans });
    await tx.projetSuivi.deleteMany({ where: { projet: dans } });
    await tx.auditMission.deleteMany({ where: dans });
    await tx.coachingContract.deleteMany({ where: dans });
    await tx.devis.deleteMany({ where: dans });
    await tx.documentGenere.deleteMany({ where: { numero: marque } });
    await tx.trainingSession.deleteMany({ where: { id: { in: sessions } } });
    await tx.projet.deleteMany({ where: dans });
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

// ── Cloisonnement, jusqu'au HTML ─────────────────────────────────────────────

describe("cloisonnement : les pages rendues", () => {
  it.each(ROLES)(
    "%s de A : rien de B sur aucune page, même en forçant ses adresses",
    async (role) => {
      for (const [chez, autre] of [
        [A, B],
        [B, A],
      ] as const) {
        const demandes = [autre.membres.responsable.membreId, autre.membres.lecteur.membreId];
        const pages = await toutesLesPages(
          chez.membres[role],
          [...chez.cles, ...autre.cles],
          demandes,
        );
        // Témoins : les pages rendues sont bien celles de cette entreprise, et montrent ses pièces.
        expect(pages[0]!.html).toContain(chez.raisonSociale);
        const documents = pages.find((p) => p.nom === "documents")!.html;
        const voitLesDevis = role === "responsable" || role === "facturation";
        expect(documents.includes(chez.pieces.devis.numero)).toBe(voitLesDevis);
        const voitLesCertificats = role === "responsable" || role === "formation_rh";
        expect(documents.includes(chez.pieces.certificat.numero)).toBe(voitLesCertificats);
        for (const { nom, html: rendu } of pages) {
          for (const t of autre.traces) expect(rendu, `${nom} : ${t}`).not.toContain(t);
          for (const t of [...chez.jamais, ...autre.jamais]) {
            expect(rendu, `${nom} : ${t}`).not.toContain(t);
          }
          expect(rendu, nom).not.toMatch(TROU);
          // Ni jeton, ni empreinte.
          expect(rendu, nom).not.toContain(chez.membres[role].jeton);
          expect(rendu, nom).not.toMatch(/[0-9a-f]{64}/);
        }
      }
    },
  );

  it("chaque forme d'adresse de prestation de B : introuvable chez A ; chez B elle s'ouvre", async () => {
    const ouvrir = (m: Membre, cle: string) =>
      html(m, () => Prestation({ params: Promise.resolve({ locale: "fr", cle }) }));
    for (const role of ROLES) {
      for (const cle of B.cles) {
        await expect(ouvrir(A.membres[role], cle), `${role} ${cle}`).rejects.toThrow("INTROUVABLE");
      }
    }
    // Témoins : la forme projet, mission et coaching existe bien chez son propriétaire.
    const siennes = (await lireMesPrestations(B.membres.responsable))!.prestations.map((p) =>
      p.cle.replace(":", "-"),
    );
    expect(siennes.map((c) => c.split("-")[0])).toEqual(
      expect.arrayContaining(["projet", "devis", "session", "mission", "coaching"]),
    );
    for (const cle of siennes) {
      expect(await ouvrir(B.membres.responsable, cle), cle).toContain(B.membres.responsable.nom);
    }
  });

  it("session inter qui porte le devis et le projet de A : B n'en voit rien", async () => {
    const eA = entrepriseVide("A2");
    const eB = entrepriseVide("B2");
    const a = await fiche(eA);
    const b = await fiche(eB);
    const numeroDevis = eA.numero();
    const { id: devisId } = await prisma.devis.create({
      data: {
        numero: numeroDevis,
        clientId: a.id,
        statut: "accepte",
        lignes: [],
        montantTotalHtCents: 1000,
        mentionTva: "TVA 20 %",
        dateValidite: new Date("2027-06-01"),
      } as never,
    });
    const numeroProjet = eA.numero().slice(-40);
    const { id: projetId } = await prisma.projet.create({
      data: { numero: numeroProjet, clientId: a.id, titre: "Interne" } as never,
    });
    const inter = await session(eB.numero(), {
      interEntreprises: true,
      clientId: a.id,
      devisId,
      projetId,
    });
    const { id: traineeId } = await prisma.trainee.create({
      data: { nom: "Essai", prenom: "Alix", email: `${eB.numero()}@exemple.invalid` },
    });
    await prisma.enrollment.create({ data: { sessionId: inter, traineeId, clientId: b.id } });
    const m = await membre(b.id, "responsable", "Personne B2");

    const lues = (await lireMesPrestations(m))!.prestations;
    expect(lues.map((p) => p.cle)).toEqual([`session:${inter}`]);
    expect(JSON.stringify(lues)).not.toMatch(new RegExp(`${devisId}|${projetId}`));
    for (const { nom, html: rendu } of await toutesLesPages(m, [`session-${inter}`])) {
      for (const t of [numeroDevis, numeroProjet, devisId, projetId, a.raisonSociale]) {
        expect(rendu, `${nom} : ${t}`).not.toContain(t);
      }
    }
  });
});

// ── États vides ──────────────────────────────────────────────────────────────

describe("entreprise sans rien : les quatre pages réelles", () => {
  it.each(ROLES)("%s : des écrans vides dits en clair, aucune valeur vide", async (role) => {
    const e = entrepriseVide("V");
    const v = await fiche(e, { adresseVille: null });
    const m = await membre(v.id, role, "Camille Vide");
    expect((await lireMesPieces(m))!.pieces).toEqual([]);
    expect((await lireMesPrestations(m))!.prestations).toEqual([]);

    const pages = await toutesLesPages(m, [`session-${randomUUID()}`]);
    // Accueil, ?toutes=1, documents, compte et les cinq filtres ; la prestation inventée est introuvable.
    expect(pages).toHaveLength(9);
    const de = (nom: string) => pages.find((p) => p.nom === nom)!.html;
    expect(de("accueil")).toContain("Votre espace est prêt.");
    // Le Lecteur n'a aucune famille de pièces (ADR 0086, REFONTE-462) : l'écran le dit.
    expect(de("documents")).toContain(
      role === "lecteur"
        ? "Votre rôle ne donne pas accès aux documents."
        : "Aucun document à afficher pour l’instant.",
    );
    for (const { nom, html: rendu } of pages) {
      expect(rendu, nom).toContain("Camille Vide");
      expect(rendu, nom).not.toMatch(TROU);
      expect(rendu, nom).not.toContain(`${R.CHEMIN_ESPACE_CLIENT}/pieces/`);
      for (const t of [...A.traces, ...B.traces]) expect(rendu, `${nom} : ${t}`).not.toContain(t);
    }
  });
});

// ── Le fichier de chaque type ────────────────────────────────────────────────

describe("télécharger chaque type de pièce", () => {
  it.each([
    ["devis", "devis"],
    ["deSession", "facture"],
    ["avoir", "avoir"],
    ["convention", "convention"],
    ["tripartite", "convention_tripartite"],
    ["programme", "programme"],
    ["certificat", "certificat_realisation"],
  ] as const)("%s : lecture puis enregistrement, nom en PDF avec son numéro", async (cle, type) => {
    const p: Piece = A.pieces[cle];
    const m = A.membres.responsable;
    const vue = (await lireMesPieces(m))!.pieces.find((x) => x.id === p.id);
    expect(vue).toMatchObject({ type, numero: p.numero, servable: true, format: "PDF" });

    for (const [suite, disposition] of [
      ["", "inline"],
      ["?dl=1", "attachment"],
    ] as const) {
      d.signer.mockClear();
      const r = await telecharger(m, p, suite);
      expect([r.status, r.headers.get("location")]).toEqual([
        302,
        "https://stockage.invalid/signee",
      ]);
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      const [, duree, options] = d.signer.mock.calls[0]!;
      expect(duree).toBe(120);
      expect(options.fichier.disposition).toBe(disposition);
      expect(options.fichier.nom).toMatch(/\.pdf$/);
      expect(options.fichier.nom).toContain(p.numero);
    }
    // La même adresse, avec la session de B.
    d.signer.mockClear();
    expect((await telecharger(B.membres.responsable, p)).status).toBe(404);
    expect(d.signer).not.toHaveBeenCalled();
  });

  it("compte rendu : les octets, en pièce jointe, sous un nom neutre ; 404 pour B", async () => {
    const r = await telecharger(A.membres.responsable, A.documentProjet);
    expect(r.status).toBe(200);
    expect(Buffer.from(await r.arrayBuffer()).equals(OCTETS)).toBe(true);
    const disposition = r.headers.get("content-disposition") ?? "";
    expect(disposition).toContain("attachment");
    expect(disposition).toContain("document-axion-ia-2027-01-06.pdf");
    expect(disposition).not.toContain("interne");
    expect((await telecharger(B.membres.responsable, A.documentProjet)).status).toBe(404);
  });
});

// ── La chaîne entière ────────────────────────────────────────────────────────

describe("de l'invitation à la déconnexion, lien expiré compris", () => {
  const depuisLeSite = (chemin: string, cookies: string, corps?: string) =>
    new NextRequest(`${SITE_URL}${chemin}`, {
      method: corps === undefined ? "GET" : "POST",
      ...(corps === undefined ? {} : { body: corps }),
      headers: {
        cookie: cookies,
        "sec-fetch-site": "same-origin",
        ...(corps === undefined
          ? {}
          : {
              "content-type": "application/x-www-form-urlencoded",
              "content-length": String(Buffer.byteLength(corps)),
            }),
      },
    });
  const jetonEnvoye = () => {
    const charge = JSON.stringify(d.file.mock.calls.at(-1));
    return new RegExp(`${R.CHEMIN_ACCES}/([A-Za-z0-9_-]{43})`).exec(charge)![1]!;
  };
  const vers = (r: { headers: Headers }) => r.headers.get("location")?.replace(SITE_URL, "");
  const ouvrirLien = (jeton: string) =>
    LIEN.GET(depuisLeSite(`${R.CHEMIN_ACCES}/${jeton}`, ""), {
      params: Promise.resolve({ locale: "fr", jeton }),
    });

  it("lien expiré refusé, nouveau lien demandé, entrée, puis sortie : plus aucune page", async () => {
    const e = entrepriseVide("C");
    const c = await fiche(e);
    const email = `${randomUUID()}@exemple.invalid`;
    const contact = await prisma.clientContact.create({
      data: {
        clientId: c.id,
        nom: "Camille Chaîne",
        origine: "saisie",
        adresses: {
          create: { email, emailHash: hashEmailForLookup(email) as string, nature: "pro" },
        },
      },
    });
    const invite = await inviterMembre({
      clientId: c.id,
      contactId: contact.id,
      email,
      role: "responsable",
      invitePar: randomUUID(),
    });
    expect(invite.ok).toBe(true);
    const perime = jetonEnvoye();
    await prisma.espaceClientLien.updateMany({
      where: { tokenHash: hacherToken(perime) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(vers(await ouvrirLien(perime))).toBe(R.CHEMIN_ACCES_INVALIDE);

    // Demande d'un nouveau lien : la réponse d'abord, le travail après.
    const demande = await DEMANDE.POST(
      depuisLeSite(R.CHEMIN_DEMANDER_ENVOI, "", `email=${encodeURIComponent(email)}`),
      { params: P },
    );
    expect(vers(demande)).toBe(`${R.CHEMIN_DEMANDER}?etat=envoye`);
    for (const tache of d.apres) await tache();
    const neuf = jetonEnvoye();
    expect(neuf).not.toBe(perime);

    const ouvert = await ouvrirLien(neuf);
    expect(vers(ouvert)).toBe(R.CHEMIN_ENTRER);
    const entre = await VALIDER.POST(
      depuisLeSite(R.CHEMIN_VALIDER, `${R.COOKIE_PRE_ENTREE}=${neuf}`, ""),
      { params: P },
    );
    expect(vers(entre)).toBe(R.CHEMIN_ESPACE_CLIENT);
    const jeton = entre.cookies.get(R.COOKIE_SESSION)!.value;
    const accueil = () => Accueil({ params: P, searchParams: q() });
    expect(await html({ jeton }, accueil)).toContain(c.raisonSociale);

    const sortie = await QUITTER.POST(
      depuisLeSite(R.CHEMIN_QUITTER, `${R.COOKIE_SESSION}=${jeton}`, ""),
      { params: P },
    );
    expect(sortie.cookies.get(R.COOKIE_SESSION)!.value).toBe("");
    // L'ancien cookie, rejoué : « demander un lien », page comme pièce.
    await expect(html({ jeton }, accueil)).rejects.toThrow(
      `REDIRIGE ${R.CHEMIN_DEMANDER}?etat=session`,
    );
    const rejoue = await telecharger({ jeton } as Membre, A.pieces.devis);
    expect(vers(rejoue)).toBe(R.CHEMIN_DEMANDER);
  });
});
