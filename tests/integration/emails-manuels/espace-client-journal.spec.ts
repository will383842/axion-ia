/**
 * Espace client (ADR 0086, lot L6) : le journal des accès, contre un vrai Postgres migré, par les VRAIES
 * actions, routes et services. Seuls sont doublés la session de la console, la redirection, la file
 * d'e-mails et le compteur de débit. Sans `DATABASE_URL`, il ÉCHOUE. Rangé ici, car Gate D joue ce dossier.
 */
import { randomInt, randomUUID } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const ADMIN = "00000000-0000-4000-8000-0000000000a6";
const d = vi.hoisted(() => ({
  apres: [] as Array<() => unknown>,
  envois: [] as string[],
  admin: "00000000-0000-4000-8000-0000000000a6",
}));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: d.admin, role: "super_admin" } }) }));
vi.mock("next-auth", () => ({
  default: () => ({ auth: async () => null, handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
  AuthError: class extends Error {},
  CredentialsSignin: class extends Error {},
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@/features/dossier-client/acces", async (o) => ({
  ...(await o<typeof import("@/features/dossier-client/acces")>()),
  exigerAccesEchanges: async () => ({ userId: d.admin, role: "super_admin" }),
}));
vi.mock("@/server/actions/qualiopi/_guards", async (o) => ({
  ...(await o<typeof import("../../../src/server/actions/qualiopi/_guards")>()),
  requireAdminWrite: async () => ({ userId: d.admin, role: "super_admin" }),
}));
vi.mock("@/server/qualiopi/journal/contexte-requete", () => ({
  contexteRequeteQualiopi: async () => ({ ipAddress: null, userAgent: null }),
}));
vi.mock("next/cache", async (o) => ({
  ...(await o<typeof import("next/cache")>()),
  revalidatePath: () => undefined,
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("REDIRECT"), { url });
  },
}));
vi.mock("next/server", async (o) => ({
  ...(await o<typeof import("next/server")>()),
  after: (f: () => unknown) => void d.apres.push(f),
}));
vi.mock("@/lib/rate-limit", async (o) => ({
  ...(await o<typeof import("@/lib/rate-limit")>()),
  checkRateLimit: async () => ({
    allowed: true,
    count: 1,
    remaining: 1,
    resetAt: 0,
    panne: false,
  }),
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: async (_g: string, _a: string, _l: string, charge: Record<string, unknown>) => {
    d.envois.push(String(charge["lienEspaceClient"]).split("/").at(-1) as string);
    return { enqueued: true };
  },
}));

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
process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
const DEBUT = new Date();

const { prisma } = await import("../../../src/lib/prisma");
const { hashEmailForLookup } = await import("../../../src/lib/security/email-hash");
const { luhnValid } = await import("../../../src/lib/siret");
const { SITE_URL } = await import("../../../src/lib/site-url");
const { inviterMembre } = await import("../../../src/server/espace-client/acces/inviter");
const { entrerParLien } = await import("../../../src/server/espace-client/acces/entrer");
const { changerAdresse } = await import("../../../src/server/espace-client/acces/modifier");
const { lireEspaceDeLaFiche, lireJournalDeLaFiche } =
  await import("../../../src/server/espace-client/acces/console");
const { CLE_ESPACE_CLIENT } = await import("../../../src/server/espace-client/interrupteur");
const { MOTIFS_DE_RETRAIT } = await import("../../../src/server/espace-client/acces/journal");
const R = await import("../../../src/server/espace-client/routes");
const { fermerEspaceClientPourEmail } =
  await import("../../../src/features/dossier-client/couper-acces-espace-client");
const { fusionnerFiches } = await import("../../../src/features/dossier-client/fusionner");
const { defaireFusion } = await import("../../../src/features/dossier-client/defaire-fusion");
const { archiver, desarchiver } = await import("../../../src/features/dossier-client/fiche/profil");
const { noterDepartFormAction } =
  await import("../../../src/features/dossier-client/fiche/actions-depart");
const { changerTypeClientAction, updateClientAction } =
  await import("../../../src/server/actions/qualiopi/clients");
const { definirContactFacturation } =
  await import("../../../src/server/qualiopi/crm/contact-facturation");
const { effacerCibleParAdresses, executerSousDrapeauEffacement } =
  await import("../../../src/lib/rgpd-erase");
const { exporterDossierClientPour } = await import("../../../src/lib/rgpd-dossier-client");
const A = await import("../../../src/features/dossier-client/fiche/actions-espace-client");
const routeDemande = await import(
  /* @vite-ignore */ "../../../src/app/[locale]/espace-client/demander-acces/envoi/route"
);

// ── Le décor ─────────────────────────────────────────────────────────────────

const MARQUE = `ec-journal-${Date.now()}`;
const crees: string[] = [];
let reglageDAvant: { value: unknown } | null = null;

async function fiche(plus: Record<string, unknown> = {}): Promise<string> {
  const c = await prisma.client.create({
    data: {
      numero: `T-${randomUUID().slice(0, 20)}`,
      type: "entreprise",
      raisonSociale: `${MARQUE} ${crees.length}`,
      ...plus,
    } as never,
    select: { id: true },
  });
  crees.push(c.id);
  return c.id;
}

async function personne(clientId: string, nom = "Camille Dupré") {
  const email = `p-${randomUUID()}@exemple.invalid`;
  const c = await prisma.clientContact.create({
    data: {
      clientId,
      nom,
      origine: "saisie",
      adresses: {
        create: { email, emailHash: hashEmailForLookup(email) as string, nature: "pro" },
      },
    },
    select: { id: true, adresses: { select: { id: true } } },
  });
  return { contactId: c.id, adresseId: c.adresses[0]?.id as string, email };
}

async function invite(clientId: string, role = "responsable") {
  const p = await personne(clientId);
  const r = await inviterMembre({ clientId, ...p, role: role as never, invitePar: ADMIN });
  if (!r.ok) throw new Error(`invitation refusée : ${r.refus}`);
  return { ...p, membreId: r.membreId, lien: d.envois.at(-1) as string };
}

const VIDE = { motif: null, role: null, pieceType: null, pieceId: null };
const CONSOLE = { acteurType: "console", acteurId: ADMIN };
const SYSTEME = { acteurType: "systeme", acteurId: null };

/** Les lignes de la fiche, sans identifiant ni date, dans un ordre fixe. */
async function lignes(clientId: string, action?: string) {
  const lues = await prisma.espaceClientJournal.findMany({
    where: { clientId, ...(action === undefined ? {} : { action }) },
  });
  return trier(lues.map(({ id: _i, creeLe: _c, clientId: _f, ...l }) => l));
}
const trier = <T>(l: readonly T[]): T[] =>
  [...l].sort((a, b) => JSON.stringify(cle(a)).localeCompare(JSON.stringify(cle(b))));
const cle = (x: unknown) => Object.entries(x as object).sort(([a], [b]) => a.localeCompare(b));
/** Joue `geste`, et rend les seules lignes qu'il a ajoutées à la fiche. */
async function ajoutees(clientId: string, geste: () => Promise<unknown>) {
  const avant = await prisma.espaceClientJournal.findMany({
    where: { clientId },
    select: { id: true },
  });
  await geste();
  const lues = await prisma.espaceClientJournal.findMany({
    where: { clientId, id: { notIn: avant.map((l) => l.id) } },
  });
  return trier(lues.map(({ id: _i, creeLe: _c, clientId: _f, ...l }) => l));
}
const retrait = (membreId: string, motif: string, acteur: object = CONSOLE) => ({
  ...VIDE,
  action: "membre_retire",
  membreId,
  motif,
  ...acteur,
});

async function jouer(action: (fd: FormData) => Promise<void>, champs: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(champs)) fd.set(k, v);
  const url = await action(fd).then(
    () => "",
    (e: { url?: string }) => {
      if (e.url === undefined) throw e;
      return e.url;
    },
  );
  return new URL(url, SITE_URL).searchParams.has("erreur") ? "erreur" : "fait";
}

const demander = async (email: string) => {
  const corps = new URLSearchParams({ email }).toString();
  const reponse: Response = await routeDemande.POST(
    new NextRequest(`${SITE_URL}${R.CHEMIN_DEMANDER_ENVOI}`, {
      method: "POST",
      headers: {
        "sec-fetch-site": "same-origin",
        origin: "null",
        "content-type": "application/x-www-form-urlencoded",
        "content-length": String(corps.length),
      },
      body: corps,
    }),
    { params: Promise.resolve({ locale: "fr" }) },
  );
  for (const f of d.apres.splice(0)) await f();
  return { statut: reponse.status, vers: reponse.headers.get("location") };
};

/** Un numéro fictif à clé de Luhn valide. */
function numero(prefixe: string, longueur: number): string {
  for (;;) {
    let n = prefixe;
    while (n.length < longueur) n += String(randomInt(10));
    if (luhnValid(n)) return n;
  }
}
const siren = () => numero("9", 9);

/** Joue `f` pendant que toute écriture au journal échoue, puis remet la base en état. */
async function journalEnPanne<T>(f: () => Promise<T>): Promise<T> {
  await prisma.$executeRawUnsafe(
    `ALTER TABLE "espace_client_journal" ADD CONSTRAINT "panne_d_essai" CHECK (false) NOT VALID`,
  );
  try {
    return await f();
  } finally {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "espace_client_journal" DROP CONSTRAINT "panne_d_essai"`,
    );
  }
}
/** Joue `f` sans la table du journal : migration pas encore passée, ou retirée. */
async function sansTable<T>(f: () => Promise<T>): Promise<T> {
  await prisma.$executeRawUnsafe(`ALTER TABLE "espace_client_journal" RENAME TO "ecj_de_cote"`);
  try {
    return await f();
  } finally {
    await prisma.$executeRawUnsafe(`ALTER TABLE "ecj_de_cote" RENAME TO "espace_client_journal"`);
  }
}

beforeAll(async () => {
  reglageDAvant = await prisma.setting.findUnique({
    where: { key: CLE_ESPACE_CLIENT },
    select: { value: true },
  });
  await prisma.adminUser.create({
    data: {
      id: ADMIN,
      name: "Équipe Essai",
      email: `${MARQUE}@exemple.invalid`,
      passwordHash: "x",
    },
  });
  const value = { etat: "ouvert" };
  await prisma.setting.upsert({
    where: { key: CLE_ESPACE_CLIENT },
    create: { key: CLE_ESPACE_CLIENT, value },
    update: { value },
  });
});

beforeEach(() => {
  d.apres.length = 0;
  d.envois.length = 0;
});

afterAll(async () => {
  try {
    verifierBaseJetable();
    const dans = { clientId: { in: crees } };
    await prisma.$transaction(async (tx) => {
      // Journaux en ajout seul : les déclencheurs se taisent le temps du ménage de cette base jetable.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      await tx.espaceClientJournal.deleteMany({ where: dans });
      const fusions = { fusion: { absorbantId: { in: crees } } };
      await tx.clientFusionElement.deleteMany({ where: fusions });
      await tx.clientFusion.deleteMany({ where: { absorbantId: { in: crees } } });
      await tx.espaceClientLien.deleteMany({ where: { membre: dans } });
      await tx.espaceClientSession.deleteMany({ where: { membre: dans } });
      await tx.espaceClientMembre.deleteMany({ where: dans });
      await tx.clientContactAdresse.deleteMany({ where: { contact: dans } });
      await tx.clientContact.deleteMany({ where: dans });
      await tx.clientProfil.deleteMany({ where: dans });
      await tx.activityLog.deleteMany({ where: { adminUserId: ADMIN } });
      await tx.client.deleteMany({ where: { id: { in: crees } } });
      await tx.adminUser.deleteMany({ where: { id: ADMIN } });
    });
    await prisma.setting.deleteMany({ where: { key: CLE_ESPACE_CLIENT } });
    if (reglageDAvant) {
      await prisma.setting.create({
        data: { key: CLE_ESPACE_CLIENT, value: reglageDAvant.value as never },
      });
    }
    await prisma.empreinteInterdite.deleteMany({ where: { creeLe: { gte: DEBUT } } });
    expect(await prisma.client.count({ where: { id: { in: crees } } })).toBe(0);
  } finally {
    await prisma.$disconnect();
  }
});

// ── La table ─────────────────────────────────────────────────────────────────

describe("la table refuse ce qu'elle doit refuser", () => {
  const base = () => ({
    clientId: randomUUID(),
    membreId: randomUUID() as string | null,
    action: "connexion",
    acteurType: "systeme",
  });
  /** Écrit puis ANNULE : rend le nom de la contrainte violée, ou « admis ». */
  const essayer = async (plus: Record<string, unknown>): Promise<string> =>
    prisma
      .$transaction(async (tx) => {
        await tx.espaceClientJournal.create({ data: { ...base(), ...plus } as never });
        throw new Error("admis");
      })
      .catch((e: Error) => /espace_client_journal_(\w+)_check/.exec(e.message)?.[1] ?? e.message);
  const ID = randomUUID();

  it.each([
    ["action", { action: "inconnue" }],
    ["membre", { membreId: null }],
    ["motif", { action: "membre_retire", motif: "autre" }],
    ["motif_present", { action: "membre_retire" }],
    ["motif_present", { motif: "retrait" }],
    ["role", { action: "role_change", role: "patron" }],
    ["role_present", { action: "membre_invite" }],
    ["role_present", { role: "lecteur" }],
    ["acteur_type", { acteurType: "robot" }],
    ["acteur_id", { acteurType: "console" }],
    ["acteur_id", { acteurType: "membre" }],
    ["acteur_id", { acteurType: "systeme", acteurId: ID }],
    ["acteur_id", { acteurType: "public", acteurId: ID }],
    ["piece", { action: "piece_ouverte" }],
    ["piece", { action: "piece_ouverte", pieceType: "devis" }],
    ["piece", { pieceType: "devis", pieceId: ID }],
  ])("CHECK %s : %o", async (contrainte, plus) => {
    expect(await essayer(plus)).toBe(contrainte);
  });

  it.each<{ [colonne: string]: unknown }>([
    { action: "acces_coupes", membreId: null, acteurType: "console", acteurId: ID },
    {
      action: "piece_ouverte",
      pieceType: "devis",
      pieceId: ID,
      acteurType: "membre",
      acteurId: ID,
    },
    { action: "changement_espace", acteurType: "membre", acteurId: ID },
    { action: "role_change", role: "lecteur" },
    ...MOTIFS_DE_RETRAIT.map((motif) => ({ action: "membre_retire", motif })),
  ])("admis : %o", async (plus) => {
    expect(await essayer(plus)).toBe("admis");
  });

  /** Une vraie ligne, dans une transaction toujours annulée. */
  const surUneLigne = async (drapeau: boolean, sql: string): Promise<string> => {
    const ouvrir = (f: (tx: never) => Promise<never>) =>
      drapeau ? executerSousDrapeauEffacement(prisma, f as never) : prisma.$transaction(f as never);
    return (
      ouvrir(async (tx) => {
        const db = tx as unknown as typeof prisma;
        await db.espaceClientJournal.create({ data: base() as never });
        const n = await db.$executeRawUnsafe(sql);
        throw new Error(`permis : ${n > 0}`);
      }) as Promise<unknown>
    ).then(
      () => "",
      (e: Error) => /ajout seul \(\w+ refusé\)|permis : \w+/.exec(e.message)?.[0] ?? e.message,
    );
  };
  const T = `"espace_client_journal"`;

  it("UPDATE et TRUNCATE sont refusés, même sous le drapeau d'effacement", async () => {
    for (const drapeau of [false, true]) {
      expect(await surUneLigne(drapeau, `UPDATE ${T} SET "acteur_type" = 'public'`)).toBe(
        "ajout seul (UPDATE refusé)",
      );
      expect(await surUneLigne(drapeau, `TRUNCATE ${T}`)).toBe("ajout seul (TRUNCATE refusé)");
    }
  });

  it("DELETE est refusé sans le drapeau, permis avec", async () => {
    expect(await surUneLigne(false, `DELETE FROM ${T}`)).toBe("ajout seul (DELETE refusé)");
    expect(await surUneLigne(true, `DELETE FROM ${T}`)).toBe("permis : true");
  });

  it("le drapeau ne survit pas à sa transaction", async () => {
    await executerSousDrapeauEffacement(prisma, async () => undefined);
    expect(await surUneLigne(false, `DELETE FROM ${T}`)).toBe("ajout seul (DELETE refusé)");
  });
});

// ── Les gestes ───────────────────────────────────────────────────────────────

describe("chaque geste écrit sa ligne exacte", () => {
  it("inviter, entrer, changer de rôle, renvoyer un lien, retirer, couper tout", async () => {
    const f = await fiche();
    const p = await personne(f);
    const inviter = () =>
      jouer(A.inviterEspaceClientFormAction, {
        clientId: f,
        adresseId: p.adresseId,
        role: "responsable",
      });
    const invitation = await ajoutees(f, inviter);
    const { id: membreId } = await prisma.espaceClientMembre.findFirstOrThrow({
      where: { clientId: f },
    });
    const ligne = { ...VIDE, membreId, ...CONSOLE };
    expect(invitation).toEqual(
      trier([
        { ...ligne, action: "membre_invite", role: "responsable" },
        { ...ligne, action: "lien_envoye" },
      ]),
    );

    expect(await ajoutees(f, () => entrerParLien(d.envois.at(-1)))).toEqual([
      { ...ligne, action: "connexion", acteurType: "membre", acteurId: membreId },
    ]);
    // Le même lien une seconde fois : rien ne s'ouvre, rien ne s'écrit.
    expect(await ajoutees(f, () => entrerParLien(d.envois.at(-1)))).toEqual([]);

    const autre = await invite(f, "lecteur");
    const vise = { clientId: f, membreId: autre.membreId };
    const sienne = { ...ligne, membreId: autre.membreId };
    const changer = () =>
      jouer(A.changerRoleEspaceClientFormAction, { ...vise, role: "facturation" });
    expect(await ajoutees(f, changer)).toEqual([
      { ...sienne, action: "role_change", role: "facturation" },
    ]);
    // Le même rôle : aucun changement, aucune ligne.
    expect(await ajoutees(f, changer)).toEqual([]);

    await prisma.espaceClientLien.updateMany({
      where: { membreId: autre.membreId },
      data: { creeLe: new Date(Date.now() - 5 * 60_000) },
    });
    expect(await ajoutees(f, () => jouer(A.renvoyerLienEspaceClientFormAction, vise))).toEqual([
      { ...sienne, action: "lien_envoye" },
    ]);

    const retirer = () => jouer(A.retirerAccesEspaceClientFormAction, vise);
    expect(await ajoutees(f, retirer)).toEqual([retrait(autre.membreId, "retrait")]);
    expect(await ajoutees(f, retirer)).toEqual([]);

    const couper = () =>
      jouer(A.couperAccesEspaceClientFormAction, { clientId: f, confirme: "oui" });
    const geste = { ...ligne, action: "acces_coupes", membreId: null };
    // Une ligne pour le geste, une par membre ENCORE vivant : pas pour celui déjà retiré.
    expect(await ajoutees(f, couper)).toEqual(trier([geste, retrait(membreId, "acces_coupes")]));
    expect(await ajoutees(f, couper)).toEqual([geste]);
  });

  it("changer d'adresse : l'ancien accès retiré, le nouveau noté, le lien s'il part", async () => {
    const f = await fiche();
    const m = await invite(f);
    // Une autre adresse déjà connue de la personne : ni seconde saisie, ni doute.
    const ajouter = async () => {
      const email = `q-${randomUUID()}@exemple.invalid`;
      await prisma.clientContactAdresse.create({
        data: {
          contactId: m.contactId,
          email,
          emailHash: hashEmailForLookup(email) as string,
          nature: "pro",
        },
      });
      return email;
    };
    const changer = async (membreId: string, plus: { inviter: boolean; rouvrir: boolean }) => {
      const email = await ajouter();
      let neuf = "";
      const ecrites = await ajoutees(f, async () => {
        const r = await changerAdresse({
          clientId: f,
          membreId,
          email,
          emailRepete: "",
          acteurId: ADMIN,
          confirmation: null,
          ...plus,
        });
        if (!r.ok) throw new Error(r.refus);
        neuf = r.membreId;
      });
      return { neuf, ecrites };
    };
    const un = await changer(m.membreId, { inviter: false, rouvrir: false });
    const ligne = { ...VIDE, ...CONSOLE };
    expect(un.ecrites).toEqual(
      trier([
        retrait(m.membreId, "retrait"),
        { ...ligne, action: "adresse_changee", membreId: un.neuf },
      ]),
    );
    const deux = await changer(un.neuf, { inviter: true, rouvrir: false });
    expect(deux.ecrites).toEqual(
      trier([
        retrait(un.neuf, "retrait"),
        { ...ligne, action: "adresse_changee", membreId: deux.neuf },
        { ...ligne, action: "lien_envoye", membreId: deux.neuf },
      ]),
    );
  });

  it("rouvrir : l'accès donné se lit au journal, avec son rôle", async () => {
    const f = await fiche();
    const m = await invite(f);
    await jouer(A.couperAccesEspaceClientFormAction, { clientId: f, confirme: "oui" });
    // Plus d'adresse libre : la personne n'est que dans la liste « à rouvrir ».
    await prisma.clientContactAdresse.updateMany({
      where: { contactId: m.contactId },
      data: { effaceLe: new Date() },
    });
    const email = `r-${randomUUID()}@exemple.invalid`;
    const geste = (confirmation: string | null) =>
      changerAdresse({
        clientId: f,
        membreId: m.membreId,
        email,
        emailRepete: email,
        inviter: false,
        rouvrir: true,
        acteurId: ADMIN,
        confirmation,
      });
    const doute = await geste(null);
    const sceau = "confirmation" in doute ? doute.confirmation : null;
    let neuf = "";
    const ecrites = await ajoutees(f, async () => {
      const r = await geste(sceau);
      if (!r.ok) throw new Error(r.refus);
      neuf = r.membreId;
    });
    const ligne = { ...VIDE, ...CONSOLE, membreId: neuf };
    expect(ecrites).toEqual(
      trier([
        { ...ligne, action: "membre_invite", role: "responsable" },
        { ...ligne, action: "adresse_changee" },
        { ...ligne, action: "lien_envoye" },
      ]),
    );
  });

  it("lien redemandé : demande publique, envoi automatique ; une adresse inconnue ne laisse rien", async () => {
    const f = await fiche();
    const m = await invite(f);
    let connue: unknown;
    const ecrites = await ajoutees(f, async () => (connue = await demander(m.email)));
    const ligne = { ...VIDE, membreId: m.membreId, acteurId: null };
    expect(ecrites).toEqual(
      trier([
        { ...ligne, action: "lien_demande", acteurType: "public" },
        { ...ligne, action: "lien_envoye", acteurType: "systeme" },
      ]),
    );
    const total = await prisma.espaceClientJournal.count();
    expect(await demander(`inconnue-${randomUUID()}@exemple.invalid`)).toEqual(connue);
    expect(await prisma.espaceClientJournal.count()).toBe(total);
  });
});

// ── Les retraits automatiques ────────────────────────────────────────────────

describe("chaque retrait automatique laisse une ligne par membre vivant, aucune au second passage", () => {
  /** Deux membres vivants et un déjà retiré, sur une fiche neuve. */
  async function trois(plus: Record<string, unknown> = {}) {
    const f = await fiche(plus);
    const [a, b, parti] = [await invite(f), await invite(f, "lecteur"), await invite(f, "lecteur")];
    await jouer(A.retirerAccesEspaceClientFormAction, { clientId: f, membreId: parti.membreId });
    return { f, a, b };
  }
  const deux = (s: Awaited<ReturnType<typeof trois>>, motif: string, acteur: object = CONSOLE) =>
    trier([retrait(s.a.membreId, motif, acteur), retrait(s.b.membreId, motif, acteur)]);

  it("fusion puis « Défaire » : les lignes restent à la fiche du geste", async () => {
    const [s, reste] = [await trois(), await fiche()];
    const garde = await invite(reste);
    const e = { motif: "Même client, deux fiches de test", parAdminId: ADMIN };
    let fusionId = "";
    const fusionner = () =>
      fusionnerFiches(prisma, {
        ...e,
        absorbeeId: s.f,
        absorbanteId: reste,
        reporterSiren: false,
      }).then((r) => (fusionId = r.fusionId));
    const surReste = await ajoutees(reste, async () => {
      expect(await ajoutees(s.f, fusionner)).toEqual(deux(s, "fusion"));
    });
    expect(surReste).toEqual([]);

    // Réinvitée sur la fiche restée : « Défaire » la retire, une seule ligne ; les anciens, aucune.
    const r = await inviterMembre({
      clientId: reste,
      contactId: s.a.contactId,
      email: s.a.email,
      role: "lecteur",
      invitePar: ADMIN,
    });
    if (!r.ok) throw new Error(r.refus);
    const surAbsorbee = await ajoutees(s.f, async () => {
      expect(await ajoutees(reste, () => defaireFusion(prisma, { ...e, fusionId }))).toEqual([
        retrait(r.membreId, "fusion"),
      ]);
    });
    expect(surAbsorbee).toEqual([]);
    expect(await lignes(reste, "membre_retire")).not.toContainEqual(
      expect.objectContaining({ membreId: garde.membreId }),
    );
  });

  it("départ noté", async () => {
    const s = await trois();
    const partir = () =>
      jouer(noterDepartFormAction, {
        clientId: s.f,
        contactId: s.b.contactId,
        partiLe: "2026-12-01",
      });
    expect(await ajoutees(s.f, partir)).toEqual([retrait(s.b.membreId, "contact_parti")]);
    expect(await ajoutees(s.f, partir)).toEqual([]);
  });

  it("archivage", async () => {
    const s = await trois();
    const acteur = { userId: ADMIN, role: "super_admin" as const };
    const geste = () =>
      archiver(prisma, { clientId: s.f, motif: "", maintenant: new Date(), acteur });
    expect(await ajoutees(s.f, geste)).toEqual(deux(s, "fiche_archivee"));
    await desarchiver(prisma, { clientId: s.f, acteur });
    expect(await ajoutees(s.f, geste)).toEqual([]);
  });

  it("effacement de la personne, et simple demande d'effacement : au nom du système", async () => {
    const s = await trois();
    const effacer = () => effacerCibleParAdresses([s.b.email]);
    expect(await ajoutees(s.f, effacer)).toEqual([retrait(s.b.membreId, "effacement", SYSTEME)]);
    expect(await ajoutees(s.f, effacer)).toEqual([]);
    const demande = () => fermerEspaceClientPourEmail(prisma as never, s.a.email);
    expect(await ajoutees(s.f, demande)).toEqual([retrait(s.a.membreId, "effacement", SYSTEME)]);
    expect(await ajoutees(s.f, demande)).toEqual([]);
  });

  it("adresse invitée retirée de la fiche", async () => {
    const f = await fiche();
    const m = await invite(f);
    await prisma.clientContact.update({
      where: { id: m.contactId },
      data: { estContactFacturation: true },
    });
    await prisma.client.update({ where: { id: f }, data: { contactEmail: m.email } });
    const vider = () =>
      prisma.$transaction((tx) =>
        definirContactFacturation(tx, { clientId: f, email: null, parAdminId: ADMIN }),
      );
    expect(await ajoutees(f, vider)).toEqual([retrait(m.membreId, "retrait")]);
    expect(await ajoutees(f, vider)).toEqual([]);
  });

  describe("entreprise changée : le motif est définitif", () => {
    const modifier = async (champs: object) => {
      const r = await updateClientAction(champs as never);
      if ("error" in r) throw new Error(r.error);
    };
    it.each([
      ["SIREN remplacé", () => ({ siren: siren() }), (f: string) => ({ id: f, siren: siren() })],
      ["SIREN vidé", () => ({ siren: siren() }), (f: string) => ({ id: f, siren: "" })],
      [
        "SIRET d'une autre entreprise",
        () => ({ siren: siren() }),
        (f: string) => ({ id: f, siret: numero(siren(), 14) }),
      ],
    ])("%s", async (_nom, avant, champs) => {
      const s = await trois(avant());
      expect(await ajoutees(s.f, () => modifier(champs(s.f)))).toEqual(
        deux(s, "entreprise_changee"),
      );
      expect(await ajoutees(s.f, () => modifier(champs(s.f)))).toEqual([]);
      await exigerDefinitif(s.f, s.a.contactId);
    });

    it("passage en particulier", async () => {
      const s = await trois();
      const changer = (vers: "particulier" | "entreprise") => async () => {
        const raisonSociale = `${MARQUE} ${vers} ${randomUUID().slice(0, 8)}`;
        const r = await changerTypeClientAction({ id: s.f, type: vers, raisonSociale } as never);
        if ("error" in r) throw new Error(r.error);
      };
      expect(await ajoutees(s.f, changer("particulier"))).toEqual(deux(s, "entreprise_changee"));
      expect(await ajoutees(s.f, changer("entreprise"))).toEqual([]);
      await exigerDefinitif(s.f, s.a.contactId);
    });

    /** Même sans adresse libre, la console ne propose pas de rouvrir ; elle dit pourquoi c'est fermé. */
    async function exigerDefinitif(f: string, contactId: string) {
      await prisma.clientContactAdresse.updateMany({
        where: { contactId },
        data: { effaceLe: new Date() },
      });
      const espace = await lireEspaceDeLaFiche(f);
      expect(espace.aRouvrir).toEqual([]);
      expect(espace.retires.map((r) => r.motif)).toContain(
        "La fiche a changé d'entreprise ou de type",
      );
    }

    /** Un accès coupé par le bouton, dont la personne n'a plus d'adresse libre : il se rouvrirait. */
    async function coupe(plus: Record<string, unknown> = {}) {
      const f = await fiche(plus);
      const m = await invite(f);
      await jouer(A.couperAccesEspaceClientFormAction, { clientId: f, confirme: "oui" });
      await prisma.clientContactAdresse.updateMany({
        where: { contactId: m.contactId },
        data: { effaceLe: new Date() },
      });
      const aRouvrir = async () => (await lireEspaceDeLaFiche(f)).aRouvrir.map((a) => a.id);
      expect(await aRouvrir()).toEqual([m.membreId]);
      return { f, m, aRouvrir };
    }

    it("accès coupé AVANT le changement de SIREN : jamais rouvert, geste forgé compris", async () => {
      const { f, m, aRouvrir } = await coupe({ siren: siren() });
      await modifier({ id: f, siren: siren() });
      // Le motif d'avant reste : c'est tout le danger.
      const lu = await prisma.espaceClientMembre.findUniqueOrThrow({ where: { id: m.membreId } });
      expect(lu.retireMotif).toBe("acces_coupes");
      expect(await aRouvrir()).toEqual([]);
      const email = `r-${randomUUID()}@exemple.invalid`;
      const force = await changerAdresse({
        clientId: f,
        membreId: m.membreId,
        email,
        emailRepete: email,
        inviter: false,
        rouvrir: true,
        acteurId: ADMIN,
        confirmation: null,
      });
      expect(force).toMatchObject({ ok: false, refus: "non_rouvrable" });
    });

    it("accès coupé AVANT un aller-retour en particulier : jamais rouvert", async () => {
      const { f, aRouvrir } = await coupe();
      for (const type of ["particulier", "entreprise"] as const) {
        const raisonSociale = `${MARQUE} ${type} ${randomUUID().slice(0, 8)}`;
        const r = await changerTypeClientAction({ id: f, type, raisonSociale } as never);
        if ("error" in r) throw new Error(r.error);
      }
      expect(await aRouvrir()).toEqual([]);
    });

    it("premier SIREN posé, ou changement ANTÉRIEUR à l'accès : il se rouvre", async () => {
      const premier = await coupe();
      await modifier({ id: premier.f, siren: siren() });
      expect(await premier.aRouvrir()).toEqual([premier.m.membreId]);

      const f = await fiche({ siren: siren() });
      await modifier({ id: f, siren: siren() });
      const m = await invite(f);
      await jouer(A.couperAccesEspaceClientFormAction, { clientId: f, confirme: "oui" });
      await prisma.clientContactAdresse.updateMany({
        where: { contactId: m.contactId },
        data: { effaceLe: new Date() },
      });
      expect((await lireEspaceDeLaFiche(f)).aRouvrir.map((a) => a.id)).toEqual([m.membreId]);
    });

    it("contre-témoin : coupé par le bouton, le même accès se rouvre", async () => {
      const f = await fiche();
      const m = await invite(f);
      await jouer(A.couperAccesEspaceClientFormAction, { clientId: f, confirme: "oui" });
      await prisma.clientContactAdresse.updateMany({
        where: { contactId: m.contactId },
        data: { effaceLe: new Date() },
      });
      expect((await lireEspaceDeLaFiche(f)).aRouvrir.map((a) => a.id)).toEqual([m.membreId]);
    });
  });
});

// ── Les pannes ───────────────────────────────────────────────────────────────

describe("sans trace, pas d'acte", () => {
  const etat = (membreId: string) =>
    prisma.espaceClientMembre.findUniqueOrThrow({
      where: { id: membreId },
      select: {
        role: true,
        retireLe: true,
        derniereConnexionLe: true,
        liens: { select: { usedAt: true, revokedAt: true } },
        sessions: { select: { id: true } },
      },
    });

  it("entrée : lien intact, aucune session ; le même lien marche ensuite", async () => {
    const m = await invite(await fiche());
    const avant = await etat(m.membreId);
    await journalEnPanne(() => expect(entrerParLien(m.lien)).rejects.toThrow());
    expect(await etat(m.membreId)).toEqual(avant);
    expect(avant.sessions).toEqual([]);
    expect(await entrerParLien(m.lien)).not.toBeNull();
  });

  it("gestes de la console, départ et effacement : tout est annulé", async () => {
    const f = await fiche();
    const [m, autre] = [await invite(f), await invite(f, "lecteur")];
    const vise = { clientId: f, membreId: autre.membreId };
    const avant = [await etat(m.membreId), await etat(autre.membreId)];
    await journalEnPanne(async () => {
      for (const [geste, champs] of [
        [A.changerRoleEspaceClientFormAction, { ...vise, role: "facturation" }],
        [A.retirerAccesEspaceClientFormAction, vise],
        [A.couperAccesEspaceClientFormAction, { clientId: f, confirme: "oui" }],
        [noterDepartFormAction, { clientId: f, contactId: autre.contactId, partiLe: "2026-12-01" }],
      ] as const) {
        expect(await jouer(geste, champs)).toBe("erreur");
      }
      await expect(fermerEspaceClientPourEmail(prisma as never, m.email)).rejects.toThrow();
    });
    expect([await etat(m.membreId), await etat(autre.membreId)]).toEqual(avant);
    const { partiLe } = await prisma.clientContact.findUniqueOrThrow({
      where: { id: autre.contactId },
      select: { partiLe: true },
    });
    expect(partiLe).toBeNull();
  });

  it("demande de lien : même réponse, aucun lien, aucun e-mail", async () => {
    const m = await invite(await fiche());
    const normale = await demander(`inconnue-${randomUUID()}@exemple.invalid`);
    d.envois.length = 0;
    const avant = await etat(m.membreId);
    expect(await journalEnPanne(() => demander(m.email))).toEqual(normale);
    expect(await etat(m.membreId)).toEqual(avant);
    expect(d.envois).toEqual([]);
  });
});

describe("table du journal absente : un retrait n'est jamais bloqué", () => {
  it("effacement, départ, fusion et « Couper tous les accès » aboutissent, avec un avertissement sans identifiant", async () => {
    const [f, reste] = [await fiche(), await fiche()];
    const [a, b, c] = [await invite(f), await invite(f, "lecteur"), await invite(f, "lecteur")];
    const urgence = await fiche();
    const e = await invite(urgence);
    const averti = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    let dits: unknown[][] = [];
    try {
      await sansTable(async () => {
        await effacerCibleParAdresses([a.email]);
        expect(
          await jouer(noterDepartFormAction, {
            clientId: f,
            contactId: b.contactId,
            partiLe: "2026-12-01",
          }),
        ).toBe("fait");
        await fusionnerFiches(prisma, {
          absorbeeId: f,
          absorbanteId: reste,
          motif: "Même client, deux fiches de test",
          reporterSiren: false,
          parAdminId: ADMIN,
        });
        for (let fois = 0; fois < 2; fois++) {
          expect(
            await jouer(A.couperAccesEspaceClientFormAction, {
              clientId: urgence,
              confirme: "oui",
            }),
          ).toBe("fait");
        }
      });
      dits = averti.mock.calls.filter((x) => String(x[0]).startsWith("[espace-client]"));
    } finally {
      averti.mockRestore();
    }
    const motifs = await prisma.espaceClientMembre.findMany({
      where: { id: { in: [a.membreId, b.membreId, c.membreId, e.membreId] } },
      select: { id: true, retireMotif: true },
    });
    expect(new Map(motifs.map((m) => [m.id, m.retireMotif]))).toEqual(
      new Map([
        [a.membreId, "effacement"],
        [b.membreId, "contact_parti"],
        [c.membreId, "fusion"],
        [e.membreId, "acces_coupes"],
      ]),
    );
    expect(dits).toEqual(
      Array(4).fill(["[espace-client] table du journal absente : accès retirés sans trace"]),
    );
    expect(await lignes(f, "membre_retire")).toEqual([]);
    expect(await lignes(urgence, "acces_coupes")).toEqual([]);
  });
});

// ── Les lectures ─────────────────────────────────────────────────────────────

describe("lire le journal", () => {
  it("export : les lignes de la personne seulement, sans l'identifiant de l'auteur", async () => {
    const f = await fiche();
    const [m, collegue] = [await invite(f), await invite(f, "lecteur")];
    await entrerParLien(m.lien);
    await entrerParLien(collegue.lien);
    const rendu = await exporterDossierClientPour(m.email);
    expect(rendu.accesEspaceClient).toHaveLength(1);
    const { journal } = rendu.accesEspaceClient[0]!;
    const ligne = { le: expect.any(Date), motif: null, role: null };
    expect(trier(journal)).toEqual(
      trier([
        { ...ligne, action: "membre_invite", role: "responsable", parQui: "console" },
        { ...ligne, action: "lien_envoye", parQui: "console" },
        { ...ligne, action: "connexion", parQui: "membre" },
      ]),
    );
    expect(JSON.stringify(rendu)).not.toContain(ADMIN);
    expect(JSON.stringify(rendu)).not.toContain(collegue.membreId);
  });

  it("console : bornée à la fiche et à 50 lignes, du plus récent au plus ancien, auteurs nommés", async () => {
    const [f, voisine] = [await fiche(), await fiche()];
    const m = await invite(f);
    await invite(voisine);
    await entrerParLien(m.lien);
    await demander(m.email);
    // Un compte qui n'existe plus.
    await prisma.espaceClientJournal.create({
      data: {
        clientId: f,
        action: "acces_coupes",
        acteurType: "console",
        acteurId: randomUUID(),
        creeLe: new Date(Date.now() + 60_000),
      },
    });
    const vues = await lireJournalDeLaFiche(f);
    expect(vues).toHaveLength(6);
    expect(vues[0]).toMatchObject({
      action: "Tous les accès coupés",
      personne: null,
      precision: null,
      auteur: "compte supprimé",
    });
    const dates = vues.map((v) => v.le.getTime());
    expect([...dates].sort((x, y) => y - x)).toEqual(dates);
    const dire = (action: string) => vues.filter((v) => v.action === action);
    expect(dire("Accès donné")).toMatchObject([
      { personne: "Camille Dupré", precision: "Responsable", auteur: "Équipe Essai" },
    ]);
    expect(dire("Connexion")).toMatchObject([{ auteur: "Camille Dupré" }]);
    expect(dire("Nouveau lien demandé")).toMatchObject([{ auteur: "depuis la page de connexion" }]);
    expect(
      dire("Lien créé pour l'envoi")
        .map((v) => v.auteur)
        .sort(),
    ).toEqual(["automatique", "Équipe Essai"].sort());

    await prisma.espaceClientJournal.createMany({
      data: Array.from({ length: 60 }, () => ({
        clientId: f,
        membreId: m.membreId,
        action: "connexion",
        acteurType: "membre",
        acteurId: m.membreId,
      })),
    });
    expect(await lireJournalDeLaFiche(f)).toHaveLength(50);
  });
});
