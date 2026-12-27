/**
 * Espace client (ADR 0086, lot L10-b) : les quatre gestes du Responsable, contre un vrai Postgres migré.
 * Seuls sont doublés la file d'e-mails, le compteur de débit, et le journal pour commander sa panne. Sans
 * `DATABASE_URL`, il ÉCHOUE. Les titres citent les règles C1 à C9 du plan.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type * as JournalReel from "../../../src/server/espace-client/acces/journal";

vi.mock("server-only", () => ({}));
const d = vi.hoisted(() => ({
  envois: [] as Array<{ a: string; lien: string }>,
  file: vi.fn(),
  limite: vi.fn(),
  /** Joué juste avant chaque trace, dans la transaction de l'acte. */
  avantTrace: null as ((action: string) => Promise<void>) | null,
}));
vi.mock("@/lib/rate-limit", async (o) => ({
  ...(await o<typeof import("@/lib/rate-limit")>()),
  checkRateLimit: d.limite,
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: d.file }));
vi.mock("../../../src/server/espace-client/acces/journal", async (o) => {
  const reel = await o<typeof JournalReel>();
  return {
    ...reel,
    tracerAcces: async (...a: Parameters<typeof reel.tracerAcces>) => {
      await d.avantTrace?.(a[1].action);
      return reel.tracerAcces(...a);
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

const { prisma } = await import("../../../src/lib/prisma");
const { hashEmailForLookup } = await import("../../../src/lib/security/email-hash");
const { hacherToken } = await import("../../../src/server/qualiopi/tokens/hacher-token");
const { inviterMembre } = await import("../../../src/server/espace-client/acces/inviter");
const { entrerParLien } = await import("../../../src/server/espace-client/acces/entrer");
const { lireSession } = await import("../../../src/server/espace-client/acces/session");
const { lireEspaceDeLaFiche, lireJournalDeLaFiche } =
  await import("../../../src/server/espace-client/acces/console");
const { CLE_ESPACE_CLIENT } = await import("../../../src/server/espace-client/interrupteur");
const { confirmerListe, empreinteDeLaListe, inviterCollegue, renvoyerInvitation, retirerCollegue } =
  await import("../../../src/server/espace-client/acces/responsable");

// ── Le décor ─────────────────────────────────────────────────────────────────

const MARQUE = `ec-responsable-${Date.now()}`;
const JOUR_MS = 86_400_000;
const crees: string[] = [];
const marques: string[] = [];
let reglageDAvant: { value: unknown } | null = null;
const empreinte = (email: string) => hashEmailForLookup(email) as string;
const nouvelleAdresse = () => `p-${randomUUID()}@exemple.invalid`;

async function fiche(): Promise<string> {
  const c = await prisma.client.create({
    data: {
      numero: `T-${randomUUID().slice(0, 20)}`,
      type: "entreprise",
      raisonSociale: `${MARQUE} ${crees.length}`,
    },
    select: { id: true },
  });
  crees.push(c.id);
  return c.id;
}

async function personne(clientId: string, nom = "Camille Dupré", ...emails: string[]) {
  const adresses = emails.length > 0 ? emails : [nouvelleAdresse()];
  const c = await prisma.clientContact.create({
    data: {
      clientId,
      nom,
      origine: "saisie",
      adresses: {
        create: adresses.map((email) => ({
          email,
          emailHash: empreinte(email),
          nature: "pro" as const,
        })),
      },
    },
    select: { id: true },
  });
  return { contactId: c.id, email: adresses[0] as string };
}

/** Un membre invité par la console. */
async function membre(clientId: string, role = "responsable", ...emails: string[]) {
  const p = await personne(clientId, "Camille Dupré", ...emails);
  const r = await inviterMembre({ clientId, ...p, role: role as never, invitePar: randomUUID() });
  if (!r.ok) throw new Error(`invitation refusée : ${r.refus}`);
  return { ...p, id: r.membreId, lien: dernierLien() };
}
const dernierLien = () => d.envois.at(-1)?.lien as string;

async function entrer(lien: string): Promise<string> {
  const jeton = await entrerParLien(lien);
  if (jeton === null) throw new Error("entrée refusée");
  return jeton;
}
async function connecte(clientId: string, role = "responsable") {
  const m = await membre(clientId, role);
  return { ...m, jeton: await entrer(m.lien) };
}

const saisie = (plus: Record<string, unknown> = {}) => ({
  prenom: "Alix",
  nom: "Martin",
  email: nouvelleAdresse(),
  role: "lecteur",
  ...plus,
});

/** Tout ce qu'un geste pourrait écrire sur une fiche. */
async function etat(clientId: string) {
  const [contacts, adresses, membres, liens, journal] = await Promise.all([
    prisma.clientContact.count({ where: { clientId } }),
    prisma.clientContactAdresse.count({ where: { contact: { clientId } } }),
    prisma.espaceClientMembre.findMany({
      where: { clientId },
      orderBy: { id: "asc" },
      select: { id: true, role: true, emailHash: true, retireLe: true, listeConfirmeeLe: true },
    }),
    prisma.espaceClientLien.count({ where: { membre: { clientId } } }),
    prisma.espaceClientJournal.count({ where: { clientId } }),
  ]);
  return { contacts, adresses, membres, liens, journal };
}
/** Le geste est refusé, n'écrit rien et n'envoie rien. */
async function refuseSansTrace(clientId: string, refus: string, geste: () => Promise<unknown>) {
  const avant = await etat(clientId);
  const envois = d.envois.length;
  expect(await geste()).toEqual({ ok: false, refus });
  expect(await etat(clientId)).toEqual(avant);
  expect(d.envois).toHaveLength(envois);
}

const vivants = (clientId: string, role?: string) =>
  prisma.espaceClientMembre.findMany({
    where: { clientId, retireLe: null, ...(role ? { role } : {}) },
    select: { id: true, role: true },
  });

const attendreDesVerrous = (n: number) =>
  vi.waitFor(async () => {
    const [r] = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    expect(Number(r?.n)).toBeGreaterThanOrEqual(n);
  });

/** Tous les gestes ont passé leur première lecture et attendent la fiche ; `pendant`, puis on les libère. */
async function auMemeInstant<T>(
  clientId: string,
  gestes: ReadonlyArray<() => Promise<T>>,
  pendant?: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<unknown>,
): Promise<T[]> {
  let lances: Promise<T>[] = [];
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM clients WHERE id = ${clientId}::uuid FOR UPDATE`;
    lances = gestes.map((g) => g());
    await attendreDesVerrous(gestes.length);
    await pendant?.(tx);
  });
  return Promise.all(lances);
}

const tracer = (clientId: string, n: number, plus: Record<string, unknown> = {}) =>
  prisma.espaceClientJournal.createMany({
    data: Array.from({ length: n }, () => ({
      clientId,
      membreId: randomUUID(),
      action: "lien_envoye",
      acteurType: "membre",
      acteurId: randomUUID(),
      ...plus,
    })),
  });

const demanderEffacement = async (email: string) => {
  marques.push(empreinte(email));
  await prisma.emailOpposition.create({
    data: { emailHash: empreinte(email), effacementDemandeLe: new Date() } as never,
  });
};

const PERMIS = { allowed: true, count: 1, remaining: 1, resetAt: 0, panne: false };
const journalServeur = vi.spyOn(console, "warn").mockImplementation(() => undefined);
const causes = () => journalServeur.mock.calls.map((a) => String(a[0])).join("\n");

beforeAll(async () => {
  reglageDAvant = await prisma.setting.findUnique({
    where: { key: CLE_ESPACE_CLIENT },
    select: { value: true },
  });
  const value = { etat: "ouvert" };
  await prisma.setting.upsert({
    where: { key: CLE_ESPACE_CLIENT },
    create: { key: CLE_ESPACE_CLIENT, value },
    update: { value },
  });
});

beforeEach(() => {
  d.envois.length = 0;
  d.avantTrace = null;
  journalServeur.mockClear();
  d.limite.mockReset().mockResolvedValue(PERMIS);
  d.file.mockReset().mockImplementation(async (_g, a, _l, charge) => {
    d.envois.push({ a, lien: String(charge["lienEspaceClient"]).split("/").at(-1) as string });
    return { enqueued: true };
  });
});

afterAll(async () => {
  try {
    verifierBaseJetable();
    const membres = { membre: { clientId: { in: crees } } };
    await prisma.espaceClientLien.deleteMany({ where: membres });
    await prisma.espaceClientSession.deleteMany({ where: membres });
    await prisma.espaceClientMembre.deleteMany({ where: { clientId: { in: crees } } });
    await prisma.clientContact.deleteMany({ where: { clientId: { in: crees } } });
    await prisma.client.deleteMany({ where: { id: { in: crees } } });
    await prisma.emailOpposition.deleteMany({ where: { emailHash: { in: marques } } });
    await prisma.setting.deleteMany({ where: { key: CLE_ESPACE_CLIENT } });
    if (reglageDAvant) {
      await prisma.setting.create({
        data: { key: CLE_ESPACE_CLIENT, value: reglageDAvant.value as never },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

/** Les quatre gestes, sur une cible valable : seul le droit peut les arrêter. */
async function quatreGestes(clientId: string, jeton: unknown, cible: string) {
  const vue = empreinteDeLaListe(await vivants(clientId));
  return [
    () => inviterCollegue(jeton, saisie()),
    () => renvoyerInvitation(jeton, { membreId: cible }),
    () => retirerCollegue(jeton, { membreId: cible }),
    () => confirmerListe(jeton, { vue }),
  ];
}

// ── Qui a le droit ───────────────────────────────────────────────────────────

describe("le droit, relu à chaque geste", () => {
  it.each(["facturation", "formation_rh", "lecteur"])("%s : aucun des 4 gestes", async (role) => {
    const f = await fiche();
    const cible = await membre(f);
    const autre = await connecte(f, role);
    for (const geste of await quatreGestes(f, autre.jeton, cible.id)) {
      await refuseSansTrace(f, "non_autorise", geste);
    }
    // Un autre rôle n'use pas les essais de l'entreprise.
    expect(d.limite).not.toHaveBeenCalled();
  });

  it("C4 : jeton sans forme ou inconnu, session inactive depuis 8 jours", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const cible = await membre(f, "lecteur");
    const ilYA8Jours = new Date(Date.now() - 8 * JOUR_MS);
    await prisma.espaceClientSession.updateMany({
      where: { tokenHash: hacherToken(r.jeton) },
      data: { creeLe: ilYA8Jours, lastUsedAt: ilYA8Jours },
    });
    for (const jeton of [undefined, "court", "a".repeat(43), r.jeton]) {
      for (const geste of await quatreGestes(f, jeton, cible.id)) {
        await refuseSansTrace(f, "non_autorise", geste);
      }
    }
  });

  it("C4 : session vieillie, session révoquée ou rôle abaissé PENDANT l'attente du verrou", async () => {
    const f = await fiche();
    await connecte(f);
    const cible = await membre(f, "lecteur");
    const changements = [
      (id: string) => ({ session: { lastUsedAt: new Date(Date.now() - 8 * JOUR_MS) }, id }),
      (id: string) => ({ session: { revokedAt: new Date() }, id }),
      (id: string) => ({ role: "lecteur", id }),
    ];
    for (const changement of changements) {
      const r = await connecte(f);
      const { session, role } = { session: null, role: null, ...changement(r.id) };
      const gestes = await quatreGestes(f, r.jeton, cible.id);
      const avant = await etat(f);
      const rendus = await auMemeInstant<unknown>(f, gestes, async (tx) => {
        const where = { membreId: r.id };
        if (session) await tx.espaceClientSession.updateMany({ where, data: session });
        if (role) await tx.espaceClientMembre.update({ where: { id: r.id }, data: { role } });
      });
      expect(rendus).toEqual(Array(4).fill({ ok: false, refus: "non_autorise" }));
      const apres = await etat(f);
      expect({ ...apres, membres: null }).toEqual({ ...avant, membres: null });
      expect(apres.membres.filter((m) => m.retireLe !== null)).toEqual([]);
    }
  });

  it("le membre d'une autre fiche, un inconnu, un identifiant illisible : la même réponse", async () => {
    const [f, voisine] = [await fiche(), await fiche()];
    const r = await connecte(f);
    await membre(voisine);
    const ailleurs = await membre(voisine, "lecteur");
    const avant = await etat(voisine);
    for (const membreId of [ailleurs.id, randomUUID(), "x' OR 1=1", undefined]) {
      await refuseSansTrace(f, "introuvable", () => retirerCollegue(r.jeton, { membreId }));
      await refuseSansTrace(f, "introuvable", () => renvoyerInvitation(r.jeton, { membreId }));
    }
    expect(await etat(voisine)).toEqual(avant);
  });
});

// ── Inviter ──────────────────────────────────────────────────────────────────

describe("inviter un collègue", () => {
  it("crée la personne et l'accès, envoie, et trace au nom du Responsable", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const s = saisie({ prenom: " Zoé-Anne ", nom: "d’Été", role: "facturation" });
    const rendu = await inviterCollegue(r.jeton, { ...s, email: ` ${s.email.toUpperCase()} ` });
    if (!rendu.ok) throw new Error(rendu.refus);
    const m = await prisma.espaceClientMembre.findUniqueOrThrow({
      where: { id: rendu.membreId },
      include: { contact: { include: { adresses: true } } },
    });
    expect(m).toMatchObject({ clientId: f, role: "facturation", invitePar: r.id, retireLe: null });
    expect(m.contact).toMatchObject({
      nom: "Zoé-Anne d’Été",
      prenom: "Zoé-Anne",
      nomFamille: "d’Été",
      estContactFacturation: false,
      adresses: [{ email: s.email }],
    });
    expect(d.envois.at(-1)?.a).toBe(s.email);
    const traces = await prisma.espaceClientJournal.findMany({
      where: { membreId: m.id },
      select: { action: true, acteurType: true, acteurId: true },
    });
    const acteur = { acteurType: "membre", acteurId: r.id };
    expect(traces).toHaveLength(2);
    expect(traces).toEqual(
      expect.arrayContaining([
        { action: "membre_invite", ...acteur },
        { action: "lien_envoye", ...acteur },
      ]),
    );
    expect(await lireSession(await entrer(dernierLien()))).toMatchObject({ role: "facturation" });
  });

  it.each([
    [{ prenom: "" }, "prenom"],
    [{ prenom: "a".repeat(81) }, "prenom"],
    [{ prenom: "https://piege" }, "prenom"],
    [{ prenom: "piege.fr" }, "prenom"],
    [{ prenom: "Alix\nMartin" }, "prenom"],
    [{ nom: "alix@exemple" }, "nom"],
    [{ nom: "Martin2" }, "nom"],
    [{ nom: "\u202eMartin" }, "nom"],
    [{ nom: undefined }, "nom"],
    [{ email: "pas une adresse" }, "email"],
    [{ role: "administrateur" }, "role"],
  ])("saisie refusée : %j", async (plus, champ) => {
    expect(await inviterCollegue("sans importance", saisie(plus))).toEqual({
      ok: false,
      refus: "saisie_invalide",
      champs: [champ],
    });
  });

  it("boîte partagée : refusée pour un Responsable, admise pour un autre rôle", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const email = `compta@${randomUUID()}.invalid`;
    await refuseSansTrace(f, "boite_partagee", () =>
      inviterCollegue(r.jeton, saisie({ email, role: "responsable" })),
    );
    expect(await inviterCollegue(r.jeton, saisie({ email }))).toMatchObject({ ok: true });
  });

  it("double envoi simultané : 1 personne, 1 accès, 1 e-mail", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const avant = await etat(f);
    const s = saisie();
    d.envois.length = 0;
    const deux = [() => inviterCollegue(r.jeton, s), () => inviterCollegue(r.jeton, s)];
    const rendus = await auMemeInstant(f, deux);
    expect(rendus.filter((x) => x.ok)).toHaveLength(1);
    expect(rendus).toContainEqual({ ok: false, refus: "deja_membre" });
    const apres = await etat(f);
    expect(apres.contacts).toBe(avant.contacts + 1);
    expect(apres.membres).toHaveLength(avant.membres.length + 1);
    expect(d.envois).toHaveLength(1);
  });

  it("journal en panne après la création : tout est annulé, aucun e-mail ne part", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const avant = await etat(f);
    const envois = d.envois.length;
    d.avantTrace = async (action) => {
      if (action === "lien_envoye") throw new Error("panne du journal");
    };
    await expect(inviterCollegue(r.jeton, saisie())).rejects.toThrow("panne du journal");
    expect(await etat(f)).toEqual(avant);
    expect(d.envois).toHaveLength(envois);
  });

  it("e-mail non parti : l'accès reste, le lien est éteint, le message est neutre", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
    d.file.mockResolvedValue({ enqueued: false });
    const s = saisie();
    expect(await inviterCollegue(r.jeton, s)).toEqual({ ok: false, refus: "envoi_impossible" });
    const m = await prisma.espaceClientMembre.findFirstOrThrow({
      where: { clientId: f, emailHash: empreinte(s.email) },
      include: { liens: true },
    });
    expect(m.retireLe).toBeNull();
    expect(m.liens).toMatchObject([{ revokedAt: expect.any(Date) }]);
    expect(JSON.stringify(erreurs.mock.calls)).not.toContain(s.email);
    erreurs.mockRestore();
  });

  it("personne retirée puis réinvitée : nouvelle ligne, l'ancienne intacte, l'ancienne session fermée", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const s = saisie();
    const premier = await inviterCollegue(r.jeton, s);
    if (!premier.ok) throw new Error(premier.refus);
    const ancienne = await entrer(dernierLien());
    expect(await retirerCollegue(r.jeton, { membreId: premier.membreId })).toMatchObject({
      ok: true,
    });
    const lire = () =>
      prisma.espaceClientMembre.findUniqueOrThrow({ where: { id: premier.membreId } });
    const avant = await lire();
    const second = await inviterCollegue(r.jeton, s);
    if (!second.ok) throw new Error(second.refus);
    expect(second.membreId).not.toBe(premier.membreId);
    expect(await lire()).toEqual(avant);
    expect(await lireSession(ancienne)).toBeNull();
  });

  it("une adresse connue d'une AUTRE entreprise : invitation normale, l'autre fiche inchangée", async () => {
    const [f, voisine] = [await fiche(), await fiche()];
    const r = await connecte(f);
    const la = await membre(voisine);
    const avant = await etat(voisine);
    expect(await inviterCollegue(r.jeton, saisie({ email: la.email }))).toMatchObject({ ok: true });
    expect(await etat(voisine)).toEqual(avant);
    expect(causes()).toBe("");
  });
});

// ── C3 : la personne trouvée par son adresse ─────────────────────────────────

describe("C3 : la personne trouvée par son adresse", () => {
  it("même nom à la casse, aux accents et à l'ordre près : reprise, sans changer son nom", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const p = await personne(f, "MARTIN Élodie");
    const rendu = await inviterCollegue(
      r.jeton,
      saisie({ prenom: "Elodie", nom: "Martin", email: p.email }),
    );
    expect(rendu).toMatchObject({ ok: true });
    const c = await prisma.clientContact.findUniqueOrThrow({
      where: { id: p.contactId },
      include: { espaceClientMembres: true },
    });
    expect(c.nom).toBe("MARTIN Élodie");
    expect(c.espaceClientMembres).toHaveLength(1);
  });

  it.each(["Dominique Petit", "Nom à compléter"])(
    "compta@ enregistrée au nom de « %s » : message neutre, cause au journal seulement",
    async (nom) => {
      const f = await fiche();
      const r = await connecte(f);
      const email = `compta@${randomUUID()}.invalid`;
      await personne(f, nom, email);
      await refuseSansTrace(f, "envoi_impossible", () =>
        inviterCollegue(r.jeton, saisie({ email })),
      );
      expect(causes()).toContain("autre nom");
      for (const secret of [email, nom, "Alix", "Martin"]) expect(causes()).not.toContain(secret);
    },
  );

  it("une personne partie et une active à la même adresse : l'active, même plus récente", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const partie = await personne(f, "Dominique Petit");
    const parti = { statut: "parti", partiLe: new Date("2026-01-01") } as const;
    await prisma.clientContact.update({ where: { id: partie.contactId }, data: parti });
    const active = await personne(f, "Alix Martin", partie.email);
    const rendu = await inviterCollegue(r.jeton, saisie({ email: partie.email }));
    if (!rendu.ok) throw new Error(rendu.refus);
    const m = await prisma.espaceClientMembre.findUniqueOrThrow({ where: { id: rendu.membreId } });
    expect(m.contactId).toBe(active.contactId);
  });

  it("deux personnes actives à la même adresse : toujours la plus ancienne", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const recente = await personne(f, "Alix Martin");
    const ancienne = await personne(f, "Alix Martin", recente.email);
    await prisma.clientContact.update({
      where: { id: ancienne.contactId },
      data: { createdAt: new Date("2026-01-01") },
    });
    const rendu = await inviterCollegue(r.jeton, saisie({ email: recente.email }));
    if (!rendu.ok) throw new Error(rendu.refus);
    const m = await prisma.espaceClientMembre.findUniqueOrThrow({ where: { id: rendu.membreId } });
    expect(m.contactId).toBe(ancienne.contactId);
  });

  it("seulement une personne partie : message neutre, aucune personne créée", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const p = await personne(f, "Alix Martin");
    await prisma.clientContact.update({
      where: { id: p.contactId },
      data: { statut: "parti", partiLe: new Date("2026-01-01") },
    });
    await refuseSansTrace(f, "envoi_impossible", () =>
      inviterCollegue(r.jeton, saisie({ email: p.email })),
    );
    expect(causes()).toContain("personne partie");
  });
});

// ── C5, C8 : ce que la réponse dit ───────────────────────────────────────────

describe("les refus neutres", () => {
  it("C5 : déjà membre, dit pour l'adresse invitée ; neutre pour une autre des siennes", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const seconde = nouvelleAdresse();
    const m = await membre(f, "lecteur", nouvelleAdresse(), seconde);
    const nomme = { prenom: "Camille", nom: "Dupré" };
    await refuseSansTrace(f, "deja_membre", () =>
      inviterCollegue(r.jeton, saisie({ ...nomme, email: m.email })),
    );
    await refuseSansTrace(f, "envoi_impossible", () =>
      inviterCollegue(r.jeton, saisie({ ...nomme, email: seconde })),
    );
  });

  it("effacement demandé AVANT, adresse inconnue de la fiche : 0 personne, 0 accès, 0 trace", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const s = saisie();
    await demanderEffacement(s.email);
    await refuseSansTrace(f, "envoi_impossible", () => inviterCollegue(r.jeton, s));
    expect(causes()).toContain("effacement_demande");
  });

  it("effacement demandé PENDANT l'invitation : l'accès est refermé, rien ne part", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const s = saisie();
    const envois = d.envois.length;
    // Hors de la transaction de l'invitation, qui a déjà lu l'absence de marque.
    d.avantTrace = async (action) => {
      if (action === "lien_envoye") await demanderEffacement(s.email);
    };
    expect(await inviterCollegue(r.jeton, s)).toEqual({ ok: false, refus: "envoi_impossible" });
    const m = await prisma.espaceClientMembre.findFirstOrThrow({
      where: { clientId: f, emailHash: empreinte(s.email) },
      include: { liens: { where: { revokedAt: null } } },
    });
    expect(m).toMatchObject({ retireMotif: "effacement", liens: [] });
    expect(d.envois).toHaveLength(envois);
  });

  it("plafond par personne (3 liens par heure) : neutre, même après des retraits", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const s = saisie();
    for (let i = 0; i < 3; i++) {
      const x = await inviterCollegue(r.jeton, s);
      if (!x.ok) throw new Error(x.refus);
      await retirerCollegue(r.jeton, { membreId: x.membreId });
    }
    await refuseSansTrace(f, "envoi_impossible", () => inviterCollegue(r.jeton, s));
    expect(causes()).toContain("trop_de_liens");
  });
});

// ── C1, C6 : les limites par fiche ───────────────────────────────────────────

describe("C1 : 10 envois par fiche et par 24 h", () => {
  it("A invite B comme Responsable et use les 10 envois : B n'en obtient aucun", async () => {
    const f = await fiche();
    const a = await connecte(f);
    expect(await inviterCollegue(a.jeton, saisie({ role: "responsable" }))).toMatchObject({
      ok: true,
    });
    const b = await entrer(dernierLien());
    const invites: string[] = [];
    for (let i = 0; i < 9; i++) {
      const x = await inviterCollegue(a.jeton, saisie());
      if (!x.ok) throw new Error(`envoi ${i + 2} : ${x.refus}`);
      invites.push(x.membreId);
    }
    await refuseSansTrace(f, "quota_atteint", () => inviterCollegue(b, saisie()));
    // Le renvoi partage le plafond, et un retrait ne le remet pas à zéro.
    await prisma.espaceClientLien.updateMany({
      where: { membreId: invites[0] as string },
      data: { creeLe: new Date(Date.now() - 120_000) },
    });
    const membreId = invites[0] as string;
    await refuseSansTrace(f, "quota_atteint", () => renvoyerInvitation(b, { membreId }));
    expect(await retirerCollegue(b, { membreId })).toMatchObject({ ok: true });
    await refuseSansTrace(f, "quota_atteint", () => inviterCollegue(b, saisie()));
  });

  it("ne comptent pas : plus de 24 h, la console, les demandes de lien, une autre fiche", async () => {
    const [f, voisine] = [await fiche(), await fiche()];
    const r = await connecte(f);
    await tracer(f, 10, { creeLe: new Date(Date.now() - JOUR_MS - 60_000) });
    await tracer(f, 10, { acteurType: "console" });
    await tracer(f, 10, { acteurType: "systeme", acteurId: null });
    await tracer(voisine, 10);
    expect(await inviterCollegue(r.jeton, saisie())).toMatchObject({ ok: true });
  });

  it("deux invitations simultanées au 10e envoi : une seule passe, l'autre ne laisse rien", async () => {
    const f = await fiche();
    const [a, b] = [await connecte(f), await connecte(f)];
    await tracer(f, 9);
    const avant = await etat(f);
    d.envois.length = 0;
    const rendus = await auMemeInstant(f, [
      () => inviterCollegue(a.jeton, saisie()),
      () => inviterCollegue(b.jeton, saisie()),
    ]);
    expect(rendus.filter((x) => x.ok)).toHaveLength(1);
    expect(rendus).toContainEqual({ ok: false, refus: "quota_atteint" });
    const apres = await etat(f);
    expect(apres.contacts).toBe(avant.contacts + 1);
    expect(apres.membres).toHaveLength(avant.membres.length + 1);
    expect(apres.journal).toBe(avant.journal + 2);
    expect(d.envois).toHaveLength(1);
  });
});

describe("C6 : 30 essais par fiche et par jour", () => {
  it("compteur par fiche, refus compris ; dépassé ou en panne, rien ne s'envoie", async () => {
    const f = await fiche();
    const [a, b] = [await connecte(f), await connecte(f)];
    const cible = await membre(f, "lecteur");
    await personne(f, "Dominique Petit", "autre@exemple.invalid");
    await inviterCollegue(a.jeton, saisie({ email: "autre@exemple.invalid" }));
    await renvoyerInvitation(b.jeton, { membreId: randomUUID() });
    expect(d.limite).toHaveBeenCalledTimes(2);
    const [premier, second] = d.limite.mock.calls;
    expect(premier).toEqual([
      expect.stringContaining(f),
      { limit: 30, windowSec: 86_400, surPanne: "refuser" },
    ]);
    expect(second).toEqual(premier);

    for (const panne of [false, true]) {
      d.limite.mockResolvedValue({ ...PERMIS, allowed: false, panne });
      const [inviter, renvoyer] = await quatreGestes(f, a.jeton, cible.id);
      await refuseSansTrace(f, "trop_d_essais", inviter as () => Promise<unknown>);
      await refuseSansTrace(f, "trop_d_essais", renvoyer as () => Promise<unknown>);
    }
    // Couper un accès reste possible.
    expect(await retirerCollegue(a.jeton, { membreId: cible.id })).toMatchObject({ ok: true });
  });
});

// ── C7 : renvoyer ────────────────────────────────────────────────────────────

describe("C7 : renvoyer une invitation", () => {
  it("double clic : un seul envoi, puis « déjà envoyé » ; au plafond, neutre", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const m = await membre(f, "lecteur");
    const renvoyer = () => renvoyerInvitation(r.jeton, { membreId: m.id });
    await refuseSansTrace(f, "deja_envoye", renvoyer);
    const vieillir = () =>
      prisma.espaceClientLien.updateMany({
        where: { membreId: m.id },
        data: { creeLe: new Date(Date.now() - 120_000) },
      });
    await vieillir();
    d.envois.length = 0;
    const rendus = await auMemeInstant(f, [renvoyer, renvoyer]);
    expect(rendus).toContainEqual({ ok: true, membreId: m.id });
    expect(rendus).toContainEqual({ ok: false, refus: "deja_envoye" });
    expect(d.envois.map((e) => e.a)).toEqual([m.email]);
    await vieillir();
    expect(await renvoyer()).toMatchObject({ ok: true });
    await vieillir();
    await refuseSansTrace(f, "envoi_impossible", renvoyer);
  });

  it("une personne déjà entrée, ou retirée, ne reçoit rien", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const venue = await connecte(f, "lecteur");
    await refuseSansTrace(f, "deja_connecte", () =>
      renvoyerInvitation(r.jeton, { membreId: venue.id }),
    );
    await retirerCollegue(r.jeton, { membreId: venue.id });
    await refuseSansTrace(f, "introuvable", () =>
      renvoyerInvitation(r.jeton, { membreId: venue.id }),
    );
  });
});

// ── C2, C9 : retirer ─────────────────────────────────────────────────────────

describe("retirer", () => {
  it("la session du collègue tombe aussitôt ; la trace porte le Responsable", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const m = await connecte(f, "lecteur");
    expect(await retirerCollegue(r.jeton, { membreId: m.id })).toEqual({
      ok: true,
      soiMeme: false,
    });
    expect(await lireSession(m.jeton)).toBeNull();
    expect(
      await prisma.espaceClientJournal.findMany({
        where: { membreId: m.id, action: "membre_retire" },
        select: { acteurType: true, acteurId: true, motif: true },
      }),
    ).toEqual([{ acteurType: "membre", acteurId: r.id, motif: "retrait" }]);
    await refuseSansTrace(f, "introuvable", () => retirerCollegue(r.jeton, { membreId: m.id }));
  });

  it("C2 : partir exige un autre Responsable DÉJÀ venu, même en changeant la casse", async () => {
    const f = await fiche();
    const a = await connecte(f);
    await connecte(f, "lecteur");
    const partir = (membreId = a.id) => retirerCollegue(a.jeton, { membreId });
    await refuseSansTrace(f, "dernier_responsable", partir);
    const b = await membre(f);
    await refuseSansTrace(f, "dernier_responsable", partir);
    await refuseSansTrace(f, "dernier_responsable", () => partir(a.id.toUpperCase()));
    await entrer(b.lien);
    expect(await partir()).toEqual({ ok: true, soiMeme: true });
    expect(await lireSession(a.jeton)).toBeNull();
  });

  it("deux Responsables se retirent MUTUELLEMENT au même instant : un seul réussit", async () => {
    const f = await fiche();
    const [a, b] = [await connecte(f), await connecte(f)];
    const rendus = await auMemeInstant(f, [
      () => retirerCollegue(a.jeton, { membreId: b.id }),
      () => retirerCollegue(b.jeton, { membreId: a.id }),
    ]);
    expect(rendus).toContainEqual({ ok: true, soiMeme: false });
    expect(rendus).toContainEqual({ ok: false, refus: "non_autorise" });
    expect(await vivants(f, "responsable")).toHaveLength(1);
  });

  it("deux Responsables partent au même instant : un seul sort", async () => {
    const f = await fiche();
    const [a, b] = [await connecte(f), await connecte(f)];
    const rendus = await auMemeInstant(f, [
      () => retirerCollegue(a.jeton, { membreId: a.id }),
      () => retirerCollegue(b.jeton, { membreId: b.id }),
    ]);
    expect(rendus).toContainEqual({ ok: true, soiMeme: true });
    expect(rendus).toContainEqual({ ok: false, refus: "dernier_responsable" });
    expect(await vivants(f, "responsable")).toHaveLength(1);
  });

  it("C9 : la console signale un Responsable retiré par un membre, même après 50 autres gestes", async () => {
    const f = await fiche();
    const [a, b, c] = [await connecte(f), await connecte(f), await connecte(f)];
    const lecteur = await membre(f, "lecteur");
    await retirerCollegue(b.jeton, { membreId: a.id });
    await retirerCollegue(b.jeton, { membreId: lecteur.id });
    await retirerCollegue(c.jeton, { membreId: c.id });
    // Des retraits de lecteurs en série ne chassent pas la ligne à signaler.
    await tracer(f, 25, {
      action: "membre_retire",
      motif: "retrait",
      membreId: lecteur.id,
      acteurId: b.id,
      creeLe: new Date(Date.now() + 30_000),
    });
    await tracer(f, 60, { acteurType: "console", creeLe: new Date(Date.now() + 60_000) });
    const signalees = (await lireJournalDeLaFiche(f)).filter((l) => l.aSignaler);
    expect(signalees).toMatchObject([
      {
        action: "Accès fermé",
        precision: "Accès retiré par un Responsable de l'entreprise",
        personne: "Camille Dupré",
        auteur: "Camille Dupré",
      },
    ]);
    const motifs = new Map((await lireEspaceDeLaFiche(f)).retires.map((x) => [x.id, x.motif]));
    expect(motifs.get(a.id)).toBe("Accès retiré par un Responsable de l'entreprise");
    expect(motifs.get(c.id)).toBe("A quitté l'espace client");
  });
});

// ── La revue de la liste ─────────────────────────────────────────────────────

describe("confirmer la liste", () => {
  it("date la ligne du Responsable ; une liste changée depuis l'affichage est refusée", async () => {
    const f = await fiche();
    const r = await connecte(f);
    const m = await membre(f, "lecteur");
    const vue = empreinteDeLaListe(await vivants(f));
    expect(empreinteDeLaListe([...(await vivants(f))].reverse())).toBe(vue);
    expect(await confirmerListe(r.jeton, { vue })).toEqual({ ok: true });
    const dates = await prisma.espaceClientMembre.findMany({
      where: { clientId: f, listeConfirmeeLe: { not: null } },
      select: { id: true },
    });
    expect(dates).toEqual([{ id: r.id }]);

    await prisma.espaceClientMembre.update({ where: { id: m.id }, data: { role: "facturation" } });
    for (const perimee of [vue, undefined, ""]) {
      await refuseSansTrace(f, "liste_changee", () => confirmerListe(r.jeton, { vue: perimee }));
    }
  });
});
