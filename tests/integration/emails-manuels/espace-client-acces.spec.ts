/**
 * Espace client (ADR 0086, lot L4) : inviter, entrer, redemander, retirer, contre un vrai Postgres
 * migré et par les VRAIES routes. Seuls sont doublés la file d'e-mails (le lien envoyé s'y lit) et le
 * compteur de débit (ses pannes se commandent). Sans `DATABASE_URL`, il ÉCHOUE. Rangé ici, à côté de
 * `espace-client-et-fusion.spec.ts`, car Gate D joue ce dossier.
 */
import { randomInt, randomUUID } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// Le service d'alertes et la console tirent `next-auth`, qui ne se charge pas sous Vitest.
vi.mock("next-auth", () => ({
  default: () => ({ auth: async () => null, handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
  AuthError: class extends Error {},
  CredentialsSignin: class extends Error {},
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@/features/dossier-client/acces", async (o) => ({
  ...(await o<typeof import("@/features/dossier-client/acces")>()),
  exigerAccesEchanges: async () => ({ userId: null, role: "super_admin" }),
}));
vi.mock("@/server/actions/qualiopi/_guards", async (o) => ({
  ...(await o<typeof import("../../../src/server/actions/qualiopi/_guards")>()),
  requireAdminWrite: async () => ({ userId: d.adminId, role: "super_admin" }),
}));
// Hors d'une requête, les en-têtes n'existent pas ; la trace d'un changement de SIREN les exige.
vi.mock("@/server/qualiopi/journal/contexte-requete", () => ({
  contexteRequeteQualiopi: async () => ({ ipAddress: null, userAgent: null }),
}));
vi.mock("next/cache", async (o) => ({
  ...(await o<typeof import("next/cache")>()),
  revalidatePath: () => undefined,
}));

const d = vi.hoisted(() => ({
  apres: [] as Array<() => unknown>,
  envois: [] as Array<{
    gabarit: string;
    a: string;
    charge: Record<string, unknown>;
    options: unknown;
  }>,
  limite: vi.fn(),
  file: vi.fn(),
  panneFait: false,
  /** Un compte inconnu ici fait refuser la trace par la base (clé étrangère du journal). */
  adminId: null as string | null,
}));
vi.mock("next/server", async (o) => ({
  ...(await o<typeof import("next/server")>()),
  after: (f: () => unknown) => void d.apres.push(f),
}));
vi.mock("@/lib/rate-limit", async (o) => ({
  ...(await o<typeof import("@/lib/rate-limit")>()),
  checkRateLimit: d.limite,
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: d.file }));
// La dernière étape de « Modifier la fiche » : une panne commandée y annule toute la transaction.
vi.mock("@/server/partners-sync/producteurs/client", async (o) => {
  const reel = await o<typeof import("@/server/partners-sync/producteurs/client")>();
  return {
    ...reel,
    emettreFaitClient: async (...a: Parameters<typeof reel.emettreFaitClient>) => {
      if (d.panneFait) throw new Error("panne du fait");
      return reel.emettreFaitClient(...a);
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
// L'effacement relit des adresses chiffrées avant de poser sa trace durable. Sans clé, la trace serait
// « incomplète », ce qui arrête tous les envois du bouton « Écrire un e-mail », donc les autres fichiers.
// La même clé d'essai qu'eux : leurs lignes doivent rester lisibles ici.
process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
const DEBUT = new Date();

const { prisma } = await import("../../../src/lib/prisma");
const { hashEmailForLookup } = await import("../../../src/lib/security/email-hash");
const { hacherToken } = await import("../../../src/server/qualiopi/tokens/hacher-token");
const { SITE_URL } = await import("../../../src/lib/site-url");
const { luhnValid } = await import("../../../src/lib/siret");
const { inviterMembre } = await import("../../../src/server/espace-client/acces/inviter");
const { entrerParLien } = await import("../../../src/server/espace-client/acces/entrer");
const { verifierLien } = await import("../../../src/server/espace-client/acces/liens");
const { fermerSession, lireSession } =
  await import("../../../src/server/espace-client/acces/session");
const { couperTousLesAcces, retirerMembre, revoquerAccesDuMembre } =
  await import("../../../src/server/espace-client/acces/retirer");
const { retirerMembresEspaceClient } =
  await import("../../../src/features/dossier-client/couper-acces-espace-client");
const { effacerCibleParAdresses, purgerPilote } = await import("../../../src/lib/rgpd-erase");
const { exporterDossierClientPour } = await import("../../../src/lib/rgpd-dossier-client");
const { CLE_ESPACE_CLIENT } = await import("../../../src/server/espace-client/interrupteur");
const { ecarterPourDemandeEffacement } =
  await import("../../../src/server/rgpd/ecarter-au-lieu-d-effacer");
const { archiver, desarchiver } = await import("../../../src/features/dossier-client/fiche/profil");
const { annulerDepartFormAction, noterDepartFormAction } =
  await import("../../../src/features/dossier-client/fiche/actions-depart");
const { changerTypeClientAction, updateClientAction } =
  await import("../../../src/server/actions/qualiopi/clients");
const { definirContactFacturation } =
  await import("../../../src/server/qualiopi/crm/contact-facturation");
const { cibleIdAlerteDepuisEmpreinte } = await import("../../../src/server/rgpd/constantes");
const R = await import("../../../src/server/espace-client/routes");
const { plafondLiensParHeure } = await import("../../../src/server/espace-client/acces/regles");
const APP = "../../../src/app/[locale]/espace-client";
const routeLien = await import(/* @vite-ignore */ `${APP}/acces/[jeton]/route`);
const routeEntrer = await import(/* @vite-ignore */ `${APP}/acces/valider/route`);
const routeDemande = await import(/* @vite-ignore */ `${APP}/demander-acces/envoi/route`);
const routeQuitter = await import(/* @vite-ignore */ `${APP}/quitter/route`);

// ── Le décor ─────────────────────────────────────────────────────────────────

const MARQUE = `ec-acces-${Date.now()}`;
const crees: string[] = [];
let reglageDAvant: { value: unknown } | null = null;

const reglerEspace = (etat: string | null) =>
  etat === null
    ? prisma.setting.deleteMany({ where: { key: CLE_ESPACE_CLIENT } })
    : prisma.setting.upsert({
        where: { key: CLE_ESPACE_CLIENT },
        create: { key: CLE_ESPACE_CLIENT, value: { etat } },
        update: { value: { etat } },
      });

async function fiche(plus: { type?: "entreprise" | "particulier"; test?: boolean } = {}) {
  const c = await prisma.client.create({
    data: {
      numero: `T-${randomUUID().slice(0, 20)}`,
      type: plus.type ?? "entreprise",
      raisonSociale: `${MARQUE} ${crees.length}`,
    },
    select: { id: true, raisonSociale: true },
  });
  crees.push(c.id);
  if (plus.test) await prisma.clientTestInterne.create({ data: { clientId: c.id } });
  return c;
}

async function personne(clientId: string, ...emails: string[]) {
  const adresses = emails.length > 0 ? emails : [`p-${randomUUID()}@exemple.invalid`];
  const c = await prisma.clientContact.create({
    data: {
      clientId,
      nom: "Camille Dupré",
      prenom: "Camille",
      nomFamille: "Dupré",
      origine: "saisie",
      adresses: {
        create: adresses.map((email) => ({
          email,
          emailHash: hashEmailForLookup(email) as string,
          nature: "pro" as const,
        })),
      },
    },
    select: { id: true },
  });
  return { contactId: c.id, email: adresses[0] as string };
}

const PAR = randomUUID();
const jetonEnvoye = (i = d.envois.length - 1): string =>
  String(d.envois[i]?.charge["lienEspaceClient"]).split("/").at(-1) as string;

/** Un membre invité ; rend son lien. */
async function invite(clientId: string, role = "responsable", ...emails: string[]) {
  const p = await personne(clientId, ...emails);
  const r = await inviterMembre({ clientId, ...p, role: role as never, invitePar: PAR });
  if (!r.ok) throw new Error(`invitation refusée : ${r.refus}`);
  return { ...p, membreId: r.membreId, lien: jetonEnvoye() };
}

const connecter = async (lien: string): Promise<string> => {
  const s = await entrerParLien(lien);
  if (s === null) throw new Error("entrée refusée");
  return s;
};

/** L'état d'un membre : son retrait, et ce qui reste ouvert. */
async function etatDuMembre(id: string) {
  const m = await prisma.espaceClientMembre.findUniqueOrThrow({
    where: { id },
    include: { liens: true, sessions: true },
  });
  return {
    motif: m.retireMotif,
    ouverts: [...m.liens, ...m.sessions].filter((x) => x.revokedAt === null).length,
  };
}

const FR = { locale: "fr" };
const ctx = <T>(p: T) => ({ params: Promise.resolve(p) });
const cookies = (r: Response) => r.headers.getSetCookie();
const vers = (r: Response) => r.headers.get("location")?.replace(SITE_URL, "");

const ouvrirLien = (jeton: string, locale = "fr"): Promise<Response> =>
  routeLien.GET(new NextRequest(`${SITE_URL}${R.CHEMIN_ACCES}/${jeton}`), ctx({ locale, jeton }));

const poster = (
  chemin: string,
  plus: { cookie?: string; entetes?: Record<string, string>; corps?: string } = {},
) =>
  new NextRequest(`${SITE_URL}${chemin}`, {
    method: "POST",
    headers: {
      "sec-fetch-site": "same-origin",
      origin: "null",
      ...(plus.cookie ? { cookie: plus.cookie } : {}),
      ...(plus.corps === undefined
        ? {}
        : {
            "content-type": "application/x-www-form-urlencoded",
            "content-length": String(plus.corps.length),
          }),
      ...plus.entetes,
    },
    ...(plus.corps === undefined ? {} : { body: plus.corps }),
  });

const cliquerEntrer = (lien: string, entetes: Record<string, string> = {}): Promise<Response> =>
  routeEntrer.POST(
    poster(R.CHEMIN_VALIDER, { cookie: `${R.COOKIE_PRE_ENTREE}=${lien}`, entetes }),
    ctx(FR),
  );

const demander = (email: string): Promise<Response> =>
  routeDemande.POST(
    poster(R.CHEMIN_DEMANDER_ENVOI, { corps: new URLSearchParams({ email }).toString() }),
    ctx(FR),
  );
/** Le travail remis à plus tard par `after`. */
const jouerApres = async () => {
  for (const f of d.apres.splice(0)) await f();
};

/** Une autre transaction attend un verrou : elle est arrivée où on l'attendait. */
const attendreUnVerrou = () =>
  vi.waitFor(async () => {
    const [r] = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    expect(Number(r?.n)).toBeGreaterThan(0);
  });

const PERMIS = { allowed: true, count: 1, remaining: 1, resetAt: 0, panne: false };

beforeAll(async () => {
  reglageDAvant = await prisma.setting.findUnique({
    where: { key: CLE_ESPACE_CLIENT },
    select: { value: true },
  });
});

beforeEach(async () => {
  d.apres.length = 0;
  d.envois.length = 0;
  d.limite.mockReset().mockResolvedValue(PERMIS);
  d.file.mockReset().mockImplementation(async (gabarit, a, _l, charge, options) => {
    d.envois.push({ gabarit, a, charge, options });
    return { enqueued: true };
  });
  await reglerEspace("ouvert");
  // Les plafonds se comptent sur une heure : chaque test repart de zéro, pour ses seules fiches.
  await prisma.espaceClientLien.deleteMany({ where: { membre: { clientId: { in: crees } } } });
});

afterAll(async () => {
  try {
    verifierBaseJetable();
    await prisma.$transaction(async (tx) => {
      const membres = { membre: { clientId: { in: crees } } };
      await tx.espaceClientLien.deleteMany({ where: membres });
      await tx.espaceClientSession.deleteMany({ where: membres });
      await tx.espaceClientMembre.deleteMany({ where: { clientId: { in: crees } } });
      await tx.clientContact.deleteMany({ where: { clientId: { in: crees } } });
      await tx.clientTestInterne.deleteMany({ where: { clientId: { in: crees } } });
      await tx.activityLog.deleteMany({ where: { targetType: "Client", targetId: { in: crees } } });
      await tx.client.deleteMany({ where: { id: { in: crees } } });
    });
    await prisma.setting.deleteMany({ where: { key: CLE_ESPACE_CLIENT } });
    if (reglageDAvant) {
      await prisma.setting.create({
        data: { key: CLE_ESPACE_CLIENT, value: reglageDAvant.value as never },
      });
    }
    // Les fichiers de ce dossier se jouent l'un après l'autre : ces traces sont toutes d'ici.
    const traces = { creeLe: { gte: DEBUT } };
    expect(await prisma.empreinteInterdite.count({ where: { ...traces, complete: false } })).toBe(
      0,
    );
    await prisma.empreinteInterdite.deleteMany({ where: traces });
    expect(await prisma.client.count({ where: { id: { in: crees } } })).toBe(0);
  } finally {
    await prisma.$disconnect();
  }
});

// ── Inviter ──────────────────────────────────────────────────────────────────

describe("inviter", () => {
  it("crée le membre et le lien, envoie l'invitation ; aucun jeton en clair en base", async () => {
    const f = await fiche();
    const m = await invite(f.id);
    expect(d.envois).toEqual([
      {
        gabarit: "espace-client-invitation",
        a: m.email,
        charge: {
          prenom: "Camille",
          entreprise: f.raisonSociale,
          lienEspaceClient: `${SITE_URL}/fr/espace-client/acces/${m.lien}`,
        },
        options: expect.objectContaining({
          removeOnComplete: true,
          removeOnFail: true,
        }),
      },
    ]);
    const session = await connecter(m.lien);
    const base = await prisma.espaceClientMembre.findUniqueOrThrow({
      where: { id: m.membreId },
      include: { liens: true, sessions: true },
    });
    expect(base).toMatchObject({
      role: "responsable",
      invitePar: PAR,
      retireLe: null,
      emailHash: hashEmailForLookup(m.email),
    });
    expect(base.liens[0]?.tokenHash).toBe(hacherToken(m.lien));
    expect(base.sessions[0]?.tokenHash).toBe(hacherToken(session));
    expect(JSON.stringify(base)).not.toMatch(new RegExp(`${m.lien}|${session}`));
    expect(session).not.toBe(m.lien);
  });

  it("invitation : 7 jours ; lien redemandé : 24 heures", async () => {
    const m = await invite((await fiche()).id);
    await demander(m.email);
    await jouerApres();
    const liens = await prisma.espaceClientLien.findMany({
      where: { membreId: m.membreId },
      orderBy: { creeLe: "asc" },
    });
    const heures = liens.map((l) => [
      l.nature,
      Math.round((l.expiresAt.getTime() - l.creeLe.getTime()) / 3_600_000),
    ]);
    expect(heures).toEqual([
      ["invitation", 168],
      ["redemande", 24],
    ]);
  });

  it("refuse tout ce qui n'est pas une personne active de CETTE fiche", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const chezB = await personne(b.id);
    const refus = async (
      clientId: string,
      p: { contactId: string; email: string },
      role: string,
    ) => {
      const r = await inviterMembre({ clientId, ...p, role: role as never, invitePar: PAR });
      return r.ok ? "accepté" : r.refus;
    };
    expect(await refus(a.id, chezB, "responsable")).toBe("personne_introuvable");
    expect(await refus(a.id, await personne(a.id), "lecteur")).toBe("responsable_d_abord");
    expect(await refus(a.id, await personne(a.id), "patron")).toBe("role_inconnu");
    const p = await personne(a.id);
    expect(await refus(a.id, { ...p, email: chezB.email }, "responsable")).toBe(
      "adresse_introuvable",
    );
    const parti = await personne(a.id);
    await prisma.clientContact.update({
      where: { id: parti.contactId },
      data: { statut: "parti" },
    });
    expect(await refus(a.id, parti, "responsable")).toBe("personne_introuvable");
    const boite = await personne(a.id, `rh@${randomUUID()}.invalid`);
    expect(await refus(a.id, boite, "responsable")).toBe("boite_generique");
    await invite(a.id);
    expect(await refus(a.id, boite, "formation_rh")).toBe("accepté");
    const seul = await fiche({ type: "particulier" });
    expect(await refus(seul.id, await personne(seul.id), "responsable")).toBe("fiche_sans_espace");
    expect(await prisma.espaceClientMembre.count({ where: { clientId: seul.id } })).toBe(0);
  });

  it("un seul membre par adresse et par fiche ; deux invitations simultanées : une seule passe", async () => {
    const f = await fiche();
    const inviter = (p: { contactId: string; email: string }) =>
      inviterMembre({ clientId: f.id, ...p, role: "responsable", invitePar: PAR });
    // Deux fiches personne à la même adresse (doublon né d'une fusion) : une seule a accès.
    const commune = `x-${randomUUID()}@exemple.invalid`;
    const [un, deux] = [await personne(f.id, commune), await personne(f.id, commune)];
    const doublon = await Promise.all([inviter(un), inviter(deux)]);
    expect(doublon.filter((x) => x.ok)).toHaveLength(1);
    expect(doublon).toContainEqual({ ok: false, refus: "adresse_deja_invitee" });

    const p = await personne(f.id);
    const r = await Promise.all([inviter(p), inviter(p), inviter(p)]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.filter((x) => !x.ok && x.refus === "deja_membre")).toHaveLength(2);
  });

  it("file d'e-mails en panne : le membre existe, l'échec se voit, sans jeton ni adresse au journal", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    d.file.mockImplementation(async (_g, a, _l, charge) => {
      throw new Error(`panne ${a} ${JSON.stringify(charge)}`);
    });
    const r = await inviterMembre({ clientId: f.id, ...p, role: "responsable", invitePar: PAR });
    expect(r).toMatchObject({ ok: true, emailEnFile: false });
    const ecrit = journal.mock.calls.flat().join(" ");
    journal.mockRestore();
    expect(ecrit).toContain("NON REMIS");
    expect(ecrit).not.toContain(p.email);
    expect(ecrit).not.toContain("/acces/");
  });
});

// ── Entrer ───────────────────────────────────────────────────────────────────

describe("le lien", () => {
  it("GET : pose la pré-entrée, renvoie vers une adresse sans jeton, ne consomme rien", async () => {
    const m = await invite((await fiche()).id);
    for (let i = 0; i < 3; i++) {
      const r = await ouvrirLien(m.lien);
      expect([r.status, vers(r)]).toEqual([303, R.CHEMIN_ENTRER]);
      expect(await r.text()).toBe("");
      expect(cookies(r)).toHaveLength(1);
      const c = cookies(r)[0] ?? "";
      expect(c).toMatch(new RegExp(`^${R.COOKIE_PRE_ENTREE}=${m.lien};`));
      for (const attribut of [
        "Path=/fr/espace-client/acces",
        "Max-Age=600",
        "Secure",
        "HttpOnly",
        "SameSite=lax",
      ]) {
        expect(c.split("; ")).toContain(attribut);
      }
      expect(r.headers.get("referrer-policy")).toBe("no-referrer");
      expect(r.headers.get("cache-control")).toContain("no-store");
      expect(r.headers.get("x-robots-tag")).toContain("noindex");
    }
    const [lien] = await prisma.espaceClientLien.findMany({ where: { membreId: m.membreId } });
    expect(lien?.usedAt).toBeNull();
    expect(await prisma.espaceClientSession.count({ where: { membreId: m.membreId } })).toBe(0);
  });

  it("POST : consomme, ouvre une session, ôte la pré-entrée ; le second POST est refusé", async () => {
    const m = await invite((await fiche()).id);
    const r = await cliquerEntrer(m.lien);
    expect([r.status, vers(r)]).toEqual([303, "/fr/espace-client"]);
    const [pre, session] = cookies(r);
    expect(pre).toMatch(new RegExp(`^${R.COOKIE_PRE_ENTREE}=;.*Max-Age=0`));
    expect(session).toMatch(new RegExp(`^${R.COOKIE_SESSION}=[\\w-]{43};`));
    for (const attribut of [
      "Path=/fr/espace-client",
      "Max-Age=2592000",
      "Secure",
      "HttpOnly",
      "SameSite=lax",
    ]) {
      expect(session?.split("; ")).toContain(attribut);
    }
    const encore = await cliquerEntrer(m.lien);
    expect(vers(encore)).toBe(R.CHEMIN_ACCES_INVALIDE);
    expect(cookies(encore).join()).not.toContain(R.COOKIE_SESSION);
  });

  it("dix entrées simultanées : une seule réussit, une seule session existe", async () => {
    const m = await invite((await fiche()).id);
    const r = await Promise.all(Array.from({ length: 10 }, () => entrerParLien(m.lien)));
    expect(r.filter((s) => s !== null)).toHaveLength(1);
    expect(await prisma.espaceClientSession.count({ where: { membreId: m.membreId } })).toBe(1);
  });

  it("inconnu, falsifié, expiré, révoqué, déjà servi : même réponse, au GET comme au POST", async () => {
    const f = await fiche();
    const m = await invite(f.id);
    const etats: Record<string, string> = {
      inconnu: "A".repeat(43),
      falsifie: `${m.lien.slice(0, -1)}${m.lien.endsWith("A") ? "B" : "A"}`,
      malforme: "x",
    };
    const poser = async (nom: string, data: object) => {
      const jeton = nom.padEnd(43, "z").slice(0, 43);
      await prisma.espaceClientLien.create({
        data: {
          membreId: m.membreId,
          tokenHash: hacherToken(jeton),
          nature: "redemande",
          expiresAt: new Date(Date.now() + 3_600_000),
          ...data,
        },
      });
      etats[nom] = jeton;
    };
    const tag = randomUUID().slice(0, 8);
    await poser(`expire-${tag}`, { expiresAt: new Date(Date.now() - 1000) });
    await poser(`revoque-${tag}`, { revokedAt: new Date() });
    await poser(`servi-${tag}`, { usedAt: new Date() });
    for (const [nom, jeton] of Object.entries(etats)) {
      const [g, p] = [await ouvrirLien(jeton), await cliquerEntrer(jeton)];
      expect([nom, g.status, vers(g), cookies(g)]).toEqual([nom, 303, R.CHEMIN_ACCES_INVALIDE, []]);
      expect([nom, p.status, vers(p)]).toEqual([nom, 303, R.CHEMIN_ACCES_INVALIDE]);
      expect(cookies(p).join()).not.toContain(R.COOKIE_SESSION);
      expect(await entrerParLien(jeton)).toBeNull();
    }
    // Contre-témoin : le vrai lien, lui, marche toujours.
    expect(await verifierLien(m.lien)).toEqual({
      personne: "Camille D.",
      entreprise: f.raisonSociale,
    });
    expect(await entrerParLien(m.lien)).not.toBeNull();
  });

  it.each([
    ["un autre site", { "sec-fetch-site": "cross-site" }],
    ["un sous-domaine", { "sec-fetch-site": "same-site" }],
    ["une autre origine", { origin: "https://exemple.invalid" }],
  ])("POST depuis %s : refusé, lien intact", async (_, entetes) => {
    const m = await invite((await fiche()).id);
    const r = await cliquerEntrer(m.lien, entetes as Record<string, string>);
    expect(vers(r)).toBe(R.CHEMIN_ACCES_INVALIDE);
    expect(cookies(r)).toEqual([]);
    expect(await verifierLien(m.lien)).not.toBeNull();
  });

  it("entrer éteint les autres liens en attente du membre", async () => {
    const m = await invite((await fiche()).id);
    await demander(m.email);
    await jouerApres();
    const second = jetonEnvoye();
    expect(second).not.toBe(m.lien);
    await connecter(second);
    expect(await verifierLien(m.lien)).toBeNull();
  });

  it("compteur en panne ou dépassé : ni pré-entrée, ni session, lien intact", async () => {
    const m = await invite((await fiche()).id);
    d.limite.mockResolvedValue({ ...PERMIS, allowed: false, panne: true });
    for (const r of [await ouvrirLien(m.lien), await cliquerEntrer(m.lien)]) {
      expect(vers(r)).toBe(`${R.CHEMIN_ACCES_INVALIDE}?etat=patientez`);
      expect(cookies(r)).toEqual([]);
    }
    for (const [, config] of d.limite.mock.calls) {
      expect(config).toMatchObject({ surPanne: "refuser" });
    }
    expect(await verifierLien(m.lien)).not.toBeNull();
  });
});

// ── La session ───────────────────────────────────────────────────────────────

describe("la session se relit en base à chaque requête", () => {
  it("rôle changé : effet à la requête suivante", async () => {
    const m = await invite((await fiche()).id);
    const s = await connecter(m.lien);
    expect((await lireSession(s))?.role).toBe("responsable");
    await prisma.espaceClientMembre.update({
      where: { id: m.membreId },
      data: { role: "lecteur" },
    });
    expect((await lireSession(s))?.role).toBe("lecteur");
  });

  it("membre retiré SANS révocation écrite : la session tombe quand même tout de suite", async () => {
    const m = await invite((await fiche()).id);
    const s = await connecter(m.lien);
    await prisma.espaceClientMembre.update({
      where: { id: m.membreId },
      data: { retireLe: new Date(), retireMotif: "retrait" },
    });
    expect(
      await prisma.espaceClientSession.count({ where: { membreId: m.membreId, revokedAt: null } }),
    ).toBe(1);
    expect(await lireSession(s)).toBeNull();
  });

  it("retirer : liens et sessions révoqués ; le dernier Responsable ne se retire pas", async () => {
    const f = await fiche();
    const chef = await invite(f.id);
    const autre = await invite(f.id, "lecteur");
    const s = await connecter(autre.lien);
    expect(await retirerMembre({ clientId: f.id, membreId: chef.membreId, acteurId: PAR })).toBe(
      "dernier_responsable",
    );
    expect(
      await retirerMembre({
        clientId: (await fiche()).id,
        membreId: autre.membreId,
        acteurId: PAR,
      }),
    ).toBe("introuvable");
    expect(await lireSession(s)).not.toBeNull();
    expect(await retirerMembre({ clientId: f.id, membreId: autre.membreId, acteurId: PAR })).toBe(
      "retire",
    );
    expect(await lireSession(s)).toBeNull();
    const m = await prisma.espaceClientMembre.findUniqueOrThrow({
      where: { id: autre.membreId },
      include: { liens: true, sessions: true },
    });
    expect(m.retireMotif).toBe("retrait");
    expect([...m.liens, ...m.sessions].every((x) => x.revokedAt !== null)).toBe(true);
  });

  it("couper tout : dernier Responsable compris, l'autre fiche intacte", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const [ma, mb] = [await invite(a.id), await invite(b.id)];
    const [sa, sb] = [await connecter(ma.lien), await connecter(mb.lien)];
    expect(await couperTousLesAcces(a.id, PAR)).toBe(1);
    expect(await lireSession(sa)).toBeNull();
    expect((await lireSession(sb))?.clientId).toBe(b.id);
  });

  it("révoquer sans retirer : la session tombe, le membre peut redemander un lien", async () => {
    const f = await fiche();
    const m = await invite(f.id);
    const s = await connecter(m.lien);
    await revoquerAccesDuMembre({ clientId: (await fiche()).id, membreId: m.membreId });
    expect(await lireSession(s)).not.toBeNull();
    await revoquerAccesDuMembre({ clientId: f.id, membreId: m.membreId });
    expect(await lireSession(s)).toBeNull();
    d.envois.length = 0;
    await demander(m.email);
    await jouerApres();
    expect(d.envois).toHaveLength(1);
  });

  it.each([
    [
      "personne partie",
      (m: { contactId: string }) =>
        prisma.clientContact.update({ where: { id: m.contactId }, data: { statut: "parti" } }),
    ],
    [
      "fiche passée en particulier",
      (_: unknown, clientId: string) =>
        prisma.client.update({ where: { id: clientId }, data: { type: "particulier" } }),
    ],
    ["espace refermé", () => reglerEspace("eteint")],
    ["espace en essai, vraie fiche", () => reglerEspace("essai")],
  ])("%s : session et lien ne valent plus rien", async (_, geste) => {
    const f = await fiche();
    const [m, n] = [await invite(f.id), await invite(f.id, "lecteur")];
    const s = await connecter(m.lien);
    await geste(m, f.id);
    expect(await lireSession(s)).toBeNull();
    // Le second membre partage la fiche ; son lien ne vaut plus rien si c'est elle, ou l'espace, qui ferme.
    if (_ !== "personne partie") expect(await entrerParLien(n.lien)).toBeNull();
  });

  it("30 jours au plus, 7 jours sans visite", async () => {
    const m = await invite((await fiche()).id);
    const s = await connecter(m.lien);
    const regler = (data: object) =>
      prisma.espaceClientSession.update({ where: { tokenHash: hacherToken(s) }, data });
    const jours = (n: number) => new Date(Date.now() - n * 86_400_000);
    await regler({ lastUsedAt: jours(6.9) });
    expect(await lireSession(s)).not.toBeNull();
    const lue = await prisma.espaceClientSession.findUniqueOrThrow({
      where: { tokenHash: hacherToken(s) },
    });
    expect(Date.now() - (lue.lastUsedAt?.getTime() ?? 0)).toBeLessThan(60_000);
    await regler({ lastUsedAt: jours(7.1) });
    expect(await lireSession(s)).toBeNull();
    await regler({ lastUsedAt: new Date(), expiresAt: jours(0.01) });
    expect(await lireSession(s)).toBeNull();
  });

  it("un jeton de lien n'est pas une session, et l'inverse", async () => {
    const m = await invite((await fiche()).id);
    expect(await lireSession(m.lien)).toBeNull();
    expect(await entrerParLien(await connecter(m.lien))).toBeNull();
  });

  it("se déconnecter : cette session seulement, et pas depuis un autre site", async () => {
    const m = await invite((await fiche()).id);
    const un = await connecter(m.lien);
    await demander(m.email);
    await jouerApres();
    const deux = await connecter(jetonEnvoye());
    const quitter = (entetes = {}): Promise<Response> =>
      routeQuitter.POST(
        poster(R.CHEMIN_QUITTER, { cookie: `${R.COOKIE_SESSION}=${un}`, entetes }),
        ctx(FR),
      );
    await quitter({ "sec-fetch-site": "cross-site" });
    expect(await lireSession(un)).not.toBeNull();
    const r = await quitter();
    expect(cookies(r)[0]).toMatch(new RegExp(`^${R.COOKIE_SESSION}=;.*Max-Age=0`));
    expect(await lireSession(un)).toBeNull();
    expect(await lireSession(deux)).not.toBeNull();
    await fermerSession("n'importe quoi");
  });
});

// ── La fiche, la personne et son adresse changent ────────────────────────────

const ACTEUR = { userId: null as unknown as string, role: "super_admin" as const };

describe("fiche archivée", () => {
  it("archiver retire tous les membres, dernier Responsable compris ; désarchiver ne rend rien", async () => {
    const [f, voisine] = [await fiche(), await fiche()];
    const [m, n] = [await invite(f.id), await invite(f.id, "lecteur")];
    const v = await invite(voisine.id);
    const s = await connecter(m.lien);
    const p = { clientId: f.id, motif: "", maintenant: new Date(), acteur: ACTEUR };
    expect(await archiver(prisma, p)).toBe("fait");
    for (const x of [m, n]) {
      expect(await etatDuMembre(x.membreId)).toEqual({ motif: "fiche_archivee", ouverts: 0 });
    }
    expect((await etatDuMembre(v.membreId)).motif).toBeNull();
    expect(await desarchiver(prisma, { clientId: f.id, acteur: ACTEUR })).toBe("fait");
    expect(await lireSession(s)).toBeNull();
    expect(await entrerParLien(n.lien)).toBeNull();
    expect((await etatDuMembre(m.membreId)).motif).toBe("fiche_archivee");
    // On invite de nouveau, à la main.
    expect(
      await inviterMembre({ clientId: f.id, ...m, role: "responsable", invitePar: PAR }),
    ).toEqual(expect.objectContaining({ ok: true }));
  });

  it("archivée sans que ses membres soient retirés : la lecture refuse quand même tout", async () => {
    const f = await fiche();
    const [m, n] = [await invite(f.id), await invite(f.id, "lecteur")];
    const s = await connecter(m.lien);
    await prisma.clientProfil.create({ data: { clientId: f.id, archiveLe: new Date() } });
    expect(await lireSession(s)).toBeNull();
    expect(await verifierLien(n.lien)).toBeNull();
    expect(await entrerParLien(n.lien)).toBeNull();
    const p = await personne(f.id);
    expect(await inviterMembre({ clientId: f.id, ...p, role: "lecteur", invitePar: PAR })).toEqual({
      ok: false,
      refus: "fiche_sans_espace",
    });
  });

  it("l'archivage échoue : les accès restent (une seule transaction)", async () => {
    const f = await fiche();
    const m = await invite(f.id);
    await expect(
      archiver(prisma, {
        clientId: f.id,
        motif: "",
        maintenant: new Date(Number.NaN),
        acteur: ACTEUR,
      }),
    ).rejects.toThrow();
    expect((await etatDuMembre(m.membreId)).motif).toBeNull();
  });
});

describe("départ noté depuis la fiche", () => {
  const formulaire = (clientId: string, contactId: string) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ clientId, contactId, partiLe: "2026-10-15" }))
      fd.set(k, v);
    return fd;
  };
  /** L'action finit toujours par une redirection, que Next lève. */
  const jouer = (action: (fd: FormData) => Promise<void>, fd: FormData) =>
    action(fd).then(
      () => "",
      (e: { digest?: string }) => decodeURIComponent(e.digest ?? ""),
    );

  it("la personne part ET perd son accès ; annuler le départ ne le rend pas ; le collègue reste", async () => {
    const f = await fiche();
    const [m, n] = [await invite(f.id), await invite(f.id, "lecteur")];
    const [s, sCollegue] = [await connecter(m.lien), await connecter(n.lien)];
    expect(await jouer(noterDepartFormAction, formulaire(f.id, m.contactId))).toContain("message=");
    const statut = () =>
      prisma.clientContact
        .findUniqueOrThrow({ where: { id: m.contactId }, select: { statut: true } })
        .then((c) => c.statut);
    expect(await statut()).toBe("parti");
    expect(await etatDuMembre(m.membreId)).toEqual({ motif: "contact_parti", ouverts: 0 });
    await jouer(annulerDepartFormAction, formulaire(f.id, m.contactId));
    expect(await statut()).toBe("actif");
    expect(await lireSession(s)).toBeNull();
    expect(await lireSession(sCollegue)).not.toBeNull();
  });

  it("départ refusé (personne d'une autre fiche) : son accès reste", async () => {
    const [f, autre] = [await fiche(), await fiche()];
    const m = await invite(f.id);
    expect(await jouer(noterDepartFormAction, formulaire(autre.id, m.contactId))).toContain(
      "erreur=",
    );
    expect((await etatDuMembre(m.membreId)).motif).toBeNull();
  });
});

describe("adresse invitée retirée de la fiche", () => {
  it.each([
    ["supprimée", (w: object) => prisma.clientContactAdresse.deleteMany({ where: w })],
    [
      "neutralisée",
      (w: object) =>
        prisma.clientContactAdresse.updateMany({ where: w, data: { effaceLe: new Date() } }),
    ],
  ])(
    "%s : ni session, ni lien, ni entrée, même s'il lui en reste une autre",
    async (_, retirer) => {
      const f = await fiche();
      const [une, autre] = [
        `une-${randomUUID()}@exemple.invalid`,
        `b-${randomUUID()}@exemple.invalid`,
      ];
      const m = await invite(f.id, "responsable", une, autre);
      const s = await connecter(m.lien);
      await demander(une);
      await jouerApres();
      const lien = jetonEnvoye();
      expect(await verifierLien(lien)).not.toBeNull();
      // Contre-témoin : retirer l'AUTRE adresse ne ferme rien.
      await retirer({ contactId: m.contactId, email: autre });
      expect(await lireSession(s)).not.toBeNull();
      await retirer({ contactId: m.contactId, email: une });
      expect(await lireSession(s)).toBeNull();
      expect(await verifierLien(lien)).toBeNull();
      expect(await entrerParLien(lien)).toBeNull();
    },
  );
});

describe("ce que la fiche a fermé ne revit pas", () => {
  /** Un accès avec une session, et un lien en attente. */
  const ouvrir = async (
    clientId: string,
    p: { contactId: string; email: string },
    role: string,
  ) => {
    const r = await inviterMembre({ clientId, ...p, role: role as never, invitePar: PAR });
    if (!r.ok) throw new Error(`invitation refusée : ${r.refus}`);
    const session = await connecter(jetonEnvoye());
    d.envois.length = 0;
    await demander(p.email);
    await jouerApres();
    // La même adresse peut être invitée ailleurs : un lien par fiche, le sien est celui de ce membre.
    const empreintes = d.envois.map((_, i) => hacherToken(jetonEnvoye(i)));
    const sien = await prisma.espaceClientLien.findFirstOrThrow({
      where: { membreId: r.membreId, tokenHash: { in: empreintes } },
    });
    return {
      membreId: r.membreId,
      session,
      lien: jetonEnvoye(empreintes.indexOf(sien.tokenHash)),
    };
  };
  type Acces = Awaited<ReturnType<typeof ouvrir>>;
  const ouvert = async (a: Acces) => [
    (await lireSession(a.session)) !== null,
    (await verifierLien(a.lien)) !== null,
  ];
  const OUI = [true, true];
  const NON = [false, false];

  const modifier = async (id: string, champs: object) => {
    expect(await updateClientAction({ id, ...champs })).toMatchObject({ data: { id } });
  };
  /** Une fiche dont le contact de facturation, unique Responsable, porte `email`. */
  const ficheAvecContact = async (email: string) => {
    const f = await fiche();
    await modifier(f.id, { contactNom: "Camille Dupré", contactEmail: email });
    const c = await prisma.clientContact.findFirstOrThrow({ where: { clientId: f.id } });
    return { clientId: f.id, contactId: c.id };
  };
  const adresse = () => `a-${randomUUID()}@exemple.invalid`;

  it("adresse retirée puis ressaisie : ni session ni lien ; le collègue et l'autre fiche restent", async () => {
    const email = adresse();
    const f = await ficheAvecContact(email);
    const vise = await ouvrir(f.clientId, { ...f, email }, "responsable");
    const collegue = await ouvrir(f.clientId, await personne(f.clientId), "lecteur");
    // Une autre entreprise, la même adresse.
    const b = await fiche();
    const voisin = await ouvrir(b.id, await personne(b.id, email), "responsable");
    expect(await Promise.all([vise, collegue, voisin].map(ouvert))).toEqual([OUI, OUI, OUI]);
    const lignes = () =>
      Promise.all([
        prisma.espaceClientLien.count({ where: { membreId: vise.membreId } }),
        prisma.espaceClientSession.count({ where: { membreId: vise.membreId } }),
      ]);
    const avant = await lignes();

    await modifier(f.clientId, { contactEmail: null });
    await modifier(f.clientId, { contactEmail: email });
    const portee = { contactId: f.contactId, emailHash: hashEmailForLookup(email) as string };
    expect(await prisma.clientContactAdresse.count({ where: portee })).toBe(1);

    expect(await Promise.all([vise, collegue, voisin].map(ouvert))).toEqual([NON, OUI, OUI]);
    expect(await entrerParLien(vise.lien)).toBeNull();
    expect(await etatDuMembre(vise.membreId)).toEqual({ motif: "retrait", ouverts: 0 });
    expect(await lignes()).toEqual(avant);
    // Rien ne bloque une nouvelle invitation, à la même adresse, une fois passé le plafond de trois liens
    // par heure et par personne (il vaut aussi à l'invitation).
    await prisma.espaceClientLien.updateMany({
      where: { membreId: vise.membreId },
      data: { creeLe: new Date(Date.now() - 2 * 3_600_000) },
    });
    expect(await ouvert(await ouvrir(f.clientId, { ...f, email }, "responsable"))).toEqual(OUI);
  });

  it("retirer une autre adresse, ou un nom : l'accès reste", async () => {
    const [invitee, facturation] = [adresse(), adresse()];
    const f = await ficheAvecContact(invitee);
    const a = await ouvrir(f.clientId, { ...f, email: invitee }, "responsable");
    await modifier(f.clientId, { contactEmail: facturation });
    await modifier(f.clientId, { contactEmail: null });
    await modifier(f.clientId, { contactNom: "Camille Dupont" });
    expect(await ouvert(a)).toEqual(OUI);
    expect((await etatDuMembre(a.membreId)).motif).toBeNull();
  });

  it("l'unique Responsable change d'adresse, l'ancienne retirée : la nouvelle s'invite", async () => {
    const [ancienne, nouvelle] = [adresse(), adresse()];
    const f = await ficheAvecContact(ancienne);
    const a = await ouvrir(f.clientId, { ...f, email: ancienne }, "responsable");
    await modifier(f.clientId, { contactEmail: null });
    await modifier(f.clientId, { contactEmail: nouvelle });
    const b = await ouvrir(f.clientId, { ...f, email: nouvelle }, "responsable");
    expect([await ouvert(a), await ouvert(b)]).toEqual([NON, OUI]);
  });

  it("l'unique Responsable change d'adresse, l'ancienne gardée : inviter la nouvelle remplace l'accès", async () => {
    const [ancienne, nouvelle] = [adresse(), adresse()];
    const f = await ficheAvecContact(ancienne);
    const a = await ouvrir(f.clientId, { ...f, email: ancienne }, "responsable");
    const inviter = async (email: string, role: string) => {
      const r = await inviterMembre({ ...f, email, role: role as never, invitePar: PAR });
      return r.ok ? "accepté" : r.refus;
    };
    // Une seule saisie : l'ancienne adresse reste celle de la personne, son accès aussi.
    await modifier(f.clientId, { contactEmail: nouvelle });
    expect(await ouvert(a)).toEqual(OUI);
    // Un refus ne ferme rien : la fiche ne reste jamais sans Responsable par ce chemin.
    expect(await inviter(nouvelle, "lecteur")).toBe("responsable_d_abord");
    expect(await inviter(ancienne, "responsable")).toBe("deja_membre");
    expect(await ouvert(a)).toEqual(OUI);

    const b = await ouvrir(f.clientId, { ...f, email: nouvelle }, "responsable");
    expect([await ouvert(a), await ouvert(b)]).toEqual([NON, OUI]);
    expect(await etatDuMembre(a.membreId)).toEqual({ motif: "retrait", ouverts: 0 });
    const vivants = { clientId: f.clientId, retireLe: null };
    expect(await prisma.espaceClientMembre.count({ where: vivants })).toBe(1);
    expect(await inviter(nouvelle, "responsable")).toBe("deja_membre");
  });

  it("le retrait de l'adresse échoue : adresse et accès restent (une seule transaction)", async () => {
    const email = adresse();
    const f = await ficheAvecContact(email);
    const a = await ouvrir(f.clientId, { ...f, email }, "responsable");
    await expect(
      prisma.$transaction(async (tx) => {
        await definirContactFacturation(tx, { clientId: f.clientId, email: null });
        throw new Error("panne après le retrait");
      }),
    ).rejects.toThrow("panne après le retrait");
    expect(await ouvert(a)).toEqual(OUI);
  });

  it("un accès créé pendant le retrait de l'adresse est attendu, puis fermé", async () => {
    const email = adresse();
    const f = await ficheAvecContact(email);
    let valider = () => {};
    const feu = new Promise<void>((r) => (valider = r));
    let cree = (_id: string) => {};
    const membre = new Promise<string>((r) => (cree = r));
    // Une invitation en cours : fiche verrouillée, membre écrit, pas encore validé.
    const invitation = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM clients WHERE id = ${f.clientId}::uuid FOR NO KEY UPDATE`;
      const m = await tx.espaceClientMembre.create({
        data: { ...f, emailHash: hashEmailForLookup(email) as string, role: "responsable" },
      });
      cree(m.id);
      await feu;
    });
    const id = await membre;
    const retrait = updateClientAction({ id: f.clientId, contactEmail: null });
    await attendreUnVerrou();
    valider();
    await invitation;
    expect(await retrait).toMatchObject({ data: { id: f.clientId } });
    expect((await etatDuMembre(id)).motif).toBe("retrait");
  });

  it("entreprise, particulier, puis entreprise : ni session ni lien ; l'autre fiche reste", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const vise = await ouvrir(a.id, await personne(a.id), "responsable");
    const lecteur = await ouvrir(a.id, await personne(a.id), "lecteur");
    const voisin = await ouvrir(b.id, await personne(b.id), "responsable");
    const passer = async (type: "entreprise" | "particulier", raisonSociale: string) =>
      expect(await changerTypeClientAction({ id: a.id, type, raisonSociale })).toEqual({
        data: { id: a.id },
      });
    await passer("particulier", "Camille Dupré");
    expect(await ouvert(vise)).toEqual(NON);
    const traces = await prisma.activityLog.findMany({
      where: { action: "qualiopi.client.type_change", targetId: a.id },
      select: { changes: true },
    });
    expect(traces).toMatchObject([
      { changes: { typeApres: "particulier", accesEspaceClientRetires: 2 } },
    ]);
    await passer("entreprise", `${MARQUE} revenue`);
    expect(await Promise.all([vise, lecteur, voisin].map(ouvert))).toEqual([NON, NON, OUI]);
    for (const m of [vise, lecteur]) {
      expect(await etatDuMembre(m.membreId)).toEqual({ motif: "entreprise_changee", ouverts: 0 });
    }
    expect(await ouvert(await ouvrir(a.id, await personne(a.id), "responsable"))).toEqual(OUI);
  });

  it("changement de type refusé : les accès restent", async () => {
    const f = await fiche();
    const a = await ouvrir(f.id, await personne(f.id), "responsable");
    await prisma.client.update({ where: { id: f.id }, data: { nafCode: "62.01Z" } });
    const r = await changerTypeClientAction({ id: f.id, type: "particulier", raisonSociale: "X" });
    expect(r).toHaveProperty("error");
    expect(await ouvert(a)).toEqual(OUI);
  });

  // ── SIREN remplacé (ADR 0086, point 13) ────────────────────────────────────
  /** Complète par la clé de Luhn. */
  const avecCle = (base: string) => {
    for (let c = 0; c < 10; c++) if (luhnValid(`${base}${c}`)) return `${base}${c}`;
    throw new Error("clé introuvable");
  };
  /** Un SIREN au hasard, à clé juste : deux fiches ne partagent jamais le même. */
  const unSiren = () => avecCle(`9${String(randomInt(1e7)).padStart(7, "0")}`);
  const siretDe = (siren: string) => avecCle(`${siren}0001`);
  /** Une fiche identifiée, son Responsable, un lecteur, et le Responsable d'une autre entreprise. */
  const ficheIdentifiee = async (champs: { siren?: string; siret?: string }) => {
    const [a, b] = [await fiche(), await fiche()];
    await prisma.client.update({ where: { id: a.id }, data: champs });
    await prisma.client.update({ where: { id: b.id }, data: { siren: unSiren() } });
    const acces = [
      await ouvrir(a.id, await personne(a.id), "responsable"),
      await ouvrir(a.id, await personne(a.id), "lecteur"),
      await ouvrir(b.id, await personne(b.id), "responsable"),
    ];
    return { id: a.id, acces, etats: () => Promise.all(acces.map(ouvert)) };
  };
  const identifiants = (id: string) =>
    prisma.client.findUniqueOrThrow({ where: { id }, select: { siren: true, siret: true } });
  const fermesPourDeBon = async (acces: readonly Acces[]) => {
    for (const m of acces.slice(0, 2)) {
      expect(await etatDuMembre(m.membreId)).toEqual({ motif: "entreprise_changee", ouverts: 0 });
    }
  };

  it("SIREN remplacé : accès, liens et sessions fermés ; l'ancien remis ne rend rien ; l'autre fiche reste", async () => {
    const siren = unSiren();
    const f = await ficheIdentifiee({ siren });
    expect(await f.etats()).toEqual([OUI, OUI, OUI]);
    const nouveau = unSiren();
    await modifier(f.id, { siren: nouveau });
    expect((await identifiants(f.id)).siren).toBe(nouveau);
    expect(await f.etats()).toEqual([NON, NON, OUI]);
    await fermesPourDeBon(f.acces);
    await modifier(f.id, { siren });
    expect(await f.etats()).toEqual([NON, NON, OUI]);
    expect(await ouvert(await ouvrir(f.id, await personne(f.id), "responsable"))).toEqual(OUI);
  });

  it("SIREN vidé : fermés aussi, et le ressaisir ne rend rien", async () => {
    const siren = unSiren();
    const f = await ficheIdentifiee({ siren });
    await modifier(f.id, { siren: null });
    expect((await identifiants(f.id)).siren).toBeNull();
    await fermesPourDeBon(f.acces);
    await modifier(f.id, { siren });
    expect(await f.etats()).toEqual([NON, NON, OUI]);
  });

  it("fiche connue par son seul SIRET : un SIRET d'une autre entreprise ferme, un autre établissement non", async () => {
    const siren = unSiren();
    const f = await ficheIdentifiee({ siret: siretDe(siren) });
    await modifier(f.id, { siret: avecCle(`${siren}0002`) });
    expect(await f.etats()).toEqual([OUI, OUI, OUI]);
    // Ce premier enregistrement a posé le SIREN : la fiche redevient connue par son seul SIRET.
    await prisma.client.update({ where: { id: f.id }, data: { siren: null } });
    const autre = unSiren();
    await modifier(f.id, { siret: siretDe(autre) });
    expect(await identifiants(f.id)).toEqual({ siren: autre, siret: siretDe(autre) });
    expect(await f.etats()).toEqual([NON, NON, OUI]);
    await fermesPourDeBon(f.acces);
  });

  it("premier SIREN posé, puis le même réécrit : les accès restent", async () => {
    const f = await ficheIdentifiee({});
    const siren = unSiren();
    await modifier(f.id, { siren });
    expect((await identifiants(f.id)).siren).toBe(siren);
    expect(await f.etats()).toEqual([OUI, OUI, OUI]);
    await modifier(f.id, { siren });
    await modifier(f.id, { siret: siretDe(siren) });
    expect(await f.etats()).toEqual([OUI, OUI, OUI]);
  });

  it("le remplacement du SIREN échoue : SIREN et accès restent (une seule transaction)", async () => {
    const siren = unSiren();
    const f = await ficheIdentifiee({ siren });
    // La panne vient de la dernière étape de la transaction, après le retrait et l'écriture du SIREN.
    d.panneFait = true;
    try {
      await expect(updateClientAction({ id: f.id, siren: unSiren() })).rejects.toThrow(
        "panne du fait",
      );
    } finally {
      d.panneFait = false;
    }
    expect((await identifiants(f.id)).siren).toBe(siren);
    expect(await f.etats()).toEqual([OUI, OUI, OUI]);
  });

  /** Les `changes` des traces de SIREN de cette fiche, de la plus ancienne à la plus récente. */
  const tracesSiren = async (id: string) =>
    (
      await prisma.activityLog.findMany({
        where: { action: "qualiopi.client.siren_change", targetId: id },
        orderBy: { createdAt: "asc" },
        select: { changes: true },
      })
    ).map((l) => l.changes);

  it("SIRET d'une autre entreprise : SIREN conservé, accès fermés et tracés ; le réenregistrer ne ferme rien", async () => {
    const [siren, siret] = [unSiren(), siretDe(unSiren())];
    const f = await ficheIdentifiee({ siren });
    const r = await updateClientAction({ id: f.id, siret });
    expect(r).toMatchObject({ data: { avertissement: expect.stringMatching(/ont été fermés/) } });
    expect(await identifiants(f.id)).toEqual({ siren, siret });
    expect(await f.etats()).toEqual([NON, NON, OUI]);
    await fermesPourDeBon(f.acces);
    const attendue = {
      sirenAvant: siren,
      sirenApres: siren,
      siretAvant: null,
      siretApres: siret,
      accesEspaceClientRetires: 2,
    };
    expect(await tracesSiren(f.id)).toEqual([attendue]);
    const neuf = await ouvrir(f.id, await personne(f.id), "responsable");
    const encore = await updateClientAction({ id: f.id, siret });
    expect(JSON.stringify(encore)).not.toMatch(/ont été fermés/);
    expect(await ouvert(neuf)).toEqual(OUI);
    expect(await tracesSiren(f.id)).toEqual([attendue]);
  });

  it("trace refusée par la base : SIREN et accès restent, refus lisible", async () => {
    const siren = unSiren();
    const f = await ficheIdentifiee({ siren });
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
    d.adminId = randomUUID();
    try {
      expect(await updateClientAction({ id: f.id, siren: unSiren() })).toEqual({
        error: expect.stringMatching(/trace/),
      });
    } finally {
      d.adminId = null;
      erreurs.mockRestore();
    }
    expect((await identifiants(f.id)).siren).toBe(siren);
    expect(await f.etats()).toEqual([OUI, OUI, OUI]);
    expect(await tracesSiren(f.id)).toEqual([]);
  });

  it("une pièce ajoutée au même moment, puis la fiche modifiée : les deux aboutissent, sans interblocage", async () => {
    const f = await ficheIdentifiee({ siren: unSiren() });
    const nouveau = unSiren();
    let remplacement: ReturnType<typeof updateClientAction> | undefined;
    // Une ligne liée à la fiche la tient en FOR KEY SHARE, comme une facture ; puis la fiche est écrite.
    await prisma.$transaction(async (tx) => {
      await tx.clientContact.create({
        data: { clientId: f.id, nom: "Camille Dupré", origine: "saisie" },
      });
      remplacement = updateClientAction({ id: f.id, siren: nouveau });
      await attendreUnVerrou();
      await tx.client.update({ where: { id: f.id }, data: { notes: "pièce ajoutée" } });
    });
    expect(await remplacement).toMatchObject({ data: { id: f.id } });
    expect((await identifiants(f.id)).siren).toBe(nouveau);
    expect(await f.etats()).toEqual([NON, NON, OUI]);
  });

  it("un accès créé pendant le remplacement du SIREN est attendu, puis fermé", async () => {
    const f = await fiche();
    await prisma.client.update({ where: { id: f.id }, data: { siren: unSiren() } });
    const p = await personne(f.id);
    let valider = () => {};
    const feu = new Promise<void>((r) => (valider = r));
    let cree = (_id: string) => {};
    const membre = new Promise<string>((r) => (cree = r));
    const invitation = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM clients WHERE id = ${f.id}::uuid FOR NO KEY UPDATE`;
      const m = await tx.espaceClientMembre.create({
        data: {
          clientId: f.id,
          contactId: p.contactId,
          emailHash: hashEmailForLookup(p.email) as string,
          role: "responsable",
        },
      });
      cree(m.id);
      await feu;
    });
    const id = await membre;
    const remplacement = updateClientAction({ id: f.id, siren: unSiren() });
    await attendreUnVerrou();
    valider();
    await invitation;
    expect(await remplacement).toMatchObject({ data: { id: f.id } });
    expect((await etatDuMembre(id)).motif).toBe("entreprise_changee");
  });
});

describe("entrer avec une session déjà ouverte dans le navigateur", () => {
  const entrerAvec = (lien: string, session: string) =>
    routeEntrer.POST(
      poster(R.CHEMIN_VALIDER, {
        cookie: `${R.COOKIE_PRE_ENTREE}=${lien}; ${R.COOKIE_SESSION}=${session}`,
      }),
      ctx(FR),
    );
  const sessionPosee = (r: Response) =>
    cookies(r)
      .find((c) => c.startsWith(`${R.COOKIE_SESSION}=`))
      ?.split(";")[0]
      ?.split("=")[1] as string;
  const lire = (jeton: string) =>
    prisma.espaceClientSession.findUniqueOrThrow({ where: { tokenHash: hacherToken(jeton) } });

  it("l'ancienne session est révoquée, même d'une autre entreprise ; les autres navigateurs restent", async () => {
    const [a, b] = [await invite((await fiche()).id), await invite((await fiche()).id)];
    const ancienne = await connecter(a.lien);
    await demander(a.email);
    await jouerApres();
    const autreNavigateur = await connecter(jetonEnvoye());
    const neuve = sessionPosee(await entrerAvec(b.lien, ancienne));
    expect((await lireSession(neuve))?.membreId).toBe(b.membreId);
    expect(await lireSession(ancienne)).toBeNull();
    expect((await lire(ancienne)).revokedAt).not.toBeNull();
    expect(await lireSession(autreNavigateur)).not.toBeNull();
  });

  it("entrée refusée : la session en cours reste", async () => {
    const m = await invite((await fiche()).id);
    const s = await connecter(m.lien);
    await entrerAvec(m.lien, s);
    expect(await lireSession(s)).not.toBeNull();
  });

  it("session déjà fermée, expirée ou inconnue : rien n'est réécrit, l'entrée réussit", async () => {
    const f = await fiche();
    const hier = new Date(Date.now() - 86_400_000);
    for (const data of [{ revokedAt: hier }, { expiresAt: hier }]) {
      const ancienne = await connecter((await invite(f.id)).lien);
      const tokenHash = hacherToken(ancienne);
      const avant = await prisma.espaceClientSession.update({ where: { tokenHash }, data });
      expect(sessionPosee(await entrerAvec((await invite(f.id)).lien, ancienne))).toBeTruthy();
      expect(await lire(ancienne)).toEqual(avant);
    }
    expect(sessionPosee(await entrerAvec((await invite(f.id)).lien, "x"))).toBeTruthy();
  });
});

// ── Deux entreprises ─────────────────────────────────────────────────────────

describe("cloisonnement entre deux entreprises", () => {
  it("la même adresse dans deux fiches : un lien par fiche, chacun n'ouvre que la sienne", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const email = `double-${randomUUID()}@exemple.invalid`;
    await invite(a.id, "responsable", email);
    await invite(b.id, "responsable", email);
    d.envois.length = 0;
    await demander(email.toUpperCase());
    await jouerApres();
    expect(d.envois.map((e) => e.charge["entreprise"]).sort()).toEqual(
      [a.raisonSociale, b.raisonSociale].sort(),
    );
    expect(d.envois.map((e) => e.a)).toEqual([email, email]);
    for (const [i, e] of d.envois.entries()) {
      const attendue = e.charge["entreprise"] === a.raisonSociale ? a : b;
      const s = await lireSession(await connecter(jetonEnvoye(i)));
      expect(s).toMatchObject({ clientId: attendue.id, entreprise: attendue.raisonSociale });
    }
  });

  it("retirée de A, elle garde B ; ni session ni lien de A ne revient", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const email = `double-${randomUUID()}@exemple.invalid`;
    const ma = await invite(a.id, "responsable", email);
    const mb = await invite(b.id, "responsable", email);
    const [sa, sb] = [await connecter(ma.lien), await connecter(mb.lien)];
    await couperTousLesAcces(a.id, PAR);
    expect(await lireSession(sa)).toBeNull();
    expect((await lireSession(sb))?.clientId).toBe(b.id);
    d.envois.length = 0;
    await demander(email);
    await jouerApres();
    expect(d.envois.map((e) => e.charge["entreprise"])).toEqual([b.raisonSociale]);
  });

  it("une entrée pendant un retrait attend sa fin, puis échoue", async () => {
    const f = await fiche();
    const m = await invite(f.id);
    let entree: Promise<string | null> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM clients WHERE id = ${f.id}::uuid FOR UPDATE`;
      entree = entrerParLien(m.lien);
      await attendreUnVerrou();
      await retirerMembresEspaceClient(tx, { clientId: f.id }, "acces_coupes");
    });
    expect(await entree).toBeNull();
    expect(await prisma.espaceClientSession.count({ where: { membreId: m.membreId } })).toBe(0);
  });
});

// ── Demander un lien ─────────────────────────────────────────────────────────

describe("demander un lien ne dit jamais si l'adresse est connue", () => {
  const empreinteDe = async (r: Response) => ({
    status: r.status,
    corps: await r.text(),
    entetes: [...r.headers.entries()].sort(),
  });

  it("même réponse, même travail avant la réponse : deux compteurs, un `after`, aucun lien créé", async () => {
    const f = await fiche();
    const m = await invite(f.id);
    const sansAcces = await personne(f.id);
    d.envois.length = 0;
    const compter = () => prisma.espaceClientLien.count({ where: { membreId: m.membreId } });
    const vues = [];
    for (const email of [m.email, sansAcces.email, `inconnu-${randomUUID()}@exemple.invalid`]) {
      d.limite.mockClear();
      const liensAvant = await compter();
      const r = await demander(email);
      vues.push({
        ...(await empreinteDe(r)),
        apres: d.apres.length,
        compteurs: d.limite.mock.calls.length,
      });
      expect(await compter()).toBe(liensAvant);
      expect(d.envois).toHaveLength(0);
      const cles = d.limite.mock.calls.map(([cle]) => String(cle)).join(" ");
      expect(cles).not.toContain("@");
      const avant = d.envois.length;
      await jouerApres();
      expect(d.envois.length - avant).toBe(email === m.email ? 1 : 0);
      d.envois.length = 0;
    }
    expect(vues[0]).toMatchObject({ status: 303, apres: 1, compteurs: 2 });
    expect(vues[1]).toEqual(vues[0]);
    expect(vues[2]).toEqual(vues[0]);
  });

  it("compteur en panne : refus, rien n'est tenté, que l'adresse soit connue ou non", async () => {
    const m = await invite((await fiche()).id);
    const panne = { ...PERMIS, allowed: false, panne: true };
    for (const reponses of [[panne], [PERMIS, panne]]) {
      for (const email of [m.email, "inconnu@exemple.invalid"]) {
        d.limite.mockReset();
        for (const v of reponses) d.limite.mockResolvedValueOnce(v);
        const r = await demander(email);
        expect(vers(r)).toBe(`${R.CHEMIN_DEMANDER}?etat=patientez`);
        expect(d.apres).toHaveLength(0);
      }
    }
  });

  it("trop de demandes pour UNE adresse : même réponse, aucun travail", async () => {
    const m = await invite((await fiche()).id);
    d.limite.mockResolvedValueOnce(PERMIS).mockResolvedValueOnce({ ...PERMIS, allowed: false });
    expect(vers(await demander(m.email))).toBe(`${R.CHEMIN_DEMANDER}?etat=envoye`);
    expect(d.apres).toHaveLength(0);
  });

  it("au plus 3 liens par membre et par heure, comptés en base, même en rafale", async () => {
    const m = await invite((await fiche()).id); // Le premier : l'invitation.
    d.envois.length = 0;
    await Promise.all(Array.from({ length: 6 }, () => demander(m.email)));
    await Promise.all(d.apres.splice(0).map((f) => f()));
    expect(d.envois).toHaveLength(2);
    expect(await prisma.espaceClientLien.count({ where: { membreId: m.membreId } })).toBe(3);
  });

  describe("plafond global par heure", () => {
    const ALERTE = { code: "espace_client_plafond_liens" };
    const oterAlertes = () => prisma.alerteSysteme.deleteMany({ where: ALERTE });
    beforeEach(oterAlertes);
    afterAll(oterAlertes);

    /** Remplit l'heure jusqu'au plafond du moment. */
    const remplir = async () => {
      const plein = await invite((await fiche()).id);
      const membres = await prisma.espaceClientMembre.count({ where: { retireLe: null } });
      const deja = await prisma.espaceClientLien.count({ where: { nature: "redemande" } });
      await prisma.espaceClientLien.createMany({
        data: Array.from({ length: plafondLiensParHeure(membres) - deja }, () => ({
          membreId: plein.membreId,
          tokenHash: hacherToken(randomUUID()),
          nature: "redemande",
          expiresAt: new Date(Date.now() + 1000),
        })),
      });
    };
    const demanderPour = async (email: string) => {
      const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
      d.envois.length = 0;
      await demander(email);
      await jouerApres();
      const ecrit = journal.mock.calls.flat().join();
      journal.mockRestore();
      return ecrit;
    };

    it("au-delà : aucun lien, une alerte à l'équipe, sans adresse ni entreprise", async () => {
      const f = await fiche();
      const m = await invite(f.id);
      await remplir();
      expect(await demanderPour(m.email)).toContain("plafond horaire");
      expect(d.envois).toHaveLength(0);
      const [alerte, ...reste] = await prisma.alerteSysteme.findMany({ where: ALERTE });
      expect(reste).toEqual([]);
      expect(alerte).toMatchObject({ niveau: "important", resolue: false, cibleId: null });
      const texte = JSON.stringify(alerte);
      for (const secret of [m.email, "@", f.raisonSociale, f.id, m.membreId]) {
        expect(texte).not.toContain(secret);
      }
    });

    it("au plus une alerte par heure, même close entre-temps, même en rafale ; puis de nouveau", async () => {
      const membres = [await invite((await fiche()).id), await invite((await fiche()).id)];
      await remplir();
      const nombre = () => prisma.alerteSysteme.count({ where: ALERTE });
      await Promise.all(membres.map((m) => demanderPour(m.email)));
      expect(await nombre()).toBe(1);
      const resoudre = (createdAt: Date) =>
        prisma.alerteSysteme.updateMany({
          where: ALERTE,
          // Une alerte d'une autre heure porte une autre heure dans son texte.
          data: { resolue: true, createdAt, message: "alerte d'avant" },
        });
      await resoudre(new Date(Date.now() - 50 * 60_000));
      await demanderPour(membres[0]?.email as string);
      expect(await nombre()).toBe(1);
      await resoudre(new Date(Date.now() - 61 * 60_000));
      await demanderPour(membres[0]?.email as string);
      expect(await nombre()).toBe(2);
    });

    it("151 membres actifs : le 16e lien part ; le 151e retiré : le 16e est refusé", async () => {
      const m = await invite((await fiche()).id);
      const foule = await fiche();
      const actifs = () => prisma.espaceClientMembre.count({ where: { retireLe: null } });
      const manque = 151 - (await actifs());
      expect(manque).toBeGreaterThan(1); // Un porteur de liens, et un à retirer.
      const contacts = Array.from({ length: manque }, () => randomUUID());
      const deLaFoule = { clientId: foule.id };
      const redemandes = { nature: "redemande" };
      try {
        await prisma.clientContact.createMany({
          data: contacts.map((id) => ({ id, ...deLaFoule, nom: "Foule", origine: "saisie" })),
        });
        await prisma.espaceClientMembre.createMany({
          data: contacts.map((contactId) => ({
            ...deLaFoule,
            contactId,
            emailHash: hashEmailForLookup(`${contactId}@exemple.invalid`) as string,
            role: "lecteur",
          })),
        });
        const [porteur, dernier] = await prisma.espaceClientMembre.findMany({ where: deLaFoule });
        expect(await actifs()).toBe(151);
        expect(await prisma.espaceClientLien.count({ where: redemandes })).toBe(0);
        await prisma.espaceClientLien.createMany({
          data: Array.from({ length: 15 }, () => ({
            membreId: porteur?.id as string,
            tokenHash: hacherToken(randomUUID()),
            ...redemandes,
            expiresAt: new Date(Date.now() + 1000),
          })),
        });
        expect(await demanderPour(m.email)).toBe("");
        expect(d.envois.map((e) => e.a)).toEqual([m.email]);

        // De nouveau 15 liens dans l'heure, mais 150 membres actifs : la ligne retirée ne compte plus.
        await prisma.espaceClientLien.deleteMany({
          where: { membreId: m.membreId, ...redemandes },
        });
        await prisma.espaceClientMembre.update({
          where: { id: dernier?.id as string },
          data: { retireLe: new Date(), retireMotif: "retrait" },
        });
        expect(await actifs()).toBe(150);
        expect(await demanderPour(m.email)).toContain("plafond horaire");
        expect(d.envois).toHaveLength(0);
      } finally {
        // Tout de suite : ces membres relèveraient le plafond des tests suivants.
        await prisma.espaceClientLien.deleteMany({ where: { membre: deLaFoule } });
        await prisma.espaceClientMembre.deleteMany({ where: deLaFoule });
        await prisma.clientContact.deleteMany({ where: deLaFoule });
      }
    });
  });

  it("seule l'adresse invitée compte ; effacée, changée ou personne partie : silence", async () => {
    const f = await fiche();
    const autre = `autre-${randomUUID()}@exemple.invalid`;
    const m = await invite(f.id, "responsable", `invitee-${randomUUID()}@exemple.invalid`, autre);
    const partis = async (email: string) => {
      d.envois.length = 0;
      await demander(email);
      await jouerApres();
      return d.envois.map((e) => e.a);
    };
    expect(await partis(autre)).toEqual([]);
    expect(await partis(m.email)).toEqual([m.email]);
    const partie = (statut: "actif" | "parti") =>
      prisma.clientContact.update({ where: { id: m.contactId }, data: { statut } });
    await partie("parti");
    expect(await partis(m.email)).toEqual([]);
    await partie("actif");
    expect(await partis(m.email)).toEqual([m.email]);
    await prisma.espaceClientLien.deleteMany({ where: { membreId: m.membreId } });
    await prisma.clientContactAdresse.updateMany({
      where: { contactId: m.contactId, email: m.email },
      data: { effaceLe: new Date() },
    });
    expect(await partis(m.email)).toEqual([]);
  });

  it("adresse mal écrite, corps énorme, autre site : refusés sans travail", async () => {
    expect(vers(await demander("pas une adresse"))).toBe(`${R.CHEMIN_DEMANDER}?etat=adresse`);
    expect(vers(await demander(`${"a".repeat(5000)}@exemple.invalid`))).toBe(
      `${R.CHEMIN_DEMANDER}?etat=adresse`,
    );
    const r: Response = await routeDemande.POST(
      poster(R.CHEMIN_DEMANDER_ENVOI, {
        corps: "email=a%40exemple.invalid",
        entetes: { "sec-fetch-site": "cross-site" },
      }),
      ctx(FR),
    );
    expect(vers(r)).toBe(`${R.CHEMIN_DEMANDER}?etat=patientez`);
    expect(d.apres).toHaveLength(0);
  });
});

// ── L'interrupteur ───────────────────────────────────────────────────────────

describe("interrupteur", () => {
  it.each([null, "eteint", "actif", "OUVERT"])(
    "« %s » : 404 partout, aucun envoi",
    async (etat) => {
      const f = await fiche();
      const m = await invite(f.id);
      d.envois.length = 0;
      d.limite.mockClear();
      await reglerEspace(etat);
      const reponses: Response[] = [
        await ouvrirLien(m.lien),
        await cliquerEntrer(m.lien),
        await demander(m.email),
        await routeQuitter.POST(poster(R.CHEMIN_QUITTER), ctx(FR)),
      ];
      for (const r of reponses) {
        expect(r.status).toBe(404);
        expect(cookies(r)).toEqual([]);
        expect(r.headers.get("location")).toBeNull();
      }
      expect(d.apres).toHaveLength(0);
      expect(d.limite).not.toHaveBeenCalled();
      const p = await personne(f.id);
      expect(
        await inviterMembre({ clientId: f.id, ...p, role: "lecteur", invitePar: PAR }),
      ).toEqual({ ok: false, refus: "espace_ferme" });
      const { traiterDemandeDeLien } =
        await import("../../../src/server/espace-client/acces/demander");
      await traiterDemandeDeLien(m.email);
      expect(d.envois).toHaveLength(0);
    },
  );

  it("« essai » : les fiches de test seulement", async () => {
    await reglerEspace("essai");
    const [vraie, test] = [await fiche(), await fiche({ test: true })];
    const p = await personne(vraie.id);
    expect(
      await inviterMembre({ clientId: vraie.id, ...p, role: "responsable", invitePar: PAR }),
    ).toEqual({ ok: false, refus: "espace_ferme" });
    const m = await invite(test.id);
    expect((await lireSession(await connecter(m.lien)))?.clientId).toBe(test.id);
  });

  it("hors du français : 404", async () => {
    const m = await invite((await fiche()).id);
    expect((await ouvrirLien(m.lien, "en")).status).toBe(404);
  });
});

// ── RGPD ─────────────────────────────────────────────────────────────────────

describe("effacement, export, essai", () => {
  it("effacer la personne ferme son accès ; un collègue garde le sien", async () => {
    const f = await fiche();
    const [m, autre] = [await invite(f.id), await invite(f.id, "lecteur")];
    const [s, sAutre] = [await connecter(m.lien), await connecter(autre.lien)];
    await effacerCibleParAdresses([m.email]);
    expect(await lireSession(s)).toBeNull();
    expect(await lireSession(sAutre)).not.toBeNull();
    const lu = await prisma.espaceClientMembre.findUniqueOrThrow({
      where: { id: m.membreId },
      include: { liens: true, sessions: true },
    });
    expect(lu.retireMotif).toBe("effacement");
    expect([...lu.liens, ...lu.sessions].every((x) => x.revokedAt !== null)).toBe(true);
  });

  const vivantsDe = (contactId: string) =>
    prisma.espaceClientMembre.count({ where: { contactId, retireLe: null } });
  const inviterEncore = (clientId: string, p: { contactId: string; email: string }) =>
    inviterMembre({ clientId, ...p, role: "responsable", invitePar: PAR });

  it("invitation commencée AVANT l'effacement, personne sans membre : attendue, puis fermée", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    let effacement: Promise<unknown> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM clients WHERE id = ${f.id}::uuid FOR NO KEY UPDATE`;
      effacement = effacerCibleParAdresses([p.email]);
      await attendreUnVerrou();
      await tx.espaceClientMembre.create({
        data: {
          clientId: f.id,
          contactId: p.contactId,
          emailHash: hashEmailForLookup(p.email) as string,
          role: "responsable",
        },
      });
    });
    await effacement;
    expect(await vivantsDe(p.contactId)).toBe(0);
  });

  it("invitation glissée ENTRE la fermeture et la neutralisation des adresses : fermée aussi", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    const vraie = prisma.$transaction.bind(prisma) as (...a: unknown[]) => Promise<unknown>;
    const issues: boolean[] = [];
    const espion = vi.spyOn(prisma, "$transaction").mockImplementation((async (...a: unknown[]) => {
      const rendu = await vraie(...a);
      // La grande transaction de l'effacement est la seule qui se donne 60 secondes.
      if ((a[1] as { timeout?: number } | undefined)?.timeout === 60_000) {
        issues.push((await inviterEncore(f.id, p)).ok);
      }
      return rendu;
    }) as never);
    await effacerCibleParAdresses([p.email]);
    espion.mockRestore();
    expect(issues).toEqual([true]);
    expect(await vivantsDe(p.contactId)).toBe(0);
  });

  it("invitation PENDANT la neutralisation des adresses : elle attend, puis est refusée", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    let effacement: Promise<unknown> | undefined;
    let invitation: ReturnType<typeof inviterMembre> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM client_contact_adresses WHERE contact_id = ${p.contactId}::uuid FOR UPDATE`;
      effacement = effacerCibleParAdresses([p.email]);
      await attendreUnVerrou();
      invitation = inviterEncore(f.id, p);
      // Le temps qu'elle attende la fiche (ou, sans le verrou, qu'elle aboutisse à tort).
      await Promise.race([invitation, new Promise((r) => setTimeout(r, 400))]);
    });
    await effacement;
    expect(await invitation).toEqual({ ok: false, refus: "adresse_introuvable" });
    expect(await vivantsDe(p.contactId)).toBe(0);
  });

  it("l'export rend ses accès, et rien de ceux d'un collègue", async () => {
    const f = await fiche();
    const [m] = [await invite(f.id), await invite(f.id, "lecteur")];
    const s = await connecter(m.lien);
    const { accesEspaceClient } = await exporterDossierClientPour(m.email);
    expect(accesEspaceClient).toEqual([
      {
        entreprise: f.raisonSociale,
        role: "responsable",
        inviteLe: expect.any(Date),
        retireLe: null,
        derniereConnexionLe: expect.any(Date),
        liensEnvoyes: [{ creeLe: expect.any(Date), utiliseLe: expect.any(Date) }],
        sessions: [
          { ouverteLe: expect.any(Date), derniereUtilisationLe: expect.any(Date), fermeeLe: null },
        ],
        journal: expect.any(Array),
      },
    ]);
    expect(JSON.stringify(accesEspaceClient)).not.toMatch(
      new RegExp([hacherToken(s), hacherToken(m.lien), PAR].join("|")),
    );
  });

  it("purge du pilote : qui a eu un accès est GARDÉ et le perd, même déjà retiré ; les autres partent", async () => {
    const test = await fiche({ test: true });
    const [vivant, retire] = [await invite(test.id), await invite(test.id, "lecteur")];
    const jamaisInvite = await personne(test.id);
    const s = await connecter(vivant.lien);
    await retirerMembre({ clientId: test.id, membreId: retire.membreId, acteurId: PAR });
    // Deux passages : le second ne change plus rien.
    for (let i = 0; i < 2; i++) {
      await purgerPilote();
      const restent = await prisma.clientContact.findMany({ where: { clientId: test.id } });
      expect(restent.map((c) => c.id).sort()).toEqual([vivant.contactId, retire.contactId].sort());
      expect(await prisma.clientContact.count({ where: { id: jamaisInvite.contactId } })).toBe(0);
      expect(await etatDuMembre(vivant.membreId)).toEqual({ motif: "acces_coupes", ouverts: 0 });
      expect(await etatDuMembre(retire.membreId)).toEqual({ motif: "retrait", ouverts: 0 });
      expect(await lireSession(s)).toBeNull();
    }
  });
});

// ── La demande d'effacement réelle : on écarte, on ne supprime rien ───────────

describe("demande d'effacement (/api/gdpr-erase et console)", () => {
  const empreintes: string[] = [];
  const demanderEffacement = async (
    email: string,
    origine: "libre-service" | "console" | "message-prive" = "libre-service",
  ) => {
    empreintes.push(hashEmailForLookup(email) as string);
    return ecarterPourDemandeEffacement({ email, origine });
  };
  afterAll(async () => {
    await prisma.emailOpposition.deleteMany({ where: { emailHash: { in: empreintes } } });
    const alertes = empreintes.map((e) => cibleIdAlerteDepuisEmpreinte(e));
    await prisma.alerteSysteme.deleteMany({ where: { cibleId: { in: alertes } } });
  });

  it("ferme l'accès de l'adresse, dans toutes ses fiches ; rien n'est supprimé, un collègue reste", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const email = `efface-${randomUUID()}@exemple.invalid`;
    const [ma, mb] = [
      await invite(a.id, "responsable", email),
      await invite(b.id, "responsable", email),
    ];
    const collegue = await invite(a.id, "lecteur");
    const [sa, sCollegue] = [await connecter(ma.lien), await connecter(collegue.lien)];
    const r = await demanderEffacement(email.toUpperCase());
    expect(r.etapesEnEchec).toEqual([]);
    expect(r.accesEspaceClientRetires).toBe(2);
    for (const m of [ma, mb]) {
      expect(await etatDuMembre(m.membreId)).toEqual({ motif: "effacement", ouverts: 0 });
    }
    expect(await lireSession(sa)).toBeNull();
    expect(await lireSession(sCollegue)).not.toBeNull();
    const garde = await prisma.clientContact.findUniqueOrThrow({
      where: { id: ma.contactId },
      include: { adresses: true },
    });
    expect([garde.nom, garde.adresses[0]?.email]).toEqual(["Camille Dupré", email]);
  });

  it("l'adresse demandée est une AUTRE adresse de la personne : son accès se ferme aussi", async () => {
    const autre = `autre-${randomUUID()}@exemple.invalid`;
    const m = await invite(
      (await fiche()).id,
      "responsable",
      `invitee-${randomUUID()}@exemple.invalid`,
      autre,
    );
    await demanderEffacement(autre, "console");
    expect((await etatDuMembre(m.membreId)).motif).toBe("effacement");
  });

  it("adresse non prouvée (message privé) : l'accès reste", async () => {
    const m = await invite((await fiche()).id);
    await demanderEffacement(m.email, "message-prive");
    expect(await etatDuMembre(m.membreId)).toEqual({ motif: null, ouverts: 1 });
  });

  it("adresse marquée : ni invitation, ni nouveau lien", async () => {
    const f = await fiche();
    const autre = `autre-${randomUUID()}@exemple.invalid`;
    const p = await personne(f.id, `marquee-${randomUUID()}@exemple.invalid`, autre);
    await demanderEffacement(p.email);
    for (const email of [p.email, autre]) {
      expect(
        await inviterMembre({
          clientId: f.id,
          contactId: p.contactId,
          email,
          role: "responsable",
          invitePar: PAR,
        }),
      ).toEqual({ ok: false, refus: "effacement_demande" });
    }
    // Un membre resté vivant malgré la marque (étape en échec, par exemple) ne reçoit plus de lien.
    const m = await invite((await fiche()).id);
    empreintes.push(hashEmailForLookup(m.email) as string);
    await prisma.emailOpposition.create({
      data: {
        emailHash: hashEmailForLookup(m.email) as string,
        effacementDemandeLe: new Date(),
      },
    });
    d.envois.length = 0;
    await demander(m.email);
    await jouerApres();
    expect(d.envois).toHaveLength(0);
    expect(await prisma.espaceClientLien.count({ where: { membreId: m.membreId } })).toBe(1);
  });

  it("une invitation en cours est attendue, puis fermée", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    let demande: ReturnType<typeof demanderEffacement> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM clients WHERE id = ${f.id}::uuid FOR NO KEY UPDATE`;
      demande = demanderEffacement(p.email);
      await attendreUnVerrou();
      await tx.espaceClientMembre.create({
        data: {
          clientId: f.id,
          contactId: p.contactId,
          emailHash: hashEmailForLookup(p.email) as string,
          role: "responsable",
        },
      });
    });
    await demande;
    const vivants = { clientId: f.id, retireLe: null };
    expect(await prisma.espaceClientMembre.count({ where: vivants })).toBe(0);
  });
});
