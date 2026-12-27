/**
 * Espace client (ADR 0086, lot L5) : les gestes de la console et les deux rapports, contre un vrai
 * Postgres migré et par les VRAIES actions serveur. Seuls sont doublés la session de la console, la
 * redirection et la file d'e-mails (le lien envoyé s'y lit). Sans `DATABASE_URL`, il ÉCHOUE.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const d = vi.hoisted(() => ({
  role: "admin" as string | null,
  /** L'administrateur connecté. */
  acteur: "00000000-0000-4000-8000-000000000005",
  file: vi.fn(),
  envois: [] as Array<{ gabarit: string; a: string; charge: Record<string, unknown> }>,
}));
const ADMIN = "00000000-0000-4000-8000-000000000005";
vi.mock("@/auth", () => ({
  auth: async () => (d.role === null ? null : { user: { id: d.acteur, role: d.role } }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("REDIRECT"), { url });
  },
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: d.file }));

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
// Retirer une adresse relit les traces d'effacement, chiffrées : la clé d'essai commune à ce dossier.
process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);

const { prisma } = await import("../../../src/lib/prisma");
const { hashEmailForLookup } = await import("../../../src/lib/security/email-hash");
const { inviterMembre } = await import("../../../src/server/espace-client/acces/inviter");
const { entrerParLien } = await import("../../../src/server/espace-client/acces/entrer");
const { lireSession } = await import("../../../src/server/espace-client/acces/session");
const { lireEspaceDeLaFiche } = await import("../../../src/server/espace-client/acces/console");
const { CLE_ESPACE_CLIENT } = await import("../../../src/server/espace-client/interrupteur");
const { lireMessageDeRetour } =
  await import("../../../src/features/dossier-client/message-de-retour");
const { lireRapportsEspaceClient } =
  await import("../../../src/server/qualiopi/crm/rapports-espace-client");
const { definirContactFacturation } =
  await import("../../../src/server/qualiopi/crm/contact-facturation");
const { fusionnerFiches } = await import("../../../src/features/dossier-client/fusionner");
const { defaireFusion } = await import("../../../src/features/dossier-client/defaire-fusion");
const { fermerEspaceClientPourEmail } =
  await import("../../../src/features/dossier-client/couper-acces-espace-client");
const A = await import("../../../src/features/dossier-client/fiche/actions-espace-client");

// ── Le décor ─────────────────────────────────────────────────────────────────

const MARQUE = `ec-console-${Date.now()}`;
const crees: string[] = [];
let reglageDAvant: { value: unknown } | null = null;

const reglerEspace = (etat: string) =>
  prisma.setting.upsert({
    where: { key: CLE_ESPACE_CLIENT },
    create: { key: CLE_ESPACE_CLIENT, value: { etat } },
    update: { value: { etat } },
  });

async function fiche(plus: Record<string, unknown> = {}) {
  const c = await prisma.client.create({
    data: {
      numero: `T-${randomUUID().slice(0, 20)}`,
      type: "entreprise",
      raisonSociale: `${MARQUE} ${crees.length}`,
      ...plus,
    } as never,
    select: { id: true, raisonSociale: true },
  });
  crees.push(c.id);
  return c;
}

async function personne(clientId: string, email = `p-${randomUUID()}@exemple.invalid`, plus = {}) {
  const c = await prisma.clientContact.create({
    data: {
      clientId,
      nom: "Camille Dupré",
      prenom: "Camille",
      nomFamille: "Dupré",
      origine: "saisie",
      adresses: {
        create: { email, emailHash: hashEmailForLookup(email) as string, nature: "pro" },
      },
      ...plus,
    },
    select: { id: true, adresses: { select: { id: true } } },
  });
  return { contactId: c.id, adresseId: c.adresses[0]?.id as string, email };
}

const jetonEnvoye = () => String(d.envois.at(-1)?.charge["lienEspaceClient"]).split("/").at(-1);

async function membre(clientId: string, role = "responsable", email?: string) {
  const p = await personne(clientId, email);
  const r = await inviterMembre({
    clientId,
    contactId: p.contactId,
    email: p.email,
    role: role as never,
    invitePar: ADMIN,
  });
  if (!r.ok) throw new Error(`invitation refusée : ${r.refus}`);
  return { ...p, membreId: r.membreId, lien: jetonEnvoye() as string };
}

const connecter = async (lien: string): Promise<string> => {
  const s = await entrerParLien(lien);
  if (s === null) throw new Error("entrée refusée");
  return s;
};
const lire = (id: string) =>
  prisma.espaceClientMembre.findUniqueOrThrow({
    where: { id },
    include: { liens: { orderBy: { creeLe: "asc" } }, sessions: true },
  });
/** Le lien d'invitation n'est plus « tout récent » : renvoyer est de nouveau permis. */
const vieillirLiens = (membreId: string) =>
  prisma.espaceClientLien.updateMany({
    where: { membreId },
    data: { creeLe: new Date(Date.now() - 5 * 60_000) },
  });

type Action = (fd: FormData) => Promise<void>;
/** Joue une action comme le ferait le formulaire ; rend le message scellé et l'adresse de retour. */
async function jouer(action: Action, champs: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(champs)) fd.set(k, v);
  const url = await action(fd).then(
    () => "",
    (e: { url?: string }) => {
      if (e.url === undefined) throw e;
      return e.url;
    },
  );
  const sp = Object.fromEntries(new URL(url, "https://exemple.invalid").searchParams);
  return {
    url,
    message: lireMessageDeRetour(sp, "message"),
    erreur: lireMessageDeRetour(sp, "erreur"),
  };
}

beforeAll(async () => {
  reglageDAvant = await prisma.setting.findUnique({
    where: { key: CLE_ESPACE_CLIENT },
    select: { value: true },
  });
});

beforeEach(async () => {
  d.role = "admin";
  d.acteur = ADMIN;
  d.envois.length = 0;
  d.file.mockReset().mockImplementation(async (gabarit, a, _l, charge) => {
    d.envois.push({ gabarit, a, charge });
    return { enqueued: true };
  });
  await reglerEspace("ouvert");
});

afterAll(async () => {
  try {
    verifierBaseJetable();
    const dans = { clientId: { in: crees } };
    await prisma.$transaction(async (tx) => {
      // Le journal des fusions est en ajout seul : ses déclencheurs se taisent le temps du ménage.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      await tx.clientFusionElement.deleteMany({
        where: { fusion: { absorbantId: { in: crees } } },
      });
      await tx.factureFormation.deleteMany({ where: { numero: { startsWith: MARQUE } } });
      await tx.documentGenere.deleteMany({ where: { numero: { startsWith: MARQUE } } });
      await tx.trainingSession.deleteMany({ where: { numero: { startsWith: MARQUE } } });
      await tx.formation.deleteMany({ where: { slug: { startsWith: MARQUE } } });
      await tx.offreSite.deleteMany({ where: { code: MARQUE } });
      await tx.trainee.deleteMany({ where: { email: { startsWith: MARQUE } } });
      await tx.devis.deleteMany({ where: { numero: { startsWith: MARQUE } } });
      await tx.clientFusion.deleteMany({ where: { absorbantId: { in: crees } } });
      await tx.espaceClientLien.deleteMany({ where: { membre: dans } });
      await tx.espaceClientSession.deleteMany({ where: { membre: dans } });
      await tx.espaceClientMembre.deleteMany({ where: dans });
      await tx.clientContact.deleteMany({ where: dans });
      await tx.client.deleteMany({ where: { id: { in: crees } } });
    });
    await prisma.setting.deleteMany({ where: { key: CLE_ESPACE_CLIENT } });
    if (reglageDAvant) {
      await prisma.setting.create({
        data: { key: CLE_ESPACE_CLIENT, value: reglageDAvant.value as never },
      });
    }
    expect(await prisma.client.count({ where: { id: { in: crees } } })).toBe(0);
  } finally {
    await prisma.$disconnect();
  }
});

// ── Les droits ───────────────────────────────────────────────────────────────

describe("droits : l'action refuse, pas seulement le bouton", () => {
  it.each(["responsable_qualite", "secretaire", "editor", "reader", "inconnu", null])(
    "rôle « %s » : aucun des six gestes n'a d'effet",
    async (role) => {
      const f = await fiche();
      const [chef, autre] = [await membre(f.id), await membre(f.id, "lecteur")];
      const p = await personne(f.id);
      await vieillirLiens(autre.membreId);
      const avant = JSON.stringify([await lire(chef.membreId), await lire(autre.membreId)]);
      d.envois.length = 0;
      d.role = role;
      const base = { clientId: f.id, membreId: autre.membreId };
      const gestes: Array<[Action, Record<string, string>]> = [
        [A.inviterEspaceClientFormAction, { ...base, adresseId: p.adresseId, role: "lecteur" }],
        [A.changerRoleEspaceClientFormAction, { ...base, role: "responsable" }],
        [A.renvoyerLienEspaceClientFormAction, base],
        [A.retirerAccesEspaceClientFormAction, base],
        [A.couperAccesEspaceClientFormAction, { ...base, confirme: "oui" }],
        [
          A.changerAdresseEspaceClientFormAction,
          { ...base, email: "neuf@exemple.invalid", inviter: "oui" },
        ],
      ];
      expect(gestes).toHaveLength(Object.keys(A).length);
      for (const [geste, champs] of gestes) {
        const r = await jouer(geste, champs);
        expect(r.message).toBeNull();
        expect(r.erreur).toMatch(role === null ? /reconnectez-vous/ : /administrateurs/);
      }
      expect(JSON.stringify([await lire(chef.membreId), await lire(autre.membreId)])).toBe(avant);
      expect(await prisma.espaceClientMembre.count({ where: { clientId: f.id } })).toBe(2);
      expect(d.envois).toEqual([]);
    },
  );

  it.each(["admin", "super_admin"])("rôle « %s » : le geste passe", async (role) => {
    d.role = role;
    const f = await fiche();
    const p = await personne(f.id);
    const r = await jouer(A.inviterEspaceClientFormAction, {
      clientId: f.id,
      adresseId: p.adresseId,
      role: "responsable",
    });
    expect(r.erreur).toBeNull();
    expect(r.message).toMatch(/invitation/i);
    expect(r.url).toContain(`/qualiopi/clients/${f.id}?onglet=espace-client`);
    expect(d.envois.map((e) => [e.gabarit, e.a])).toEqual([["espace-client-invitation", p.email]]);
    expect(await prisma.espaceClientMembre.findFirst({ where: { clientId: f.id } })).toMatchObject({
      contactId: p.contactId,
      role: "responsable",
      invitePar: ADMIN,
    });
  });
});

// ── Le cloisonnement ─────────────────────────────────────────────────────────

describe("cloisonnement : un identifiant d'une autre fiche est refusé", () => {
  it("membre d'une autre fiche : les quatre gestes refusent, l'autre fiche est intacte", async () => {
    const [a, b] = [await fiche(), await fiche()];
    await membre(a.id);
    await membre(b.id);
    const chezB = await membre(b.id, "lecteur");
    await vieillirLiens(chezB.membreId);
    const avant = JSON.stringify(await lire(chezB.membreId));
    d.envois.length = 0;
    const base = { clientId: a.id, membreId: chezB.membreId };
    for (const [geste, plus] of [
      [A.changerRoleEspaceClientFormAction, { role: "facturation" }],
      [A.renvoyerLienEspaceClientFormAction, {}],
      [A.retirerAccesEspaceClientFormAction, {}],
      [A.changerAdresseEspaceClientFormAction, { email: "neuf@exemple.invalid" }],
    ] as Array<[Action, Record<string, string>]>) {
      const r = await jouer(geste, { ...base, ...plus });
      expect(r.erreur).toMatch(/n'a pas d'accès sur cette fiche/);
    }
    expect(JSON.stringify(await lire(chezB.membreId))).toBe(avant);
    expect(d.envois).toEqual([]);
  });

  it("contact d'une autre fiche : pas d'invitation ; il n'est pas proposé", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const chezB = await personne(b.id);
    const r = await jouer(A.inviterEspaceClientFormAction, {
      clientId: a.id,
      adresseId: chezB.adresseId,
      role: "responsable",
    });
    expect(r.erreur).toMatch(/n'est pas sur cette fiche/);
    expect((await lireEspaceDeLaFiche(a.id)).invitables).toEqual([]);
    expect(
      await prisma.espaceClientMembre.count({ where: { clientId: { in: [a.id, b.id] } } }),
    ).toBe(0);
  });

  it("couper tout : la fiche voisine garde ses accès", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const [ma, mb] = [await membre(a.id), await membre(b.id)];
    const [sa, sb] = [await connecter(ma.lien), await connecter(mb.lien)];
    const sans = await jouer(A.couperAccesEspaceClientFormAction, { clientId: a.id });
    expect(sans.erreur).toMatch(/Cochez/);
    expect(await lireSession(sa)).not.toBeNull();
    const r = await jouer(A.couperAccesEspaceClientFormAction, { clientId: a.id, confirme: "oui" });
    expect(r.message).toMatch(/1 personne/);
    expect(await lireSession(sa)).toBeNull();
    expect(await lireSession(sb)).not.toBeNull();
  });
});

// ── Inviter ──────────────────────────────────────────────────────────────────

describe("inviter depuis la fiche", () => {
  const inviter = (clientId: string, adresseId: string, role: string) =>
    jouer(A.inviterEspaceClientFormAction, { clientId, adresseId, role });

  it("le premier accès est celui d'un Responsable", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    expect((await inviter(f.id, p.adresseId, "lecteur")).erreur).toMatch(/Responsable/);
    expect((await inviter(f.id, p.adresseId, "patron")).erreur).toMatch(/rôle/i);
    expect(await prisma.espaceClientMembre.count({ where: { clientId: f.id } })).toBe(0);
  });

  it("une personne partie n'est ni proposée, ni invitée", async () => {
    const f = await fiche();
    const p = await personne(f.id, undefined, { statut: "parti", partiLe: new Date("2026-12-01") });
    expect((await lireEspaceDeLaFiche(f.id)).invitables).toEqual([]);
    expect((await inviter(f.id, p.adresseId, "responsable")).erreur).toMatch(/partie/);
  });

  it.each(["contact", "rh", "compta", "info"])(
    "adresse générique « %s@ » : refusée pour un Responsable, avertissement sinon",
    async (boite) => {
      const f = await fiche();
      const p = await personne(f.id, `${boite}@${randomUUID()}.invalid`);
      expect((await inviter(f.id, p.adresseId, "responsable")).erreur).toMatch(/partagée/);
      await membre(f.id);
      const r = await inviter(f.id, p.adresseId, "facturation");
      expect(r.erreur).toBeNull();
      expect(r.message).toMatch(/plusieurs personnes/);
    },
  );

  it("messagerie grand public : acceptée avec un avertissement", async () => {
    const f = await fiche();
    const p = await personne(f.id, `x-${randomUUID()}@gmail.com`);
    const r = await inviter(f.id, p.adresseId, "responsable");
    expect(r.erreur).toBeNull();
    expect(r.message).toMatch(/adresse personnelle/);
  });

  it("deux invitations simultanées : un seul accès, un seul e-mail", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    const r = await Promise.all([1, 2, 3].map(() => inviter(f.id, p.adresseId, "responsable")));
    expect(r.filter((x) => x.message !== null)).toHaveLength(1);
    expect(r.filter((x) => /a déjà un accès/.test(x.erreur ?? ""))).toHaveLength(2);
    expect(await prisma.espaceClientMembre.count({ where: { clientId: f.id } })).toBe(1);
    expect(d.envois).toHaveLength(1);
  });

  it("au plus trois liens par heure pour une personne, retraits et réinvitations compris", async () => {
    const f = await fiche();
    await membre(f.id);
    const p = await personne(f.id);
    for (let i = 0; i < 3; i++) {
      expect((await inviter(f.id, p.adresseId, "lecteur")).erreur).toBeNull();
      const m = await prisma.espaceClientMembre.findFirstOrThrow({
        where: { contactId: p.contactId, retireLe: null },
      });
      const base = { clientId: f.id, membreId: m.id };
      expect((await jouer(A.retirerAccesEspaceClientFormAction, base)).erreur).toBeNull();
    }
    d.envois.length = 0;
    expect((await inviter(f.id, p.adresseId, "lecteur")).erreur).toMatch(/dans une heure/);
    expect(d.envois).toEqual([]);
    expect(
      await prisma.espaceClientMembre.count({ where: { contactId: p.contactId, retireLe: null } }),
    ).toBe(0);
    // Le plafond est celui de la personne : une autre s'invite.
    expect((await inviter(f.id, (await personne(f.id)).adresseId, "lecteur")).erreur).toBeNull();
  });

  it("page périmée, la personne a déjà un accès ailleurs : on dit qu'il est remplacé, et par quel rôle", async () => {
    const f = await fiche();
    await membre(f.id);
    const m = await membre(f.id, "facturation");
    const seconde = `seconde-${randomUUID()}@exemple.invalid`;
    const { id } = await prisma.clientContactAdresse.create({
      data: {
        contactId: m.contactId,
        email: seconde,
        emailHash: hashEmailForLookup(seconde) as string,
        nature: "pro",
      },
    });
    const r = await inviter(f.id, id, "lecteur");
    expect(r.erreur).toBeNull();
    expect(r.message).not.toMatch(/^Accès ouvert/);
    expect(r.message).toMatch(/avait déjà un accès \(Facturation\)/);
    expect(r.message).toMatch(/remplacé.*Lecteur/);
    expect(r.message).toMatch(/Invitation envoyée/);
    // Une première invitation, elle, ouvre simplement l'accès.
    const neuf = await inviter(f.id, (await personne(f.id)).adresseId, "lecteur");
    expect(neuf.message).toMatch(/^Accès ouvert\./);
  });

  it("l'e-mail n'est pas parti : la console le dit", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    const muet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    d.file.mockResolvedValue({ enqueued: false });
    const r = await inviter(f.id, p.adresseId, "responsable");
    muet.mockRestore();
    expect(r.message).toMatch(/n'est pas parti/);
  });

  it("invitation non partie : le lien est éteint, « Renvoyer un lien » marche aussitôt", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    const muet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    d.file.mockResolvedValueOnce({ enqueued: false });
    expect((await inviter(f.id, p.adresseId, "responsable")).message).toMatch(/Renvoyer un lien/);
    muet.mockRestore();
    const m = await prisma.espaceClientMembre.findFirstOrThrow({ where: { clientId: f.id } });
    expect((await lire(m.id)).liens.map((l) => l.revokedAt !== null)).toEqual([true]);
    const r = await jouer(A.renvoyerLienEspaceClientFormAction, { clientId: f.id, membreId: m.id });
    expect(r).toMatchObject({ erreur: null, message: "Nouveau lien envoyé." });
    expect(await lireSession(await connecter(jetonEnvoye() as string))).not.toBeNull();
  });

  it("adresse retenue : on dit qu'elle ne reçoit pas nos e-mails, jamais « Réessayez »", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    const muet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    d.file.mockResolvedValue({ enqueued: false, retenu: "rebond_dur" });
    const invitation = await inviter(f.id, p.adresseId, "responsable");
    const m = await prisma.espaceClientMembre.findFirstOrThrow({ where: { clientId: f.id } });
    const renvoi = await jouer(A.renvoyerLienEspaceClientFormAction, {
      clientId: f.id,
      membreId: m.id,
    });
    muet.mockRestore();
    for (const texte of [invitation.message, renvoi.erreur]) {
      expect(texte).toMatch(/ne reçoit pas nos e-mails/);
      expect(texte).not.toMatch(/Réessayez|Renvoyer un lien/);
    }
  });
});

// ── Rôles ────────────────────────────────────────────────────────────────────

describe("changer un rôle", () => {
  const changer = (clientId: string, membreId: string, role: string) =>
    jouer(A.changerRoleEspaceClientFormAction, { clientId, membreId, role });

  it("effet à la requête suivante, sans fermer la connexion", async () => {
    const f = await fiche();
    await membre(f.id);
    const m = await membre(f.id, "lecteur");
    const s = await connecter(m.lien);
    expect((await changer(f.id, m.membreId, "facturation")).erreur).toBeNull();
    expect((await lireSession(s))?.role).toBe("facturation");
  });

  it("le dernier Responsable garde son rôle ; avec un second, il peut en changer", async () => {
    const f = await fiche();
    const chef = await membre(f.id);
    expect((await changer(f.id, chef.membreId, "lecteur")).erreur).toMatch(/seul Responsable/);
    const second = await membre(f.id, "lecteur");
    expect((await changer(f.id, second.membreId, "responsable")).erreur).toBeNull();
    expect((await changer(f.id, chef.membreId, "lecteur")).erreur).toBeNull();
    expect((await lire(chef.membreId)).role).toBe("lecteur");
  });

  /** Chaque empêchement laisse un second Responsable au tableau, mais incapable d'entrer. */
  const EMPECHEMENTS: Array<
    [string, (m: { contactId: string; email: string }) => Promise<unknown>]
  > = [
    [
      "parti (statut)",
      (m) => prisma.clientContact.update({ where: { id: m.contactId }, data: { statut: "parti" } }),
    ],
    [
      "parti (date)",
      (m) =>
        prisma.clientContact.update({
          where: { id: m.contactId },
          data: { partiLe: new Date("2026-12-01") },
        }),
    ],
    [
      "sans adresse",
      (m) => prisma.clientContactAdresse.deleteMany({ where: { contactId: m.contactId } }),
    ],
    [
      "adresse effacée",
      (m) =>
        prisma.clientContactAdresse.updateMany({
          where: { contactId: m.contactId },
          data: { effaceLe: new Date() },
        }),
    ],
    [
      "effacement demandé",
      (m) =>
        prisma.emailOpposition.create({
          data: {
            emailHash: hashEmailForLookup(m.email) as string,
            source: "essai",
            effacementDemandeLe: new Date(),
          } as never,
        }),
    ],
  ];
  it.each(EMPECHEMENTS)(
    "autre Responsable %s : le seul capable d'entrer ne se rétrograde pas, ne se retire pas",
    async (_, empecher) => {
      const f = await fiche();
      const [capable, autre] = [await membre(f.id), await membre(f.id)];
      await empecher(autre);
      const base = { clientId: f.id, membreId: capable.membreId };
      const refus = [
        await changer(f.id, capable.membreId, "lecteur"),
        await jouer(A.retirerAccesEspaceClientFormAction, base),
      ];
      const vue = await lireEspaceDeLaFiche(f.id);
      // Celui qui ne peut pas entrer, lui, se retire ; il ne reste alors que le capable.
      const nettoyage = await jouer(A.retirerAccesEspaceClientFormAction, {
        ...base,
        membreId: autre.membreId,
      });
      await prisma.emailOpposition.deleteMany({
        where: { emailHash: hashEmailForLookup(autre.email) as string },
      });
      for (const r of refus) expect(r.erreur).toMatch(/seul Responsable/);
      expect(await lire(capable.membreId)).toMatchObject({ role: "responsable", retireLe: null });
      expect(vue.aUnResponsable).toBe(true);
      expect(nettoyage.erreur).toBeNull();
    },
  );

  it("seul Responsable incapable d'entrer : on en désigne un autre avant tout autre rôle", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    await prisma.clientContactAdresse.deleteMany({ where: { contactId: m.contactId } });
    expect((await lireEspaceDeLaFiche(f.id)).aUnResponsable).toBe(false);
    const p = await personne(f.id);
    const inviter = (role: string) =>
      jouer(A.inviterEspaceClientFormAction, { clientId: f.id, adresseId: p.adresseId, role });
    expect((await inviter("lecteur")).erreur).toMatch(/d'abord un Responsable/);
    expect((await inviter("responsable")).erreur).toBeNull();
  });

  it("deux rétrogradations simultanées : il reste un Responsable", async () => {
    for (let i = 0; i < 5; i++) {
      const f = await fiche();
      const [un, deux] = [await membre(f.id), await membre(f.id)];
      const r = await Promise.all([un, deux].map((m) => changer(f.id, m.membreId, "lecteur")));
      expect(r.filter((x) => /seul Responsable/.test(x.erreur ?? ""))).toHaveLength(1);
      expect(
        await prisma.espaceClientMembre.count({
          where: { clientId: f.id, retireLe: null, role: "responsable" },
        }),
      ).toBe(1);
    }
  });

  it("rôle inconnu, adresse générique vers Responsable, accès retiré : refusés", async () => {
    const f = await fiche();
    await membre(f.id);
    const boite = await membre(f.id, "facturation", `compta@${randomUUID()}.invalid`);
    expect((await changer(f.id, boite.membreId, "patron")).erreur).toMatch(/rôle/i);
    expect((await changer(f.id, boite.membreId, "responsable")).erreur).toMatch(/partagée/);
    expect((await lire(boite.membreId)).role).toBe("facturation");
    await jouer(A.retirerAccesEspaceClientFormAction, { clientId: f.id, membreId: boite.membreId });
    expect((await changer(f.id, boite.membreId, "lecteur")).erreur).toMatch(/n'a pas d'accès/);
  });

  it("deux Responsables qui se rétrogradent en même temps : il en reste un", async () => {
    for (let i = 0; i < 5; i++) {
      const f = await fiche();
      const [un, deux] = [await membre(f.id), await membre(f.id)];
      const r = await Promise.all([
        changer(f.id, un.membreId, "lecteur"),
        jouer(A.retirerAccesEspaceClientFormAction, { clientId: f.id, membreId: deux.membreId }),
      ]);
      expect(r.filter((x) => x.erreur !== null)).toHaveLength(1);
      expect(
        await prisma.espaceClientMembre.count({
          where: { clientId: f.id, retireLe: null, role: "responsable" },
        }),
      ).toBe(1);
    }
  });
});

// ── Retirer ──────────────────────────────────────────────────────────────────

it("retirer : le dernier Responsable reste, un autre part avec son motif", async () => {
  const f = await fiche();
  const [chef, autre] = [await membre(f.id), await membre(f.id, "lecteur")];
  const retirer = (membreId: string) =>
    jouer(A.retirerAccesEspaceClientFormAction, { clientId: f.id, membreId });
  expect((await retirer(chef.membreId)).erreur).toMatch(/seul Responsable/);
  expect((await retirer(autre.membreId)).erreur).toBeNull();
  expect((await retirer(autre.membreId)).erreur).toMatch(/n'a pas d'accès/);
  const vue = await lireEspaceDeLaFiche(f.id);
  expect(vue.retires).toMatchObject([{ id: autre.membreId, motif: "Accès retiré par nos soins" }]);
  expect(vue.membres.map((m) => m.id)).toEqual([chef.membreId]);
  // De nouveau proposée : elle peut être réinvitée.
  expect(vue.invitables.map((p) => p.adresseId)).toEqual([autre.adresseId]);
});

// ── Renvoyer un lien ─────────────────────────────────────────────────────────

describe("renvoyer un lien", () => {
  const renvoyer = (clientId: string, membreId: string) =>
    jouer(A.renvoyerLienEspaceClientFormAction, { clientId, membreId });

  it("part vers l'adresse invitée, ouvre l'espace ; pas deux dans la même minute", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    expect((await renvoyer(f.id, m.membreId)).erreur).toMatch(/moins d'une minute/);
    await vieillirLiens(m.membreId);
    d.envois.length = 0;
    const r = await Promise.all([1, 2, 3].map(() => renvoyer(f.id, m.membreId)));
    expect(r.filter((x) => x.message !== null)).toHaveLength(1);
    // Le gabarit d'invitation : l'autre dit « vous avez demandé un lien », ce qui serait faux.
    expect(d.envois.map((e) => [e.gabarit, e.a])).toEqual([["espace-client-invitation", m.email]]);
    expect((await lireSession(await connecter(jetonEnvoye() as string)))?.membreId).toBe(
      m.membreId,
    );
  });

  it("au plus trois liens par heure", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    for (let i = 0; i < 2; i++) {
      await vieillirLiens(m.membreId);
      expect((await renvoyer(f.id, m.membreId)).erreur).toBeNull();
    }
    await vieillirLiens(m.membreId);
    expect((await renvoyer(f.id, m.membreId)).erreur).toMatch(/dans une heure/);
  });

  it("e-mail non parti : dit, et l'on peut recommencer tout de suite", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    await vieillirLiens(m.membreId);
    const muet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    d.file.mockResolvedValueOnce({ enqueued: false });
    expect((await renvoyer(f.id, m.membreId)).erreur).toMatch(/n'est pas parti/);
    muet.mockRestore();
    expect((await renvoyer(f.id, m.membreId)).erreur).toBeNull();
  });

  it("personne partie, ou adresse effacée : aucun envoi", async () => {
    const f = await fiche();
    const [m, n] = [await membre(f.id), await membre(f.id, "lecteur")];
    await vieillirLiens(m.membreId);
    await vieillirLiens(n.membreId);
    d.envois.length = 0;
    await prisma.clientContact.update({ where: { id: m.contactId }, data: { statut: "parti" } });
    await prisma.clientContactAdresse.update({
      where: { id: n.adresseId },
      data: { effaceLe: new Date() },
    });
    expect((await renvoyer(f.id, m.membreId)).erreur).toMatch(/quitté l'entreprise/);
    expect((await renvoyer(f.id, n.membreId)).erreur).toMatch(/adresse/);
    expect(d.envois).toEqual([]);
  });
});

// ── Changer l'adresse ────────────────────────────────────────────────────────

const neuve = (domaine = "exemple.invalid") => `neuve-${randomUUID()}@${domaine}`;
/** Le formulaire, avec ses deux saisies identiques sauf si `plus` en décide autrement. */
const changerAdresse = (
  clientId: string,
  membreId: string,
  email: string,
  plus: Record<string, string> = {},
) =>
  jouer(A.changerAdresseEspaceClientFormAction, {
    clientId,
    membreId,
    email,
    emailRepete: email,
    ...plus,
  });
const INVITER = { inviter: "oui" };
/** Le formulaire de la liste « à rouvrir » : lui seul porte ce champ. */
const ROUVRIR = { rouvrir: "oui" };
const sceauDe = (url: string): string =>
  new URL(url, "https://exemple.invalid").searchParams.get("verifier") ?? "";
/** Coche « j'ai vérifié », avec le sceau rendu par le premier essai. */
const cocher = (url: string) => ({ verifiee: "oui", confirmation: sceauDe(url) });
const vivantDe = (clientId: string, contactId: string) =>
  prisma.espaceClientMembre.findFirstOrThrow({ where: { clientId, contactId, retireLe: null } });

const NE_SE_ROUVRE_PAS = /ne se rouvre pas/;

describe("changer l'adresse d'une personne", () => {
  it("l'ancien accès est retiré et daté, un autre naît avec le même rôle ; la preuve reste", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    const s = await connecter(m.lien);
    d.envois.length = 0;
    const email = neuve();
    const r = await changerAdresse(f.id, m.membreId, ` ${email.toUpperCase()} `);
    expect(r.erreur).toBeNull();
    expect(d.envois).toEqual([]);
    expect(await lireSession(s)).toBeNull();

    const ancien = await lire(m.membreId);
    expect(ancien).toMatchObject({
      emailHash: hashEmailForLookup(m.email),
      retireLe: expect.any(Date),
      retireMotif: "retrait",
      derniereConnexionLe: expect.any(Date),
    });
    expect([...ancien.liens, ...ancien.sessions].every((x) => x.revokedAt !== null)).toBe(true);
    const nouveau = await vivantDe(f.id, m.contactId);
    expect(nouveau.id).not.toBe(m.membreId);
    expect(nouveau).toMatchObject({
      emailHash: hashEmailForLookup(email),
      role: "responsable",
      invitePar: ADMIN,
      derniereConnexionLe: null,
    });
    // À l'écran : la nouvelle adresse n'est jamais « déjà connectée », l'ancien accès a sa trace.
    const vue = await lireEspaceDeLaFiche(f.id);
    expect(vue.membres).toMatchObject([{ id: nouveau.id, etat: "invitee", email }]);
    expect(vue.retires).toMatchObject([
      {
        id: m.membreId,
        motif: "Remplacé par un nouvel accès",
        derniereConnexionLe: expect.any(Date),
      },
    ]);
    const adresses = await prisma.clientContactAdresse.findMany({
      where: { contactId: m.contactId },
      select: { email: true },
    });
    expect(adresses.map((a) => a.email).sort()).toEqual([m.email, email].sort());

    const autre = neuve();
    expect((await changerAdresse(f.id, nouveau.id, autre, INVITER)).erreur).toBeNull();
    expect(d.envois.map((e) => [e.gabarit, e.a])).toEqual([["espace-client-invitation", autre]]);
    expect((await lireSession(await connecter(jetonEnvoye() as string)))?.membreId).toBe(
      (await vivantDe(f.id, m.contactId)).id,
    );
  });

  it("aller et retour vers l'ancienne adresse : trois accès successifs, un seul vivant", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    expect((await changerAdresse(f.id, m.membreId, neuve())).erreur).toBeNull();
    const deux = await vivantDe(f.id, m.contactId);
    // Déjà sur la fiche de cette personne : la seconde saisie n'est pas exigée.
    const retour = await changerAdresse(f.id, deux.id, m.email, { emailRepete: "" });
    expect(retour.erreur).toBeNull();
    expect((await vivantDe(f.id, m.contactId)).emailHash).toBe(hashEmailForLookup(m.email));
    expect(await prisma.espaceClientMembre.count({ where: { contactId: m.contactId } })).toBe(3);
    expect(await prisma.clientContactAdresse.count({ where: { contactId: m.contactId } })).toBe(2);
  });

  it("retirer ensuite l'ANCIENNE adresse de la fiche ne coupe pas l'accès passé sur la nouvelle", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    expect((await changerAdresse(f.id, m.membreId, neuve(), INVITER)).erreur).toBeNull();
    const s = await connecter(jetonEnvoye() as string);
    await prisma.clientContactAdresse.deleteMany({
      where: { contactId: m.contactId, email: m.email },
    });
    expect(await lireSession(s)).not.toBeNull();
    expect((await lireEspaceDeLaFiche(f.id)).membres).toMatchObject([{ etat: "active" }]);
  });

  it("changer d'adresse ne remet pas à zéro le plafond de liens de la personne", async () => {
    const f = await fiche();
    const { membreId: premier, contactId } = await membre(f.id);
    let membreId = premier;
    for (let i = 0; i < 2; i++) {
      expect((await changerAdresse(f.id, membreId, neuve(), INVITER)).erreur).toBeNull();
      membreId = (await vivantDe(f.id, contactId)).id;
    }
    expect((await changerAdresse(f.id, membreId, neuve(), INVITER)).erreur).toMatch(
      /dans une heure/,
    );
    expect((await vivantDe(f.id, contactId)).id).toBe(membreId);
  });

  it("refus : illisible, identique, partagée pour un Responsable, déjà prise sur la fiche", async () => {
    const f = await fiche();
    const [chef, autre] = [await membre(f.id), await membre(f.id, "lecteur")];
    const sansAcces = await personne(f.id);
    const avant = JSON.stringify(await lire(chef.membreId));
    for (const [email, motif] of [
      ["pas une adresse", /adresse e-mail valable/],
      [chef.email, /déjà cette adresse/],
      [`contact@${randomUUID()}.invalid`, /partagée/],
      [autre.email, /déjà un accès/],
      [sansAcces.email, /autre personne/],
    ] as const) {
      expect((await changerAdresse(f.id, chef.membreId, email, INVITER)).erreur).toMatch(motif);
    }
    expect(JSON.stringify(await lire(chef.membreId))).toBe(avant);
  });

  it("adresse nouvelle : les deux saisies doivent concorder, au serveur", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    const avant = JSON.stringify(await lire(m.membreId));
    for (const emailRepete of ["", neuve()]) {
      const r = await changerAdresse(f.id, m.membreId, neuve(), { emailRepete });
      expect(r.erreur).toMatch(/saisies de l'adresse sont différentes/);
    }
    expect(JSON.stringify(await lire(m.membreId))).toBe(avant);
    expect(await prisma.clientContactAdresse.count({ where: { contactId: m.contactId } })).toBe(1);
    // La casse et les espaces ne comptent pas.
    const email = neuve();
    const emailRepete = ` ${email.toUpperCase()} `;
    expect((await changerAdresse(f.id, m.membreId, email, { emailRepete })).erreur).toBeNull();
  });

  it("deux changements identiques en même temps : une adresse, une invitation", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    d.envois.length = 0;
    const email = neuve();
    const r = await Promise.all([1, 2].map(() => changerAdresse(f.id, m.membreId, email, INVITER)));
    expect(r.filter((x) => x.message !== null)).toHaveLength(1);
    expect(d.envois).toHaveLength(1);
    expect(await prisma.clientContactAdresse.count({ where: { contactId: m.contactId } })).toBe(2);
    expect(
      await prisma.espaceClientMembre.count({ where: { clientId: f.id, retireLe: null } }),
    ).toBe(1);
  });

  it("deux personnes vers la même adresse en même temps : une seule l'obtient", async () => {
    const f = await fiche();
    const [un, deux] = [await membre(f.id), await membre(f.id, "lecteur")];
    const email = neuve();
    const r = await Promise.all([un, deux].map((m) => changerAdresse(f.id, m.membreId, email)));
    expect(r.filter((x) => x.message !== null)).toHaveLength(1);
    expect(r.filter((x) => x.erreur !== null)).toHaveLength(1);
  });
});

describe("une adresse saisie qui surprend se confirme", () => {
  const AUTRE_FICHE = /déjà dans une autre fiche/;
  const AUTRE_FIN = /n'a la même fin/;

  it("déjà sur une autre fiche : dit, sans la nommer nulle part ; confirmée, elle passe", async () => {
    const [f, voisine] = [await fiche(), await fiche({ raisonSociale: `${MARQUE} Voisine` })];
    const [m, la] = [await membre(f.id), await personne(voisine.id)];
    const journaux = (["log", "info", "warn", "error"] as const).map((n) =>
      vi.spyOn(console, n).mockImplementation(() => undefined),
    );
    const avant = JSON.stringify(await lire(m.membreId));
    const r = await changerAdresse(f.id, m.membreId, la.email, INVITER);
    const ecrit = JSON.stringify(journaux.flatMap((j) => j.mock.calls));
    for (const j of journaux) j.mockRestore();
    expect(r.erreur).toMatch(AUTRE_FICHE);
    expect(r.erreur).not.toMatch(AUTRE_FIN);
    expect(JSON.stringify(await lire(m.membreId))).toBe(avant);
    for (const secret of ["Voisine", voisine.id, la.contactId, la.email, m.email]) {
      expect(decodeURIComponent(r.url)).not.toContain(secret);
      expect(ecrit).not.toContain(secret);
    }
    const ok = await changerAdresse(f.id, m.membreId, la.email, { ...INVITER, ...cocher(r.url) });
    expect(ok.message).toMatch(/Invitation envoyée/);
  });

  it("contact de facturation d'une autre fiche : aussi ; fiche fusionnée dans celle-ci : non", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    const email = neuve();
    const absorbee = await fiche({ contactEmail: email });
    expect((await changerAdresse(f.id, m.membreId, email)).erreur).toMatch(AUTRE_FICHE);
    await prisma.clientFusion.create({
      data: { absorbeId: absorbee.id, absorbantId: f.id, parAdminId: ADMIN, motif: "essai" },
    });
    expect((await changerAdresse(f.id, m.membreId, email)).erreur).toBeNull();
  });

  it.each(["ailleurs.invalid", "gmail.com"])(
    "autre fin d'adresse (%s) : à confirmer",
    async (fin) => {
      const f = await fiche();
      // Une messagerie grand public déjà sur la fiche ne rend pas les autres sûres.
      await personne(f.id, `x-${randomUUID()}@gmail.com`);
      const m = await membre(f.id);
      const email = neuve(fin);
      const r = await changerAdresse(f.id, m.membreId, email);
      expect(r.erreur).toMatch(AUTRE_FIN);
      expect(r.erreur).not.toMatch(AUTRE_FICHE);
      expect((await changerAdresse(f.id, m.membreId, email, cocher(r.url))).erreur).toBeNull();
    },
  );

  it("la confirmation est jugée au serveur : ni case seule, ni sceau d'un autre cas", async () => {
    const f = await fiche();
    const [m, autre] = [await membre(f.id), await membre(f.id, "lecteur")];
    const [email, seconde] = [neuve("ailleurs.invalid"), neuve("ailleurs.invalid")];
    const premier = await changerAdresse(f.id, m.membreId, email);
    const bon = sceauDe(premier.url);
    const [qui, expire, sceau] = bon.split(".") as [string, string, string];
    const avant = await prisma.espaceClientMembre.count({ where: { clientId: f.id } });
    for (const [membreId, saisie, plus] of [
      [m.membreId, email, { verifiee: "oui" }],
      [m.membreId, email, { confirmation: bon }],
      [m.membreId, email, { verifiee: "oui", confirmation: `${qui}.${expire}.${"A".repeat(43)}` }],
      [
        m.membreId,
        email,
        { verifiee: "oui", confirmation: `${qui}.${Number(expire) + 1}.${sceau}` },
      ],
      [m.membreId, seconde, { verifiee: "oui", confirmation: bon }],
      [autre.membreId, email, { verifiee: "oui", confirmation: bon }],
    ] as Array<[string, string, Record<string, string>]>) {
      expect((await changerAdresse(f.id, membreId, saisie, plus)).erreur).toMatch(AUTRE_FIN);
    }
    // Un autre administrateur n'a pas vu l'avertissement.
    d.acteur = randomUUID();
    const parUnAutre = await changerAdresse(f.id, m.membreId, email, cocher(premier.url));
    d.acteur = ADMIN;
    expect(parUnAutre.erreur).toMatch(AUTRE_FIN);
    // Une raison de plus, apparue entre-temps : elle n'a pas été montrée, on redemande.
    const voisine = await fiche({ contactEmail: email });
    const encore = await changerAdresse(f.id, m.membreId, email, cocher(premier.url));
    expect(encore.erreur).toMatch(AUTRE_FICHE);
    expect(await prisma.espaceClientMembre.count({ where: { clientId: f.id } })).toBe(avant);
    expect(await prisma.clientContactAdresse.count({ where: { email } })).toBe(0);
    expect(voisine.id).not.toBe(f.id);
  });

  it("un quart d'heure plus tard, le sceau ne vaut plus", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    const email = neuve("ailleurs.invalid");
    const r = await changerAdresse(f.id, m.membreId, email);
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ["Date"] });
    const tard = await changerAdresse(f.id, m.membreId, email, cocher(r.url)).finally(() =>
      vi.useRealTimers(),
    );
    expect(tard.erreur).toMatch(AUTRE_FIN);
  });
});

describe("l'adresse quitte la fiche par le VRAI geste (contact de facturation effacé)", () => {
  /** Une fiche dont l'unique Responsable est le contact de facturation. */
  async function ficheTenue() {
    const f = await fiche();
    const email = neuve();
    const ecrire = (contactEmail: string | null) =>
      prisma.$transaction((tx) =>
        definirContactFacturation(tx, {
          clientId: f.id,
          nom: "Camille Dupré",
          email: contactEmail,
        }),
      );
    await ecrire(email);
    const a = await prisma.clientContactAdresse.findFirstOrThrow({
      where: { contact: { clientId: f.id } },
      select: { id: true, contactId: true },
    });
    const r = await jouer(A.inviterEspaceClientFormAction, {
      clientId: f.id,
      adresseId: a.id,
      role: "responsable",
    });
    expect(r.erreur).toBeNull();
    const m = await vivantDe(f.id, a.contactId);
    return { f, contactId: a.contactId, membreId: m.id, ecrire };
  }

  it("accès passé sur une autre adresse, puis l'ancienne effacée : la connexion reste", async () => {
    const t = await ficheTenue();
    expect((await changerAdresse(t.f.id, t.membreId, neuve(), INVITER)).erreur).toBeNull();
    const s = await connecter(jetonEnvoye() as string);
    await t.ecrire(null);
    expect(await lireSession(s)).not.toBeNull();
    expect((await lireEspaceDeLaFiche(t.f.id)).membres).toMatchObject([{ etat: "active" }]);
  });

  it("unique Responsable retiré avec sa seule adresse : visible, puis rouvert ailleurs", async () => {
    const t = await ficheTenue();
    await t.ecrire(null);
    const vue = await lireEspaceDeLaFiche(t.f.id);
    expect(vue).toMatchObject({ membres: [], invitables: [], aRouvrir: [{ id: t.membreId }] });
    const email = neuve();
    const r = await changerAdresse(t.f.id, t.membreId, email, ROUVRIR);
    const coche = { ...ROUVRIR, ...cocher(r.url) };
    expect((await changerAdresse(t.f.id, t.membreId, email, coche)).erreur).toBeNull();
    expect(await lireSession(await connecter(jetonEnvoye() as string))).toMatchObject({
      role: "responsable",
    });
  });

  it("il lui reste une autre adresse : elle est proposée à l'invitation, rien à rouvrir", async () => {
    const t = await ficheTenue();
    await prisma.clientContactAdresse.create({
      data: {
        contactId: t.contactId,
        email: `reste-${t.contactId}@exemple.invalid`,
        emailHash: hashEmailForLookup(`reste-${t.contactId}@exemple.invalid`) as string,
        nature: "pro",
      },
    });
    await t.ecrire(null);
    const vue = await lireEspaceDeLaFiche(t.f.id);
    expect(vue).toMatchObject({ membres: [], aRouvrir: [], aUnResponsable: false });
    expect(vue.invitables.map((p) => p.email)).toEqual([`reste-${t.contactId}@exemple.invalid`]);
  });
});

describe("rouvrir l'accès d'une personne dont la fiche n'a plus d'adresse", () => {
  const retirerParL4 = (contactId: string, retireMotif = "retrait") =>
    prisma.$transaction([
      prisma.clientContactAdresse.deleteMany({ where: { contactId } }),
      prisma.espaceClientMembre.updateMany({
        where: { contactId, retireLe: null },
        data: { retireLe: new Date(), retireMotif },
      }),
    ]);

  it("unique Responsable retiré avec son adresse : visible, réparable, même rôle", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    await retirerParL4(m.contactId);
    const vue = await lireEspaceDeLaFiche(f.id);
    expect(vue).toMatchObject({ membres: [], invitables: [], aUnResponsable: false });
    expect(vue.aRouvrir).toMatchObject([{ id: m.membreId, roleLibelle: "Responsable" }]);
    d.envois.length = 0;
    const email = neuve();
    // Plus aucune adresse à laquelle comparer : l'administrateur confirme. L'invitation part toujours.
    const r = await changerAdresse(f.id, m.membreId, email, ROUVRIR);
    const coche = { ...ROUVRIR, ...cocher(r.url) };
    expect((await changerAdresse(f.id, m.membreId, email, coche)).message).toMatch(
      /Invitation envoyée/,
    );
    expect(d.envois.map((e) => e.a)).toEqual([email]);
    expect(await vivantDe(f.id, m.contactId)).toMatchObject({ role: "responsable" });
    expect((await lireEspaceDeLaFiche(f.id)).aRouvrir).toEqual([]);
    // Une seconde fois, depuis une page restée ouverte : refusé.
    expect((await changerAdresse(f.id, m.membreId, neuve(), ROUVRIR)).erreur).toMatch(
      /déjà un accès/,
    );
  });

  it("jamais après une fusion, un effacement ou un départ ; pas de Lecteur sans Responsable", async () => {
    for (const [motif, attendu] of [
      ["fusion", NE_SE_ROUVRE_PAS],
      ["effacement", NE_SE_ROUVRE_PAS],
      ["retrait", /quitté l'entreprise/],
    ] as const) {
      const f = await fiche();
      await membre(f.id);
      const m = await membre(f.id, "lecteur");
      await retirerParL4(m.contactId, motif);
      if (motif === "retrait") {
        await prisma.clientContact.update({
          where: { id: m.contactId },
          data: { statut: "parti" },
        });
      }
      expect((await lireEspaceDeLaFiche(f.id)).aRouvrir).toEqual([]);
      expect((await changerAdresse(f.id, m.membreId, neuve(), ROUVRIR)).erreur).toMatch(attendu);
    }
    const f = await fiche();
    const [chef, lecteur] = [await membre(f.id), await membre(f.id, "lecteur")];
    await retirerParL4(chef.contactId);
    await retirerParL4(lecteur.contactId);
    expect((await changerAdresse(f.id, lecteur.membreId, neuve(), ROUVRIR)).erreur).toMatch(
      /d'abord un Responsable/,
    );
  });

  it("espace fermé : rien ne se rouvre", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    await retirerParL4(m.contactId);
    await reglerEspace("eteint");
    expect((await changerAdresse(f.id, m.membreId, neuve(), ROUVRIR)).erreur).toMatch(/fermé/);
  });

  // ── Une VRAIE fusion ───────────────────────────────────────────────────────
  const MOTIF = "Le même client, deux fois";
  const fusionner = (absorbeeId: string, absorbanteId: string) =>
    fusionnerFiches(prisma as never, {
      absorbeeId,
      absorbanteId,
      motif: MOTIF,
      reporterSiren: false,
      parAdminId: ADMIN,
    });
  const defaire = (fusionId: string) =>
    defaireFusion(prisma as never, { fusionId, motif: MOTIF, parAdminId: ADMIN });
  /** Rien à rouvrir sur cette fiche, et le geste forgé est refusé sans rien écrire. */
  async function rienNeSeRouvre(clientId: string, m: { membreId: string; contactId: string }) {
    expect((await lireEspaceDeLaFiche(clientId)).aRouvrir).toEqual([]);
    d.envois.length = 0;
    const email = neuve();
    const premier = await changerAdresse(clientId, m.membreId, email, ROUVRIR);
    expect(premier.erreur).toMatch(NE_SE_ROUVRE_PAS);
    expect(d.envois).toEqual([]);
    expect(
      await prisma.espaceClientMembre.count({ where: { contactId: m.contactId, retireLe: null } }),
    ).toBe(0);
  }

  it.each(["retrait", "acces_coupes"])(
    "accès fermé (%s) AVANT une fusion : jamais rouvert dans l'autre entreprise, ni après « Défaire »",
    async (motif) => {
      const [a, b] = [await fiche(), await fiche()];
      const m = await membre(a.id);
      await membre(b.id);
      await retirerParL4(m.contactId, motif);
      expect((await lireEspaceDeLaFiche(a.id)).aRouvrir).toMatchObject([{ id: m.membreId }]);
      const { fusionId } = await fusionner(a.id, b.id);
      // La personne a suivi, avec le motif d'avant la fusion : c'est tout le danger.
      expect(await lire(m.membreId)).toMatchObject({ clientId: b.id, retireMotif: motif });
      await rienNeSeRouvre(b.id, m);
      await defaire(fusionId);
      expect((await lire(m.membreId)).clientId).toBe(a.id);
      await rienNeSeRouvre(a.id, m);
    },
  );

  it("accès fermé PENDANT la fusion, puis « Défaire » : rien ne se rouvre dans la fiche rendue", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const p = await personne(a.id);
    const { fusionId } = await fusionner(a.id, b.id);
    const r = await inviterMembre({
      clientId: b.id,
      contactId: p.contactId,
      email: p.email,
      role: "responsable",
      invitePar: ADMIN,
    });
    if (!r.ok) throw new Error(r.refus);
    await retirerParL4(p.contactId);
    // Accès donné ET retiré après la fusion : même entreprise, il se rouvre.
    expect((await lireEspaceDeLaFiche(b.id)).aRouvrir).toMatchObject([{ id: r.membreId }]);
    await defaire(fusionId);
    await rienNeSeRouvre(a.id, { membreId: r.membreId, contactId: p.contactId });
  });

  it("fusion d'une AUTRE fiche dans celle-ci : la personne n'a pas bougé, son accès se rouvre", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const m = await membre(b.id);
    await retirerParL4(m.contactId);
    await personne(a.id);
    await fusionner(a.id, b.id);
    expect((await lireEspaceDeLaFiche(b.id)).aRouvrir).toMatchObject([{ id: m.membreId }]);
  });

  // ── Une page périmée ───────────────────────────────────────────────────────
  it("« Changer l'adresse » depuis une page périmée : l'accès qu'un collègue a coupé reste coupé", async () => {
    const f = await fiche();
    const [chef, m] = [await membre(f.id), await membre(f.id, "lecteur")];
    const base = { clientId: f.id, membreId: m.membreId };
    expect((await jouer(A.retirerAccesEspaceClientFormAction, base)).erreur).toBeNull();
    d.envois.length = 0;
    for (const plus of [{}, INVITER]) {
      const r = await changerAdresse(f.id, m.membreId, neuve(), plus);
      expect(r.erreur).toMatch(/n'a plus d'accès/);
    }
    // Même sans aucune adresse sur la fiche, donc bien dans la liste « à rouvrir ».
    await prisma.clientContactAdresse.deleteMany({ where: { contactId: m.contactId } });
    expect((await lireEspaceDeLaFiche(f.id)).aRouvrir).toMatchObject([{ id: m.membreId }]);
    expect((await changerAdresse(f.id, m.membreId, neuve(), INVITER)).erreur).toMatch(
      /n'a plus d'accès/,
    );
    expect(d.envois).toEqual([]);
    expect(
      await prisma.espaceClientMembre.findMany({
        where: { clientId: f.id, retireLe: null },
        select: { id: true },
      }),
    ).toEqual([{ id: chef.membreId }]);
  });

  it("rouvrir : jugé sous verrou comme la liste (adresse libre, dernier accès, accès vivant)", async () => {
    const f = await fiche();
    await membre(f.id);
    // Il lui reste une adresse libre : elle s'invite, elle ne se rouvre pas.
    const libre = await membre(f.id, "lecteur");
    const base = { clientId: f.id, membreId: libre.membreId };
    await jouer(A.retirerAccesEspaceClientFormAction, base);
    expect((await changerAdresse(f.id, libre.membreId, neuve(), ROUVRIR)).erreur).toMatch(
      NE_SE_ROUVRE_PAS,
    );
    // Un accès plus ancien que le dernier : l'ancien rôle ne revient pas.
    const m = await membre(f.id, "facturation");
    expect((await changerAdresse(f.id, m.membreId, neuve())).erreur).toBeNull();
    const dernier = await vivantDe(f.id, m.contactId);
    await retirerParL4(m.contactId);
    expect((await changerAdresse(f.id, m.membreId, neuve(), ROUVRIR)).erreur).toMatch(
      NE_SE_ROUVRE_PAS,
    );
    expect((await lireEspaceDeLaFiche(f.id)).aRouvrir).toMatchObject([{ id: dernier.id }]);
    // Un accès vivant ne se « rouvre » pas.
    const vivant = await membre(f.id, "lecteur");
    expect((await changerAdresse(f.id, vivant.membreId, neuve(), ROUVRIR)).erreur).toMatch(
      NE_SE_ROUVRE_PAS,
    );
    expect(await lire(vivant.membreId)).toMatchObject({ retireLe: null });
  });

  it("la confirmation obtenue pour changer une adresse ne vaut pas pour rouvrir un accès", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    const email = neuve("ailleurs.invalid");
    const r = await changerAdresse(f.id, m.membreId, email);
    expect(sceauDe(r.url)).not.toBe("");
    await retirerParL4(m.contactId);
    const coche = { ...ROUVRIR, ...cocher(r.url) };
    const encore = await changerAdresse(f.id, m.membreId, email, coche);
    expect(encore.erreur).toMatch(/n'a la même fin/);
    expect(
      (await changerAdresse(f.id, m.membreId, email, { ...ROUVRIR, ...cocher(encore.url) })).erreur,
    ).toBeNull();
  });
});

// ── Au même instant ──────────────────────────────────────────────────────────

/** Attend qu'une requête de cette base patiente sur un verrou. */
const attendreUnVerrou = () =>
  vi.waitFor(
    async () => {
      const [r] = await prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`;
      expect(Number(r?.n)).toBeGreaterThan(0);
    },
    { timeout: 4_000 },
  );

describe("une facture ajoutée au même instant ne fait échouer aucune coupure d'accès", () => {
  /** Une facture en cours : sa clé étrangère tient la fiche, puis elle écrit sur cette même fiche. */
  async function pendantUneFacture<T>(clientId: string, geste: () => Promise<T>): Promise<T> {
    let attente: Promise<T> | null = null;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM clients WHERE id = ${clientId}::uuid FOR KEY SHARE`;
      attente = geste();
      await attendreUnVerrou();
      await tx.$executeRaw`UPDATE clients SET updated_at = now() WHERE id = ${clientId}::uuid`;
    });
    return attente as unknown as Promise<T>;
  }

  it.each(["retirer", "couper", "adresse", "inviter"] as const)("%s", async (geste) => {
    const f = await fiche();
    const [, m] = [await membre(f.id), await membre(f.id, "lecteur")];
    const base = { clientId: f.id, membreId: m.membreId };
    const seconde = neuve();
    const { id: adresseId } = await prisma.clientContactAdresse.create({
      data: {
        contactId: m.contactId,
        email: seconde,
        emailHash: hashEmailForLookup(seconde) as string,
        nature: "pro",
      },
    });
    const jeu = {
      retirer: () => jouer(A.retirerAccesEspaceClientFormAction, base),
      couper: () => jouer(A.couperAccesEspaceClientFormAction, { ...base, confirme: "oui" }),
      adresse: () => changerAdresse(f.id, m.membreId, neuve()),
      inviter: () =>
        jouer(A.inviterEspaceClientFormAction, { ...base, adresseId, role: "lecteur" }),
    };
    const r = await pendantUneFacture(f.id, jeu[geste]);
    expect(r.erreur).toBeNull();
    expect((await lire(m.membreId)).retireLe).not.toBeNull();
  });
});

describe("effacement demandé pendant qu'une adresse nouvelle s'enregistre", () => {
  it.each([INVITER, {}])("l'accès est refermé, aucun e-mail ne part (%j)", async (plus) => {
    const f = await fiche();
    const [, m] = [await membre(f.id), await membre(f.id, "lecteur")];
    const email = neuve();
    const emailHash = hashEmailForLookup(email) as string;
    d.envois.length = 0;
    let changement: ReturnType<typeof changerAdresse> | null = null;
    await prisma.$transaction(async (tx) => {
      // Les lectures passent, l'écriture de l'adresse attend : la marque est donc déjà lue, absente.
      await tx.$executeRawUnsafe("LOCK TABLE client_contact_adresses IN SHARE MODE");
      changement = changerAdresse(f.id, m.membreId, email, plus);
      await attendreUnVerrou();
      await prisma.emailOpposition.create({
        data: { emailHash, source: "essai", effacementDemandeLe: new Date() } as never,
      });
      // L'adresse n'est pas encore visible : la demande ne trouve personne.
      expect(await fermerEspaceClientPourEmail(prisma as never, email)).toBe(0);
    });
    const r = await (changement as unknown as ReturnType<typeof changerAdresse>);
    await prisma.emailOpposition.deleteMany({ where: { emailHash } });
    expect(r.erreur).toMatch(/demandé l'effacement/);
    expect(d.envois).toEqual([]);
    const siens = await prisma.espaceClientMembre.findMany({
      where: { contactId: m.contactId },
      include: { liens: true },
    });
    expect(siens.filter((x) => x.retireLe === null)).toEqual([]);
    expect(siens.find((x) => x.emailHash === emailHash)?.retireMotif).toBe("effacement");
    expect(siens.flatMap((x) => x.liens).every((l) => l.revokedAt !== null)).toBe(true);
  });
});

// ── Les règles ajoutées par L4 ───────────────────────────────────────────────

describe("effacement demandé, adresse retirée, fiche archivée", () => {
  it("effacement demandé : ni nouveau lien, ni autre adresse, ni invitation", async () => {
    const f = await fiche();
    const [m, p] = [await membre(f.id), await personne(f.id)];
    await vieillirLiens(m.membreId);
    const empreintes = [m.email, p.email].map((e) => hashEmailForLookup(e) as string);
    await prisma.emailOpposition.createMany({
      data: empreintes.map((emailHash) => ({
        emailHash,
        source: "essai",
        effacementDemandeLe: new Date(),
      })) as never,
    });
    d.envois.length = 0;
    const base = { clientId: f.id, membreId: m.membreId };
    const email = `n-${randomUUID()}@exemple.invalid`;
    for (const r of [
      await jouer(A.renvoyerLienEspaceClientFormAction, base),
      await jouer(A.changerAdresseEspaceClientFormAction, { ...base, email, inviter: "oui" }),
      await jouer(A.inviterEspaceClientFormAction, {
        ...base,
        adresseId: p.adresseId,
        role: "lecteur",
      }),
    ]) {
      expect(r.erreur).toMatch(/demandé l'effacement/);
    }
    await prisma.emailOpposition.deleteMany({ where: { emailHash: { in: empreintes } } });
    expect(d.envois).toEqual([]);
  });

  it("effacement demandé depuis une AUTRE adresse de la personne : aucun nouveau lien", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    await vieillirLiens(m.membreId);
    const autre = `autre-${randomUUID()}@exemple.invalid`;
    const emailHash = hashEmailForLookup(autre) as string;
    await prisma.clientContactAdresse.create({
      data: { contactId: m.contactId, email: autre, emailHash, nature: "pro" },
    });
    await prisma.emailOpposition.create({
      data: { emailHash, source: "essai", effacementDemandeLe: new Date() } as never,
    });
    d.envois.length = 0;
    const r = await jouer(A.renvoyerLienEspaceClientFormAction, {
      clientId: f.id,
      membreId: m.membreId,
    });
    await prisma.emailOpposition.deleteMany({ where: { emailHash } });
    expect(r.erreur).toMatch(/demandé l'effacement/);
    expect(d.envois).toEqual([]);
  });

  it("adresse effacée : la liste le dit, et une nouvelle adresse répare l'accès", async () => {
    const f = await fiche();
    const m = await membre(f.id);
    await prisma.clientContactAdresse.update({
      where: { id: m.adresseId },
      data: { effaceLe: new Date() },
    });
    expect((await lireEspaceDeLaFiche(f.id)).membres[0]).toMatchObject({
      etat: "sans_adresse",
      email: null,
    });
    const email = neuve();
    // La fiche n'a plus d'adresse à laquelle comparer : l'administrateur confirme.
    const r = await changerAdresse(f.id, m.membreId, email, INVITER);
    expect(
      (await changerAdresse(f.id, m.membreId, email, { ...INVITER, ...cocher(r.url) })).message,
    ).toMatch(/Invitation envoyée/);
    expect(await lireSession(await connecter(jetonEnvoye() as string))).not.toBeNull();
  });

  it("fiche archivée : pas d'espace, aucune invitation", async () => {
    const f = await fiche();
    const p = await personne(f.id);
    await prisma.clientProfil.create({ data: { clientId: f.id, archiveLe: new Date() } as never });
    expect((await lireEspaceDeLaFiche(f.id)).ficheOuvrable).toBe(false);
    const champs = { clientId: f.id, adresseId: p.adresseId, role: "responsable" };
    expect((await jouer(A.inviterEspaceClientFormAction, champs)).erreur).toMatch(/archivée/);
    await prisma.clientProfil.delete({ where: { clientId: f.id } });
  });
});

// ── L'espace fermé ───────────────────────────────────────────────────────────

describe("espace fermé", () => {
  it.each(["eteint", "essai"])(
    "« %s » : listes lisibles, aucun e-mail, motif clair ; les autres gestes passent",
    async (etat) => {
      const f = await fiche();
      const [chef, autre] = [await membre(f.id), await membre(f.id, "lecteur")];
      const p = await personne(f.id);
      await vieillirLiens(autre.membreId);
      await reglerEspace(etat);
      d.envois.length = 0;
      const vue = await lireEspaceDeLaFiche(f.id);
      expect(vue.etat).toBe(etat === "eteint" ? "ferme" : "essai");
      expect(vue.membres).toHaveLength(2);
      const base = { clientId: f.id, membreId: autre.membreId };
      const avant = JSON.stringify(await lire(autre.membreId));
      for (const [geste, champs] of [
        [A.inviterEspaceClientFormAction, { ...base, adresseId: p.adresseId, role: "lecteur" }],
        [A.renvoyerLienEspaceClientFormAction, base],
        [
          A.changerAdresseEspaceClientFormAction,
          { ...base, email: `n-${randomUUID()}@exemple.invalid`, inviter: "oui" },
        ],
      ] as Array<[Action, Record<string, string>]>) {
        expect((await jouer(geste, champs)).erreur).toMatch(/espace client est fermé/);
      }
      expect(d.envois).toEqual([]);
      expect(JSON.stringify(await lire(autre.membreId))).toBe(avant);
      expect(await prisma.espaceClientMembre.count({ where: { clientId: f.id } })).toBe(2);

      const role = { ...base, role: "facturation" };
      expect((await jouer(A.changerRoleEspaceClientFormAction, role)).erreur).toBeNull();
      expect((await changerAdresse(f.id, autre.membreId, neuve())).erreur).toBeNull();
      const membreId = (await vivantDe(f.id, autre.contactId)).id;
      expect(
        (await jouer(A.retirerAccesEspaceClientFormAction, { ...base, membreId })).erreur,
      ).toBeNull();
      expect(d.envois).toEqual([]);
      expect((await lire(chef.membreId)).retireLe).toBeNull();
    },
  );
});

// ── La liste ─────────────────────────────────────────────────────────────────

describe("la liste", () => {
  it("états, dernière connexion, proposition du contact de facturation", async () => {
    const f = await fiche();
    await personne(f.id);
    const compta = await personne(f.id, undefined, { estContactFacturation: true });
    const vide = await lireEspaceDeLaFiche(f.id);
    expect(vide).toMatchObject({ aUnResponsable: false, propose: compta.adresseId, membres: [] });

    const [chef, parti] = [await membre(f.id), await membre(f.id, "lecteur")];
    await connecter(chef.lien);
    await prisma.clientContact.update({
      where: { id: parti.contactId },
      data: { statut: "parti" },
    });
    const vue = await lireEspaceDeLaFiche(f.id);
    const parId = new Map(vue.membres.map((m) => [m.id, m]));
    expect(vue.aUnResponsable).toBe(true);
    expect(parId.get(chef.membreId)).toMatchObject({
      nom: "Camille Dupré",
      role: "responsable",
      etat: "active",
      email: chef.email,
      derniereConnexionLe: expect.any(Date),
    });
    // Partie sans que son accès ait été retiré : il est déjà fermé, la liste le dit.
    expect(parId.get(parti.membreId)?.etat).toBe("fermee");
  });

  it("particulier : pas d'espace, et l'invitation est refusée", async () => {
    const f = await fiche({ type: "particulier" });
    const p = await personne(f.id);
    expect((await lireEspaceDeLaFiche(f.id)).ficheOuvrable).toBe(false);
    const r = await jouer(A.inviterEspaceClientFormAction, {
      clientId: f.id,
      adresseId: p.adresseId,
      role: "responsable",
    });
    expect(r.erreur).toMatch(/entreprise/);
  });
});

// ── Les deux rapports ────────────────────────────────────────────────────────

describe("rapports", () => {
  let n = 0;
  const numero = () => `${MARQUE}-${++n}`;
  let formationId = "";
  beforeAll(async () => {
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
      select: { id: true },
    });
    const f = await prisma.formation.create({
      data: {
        numero: MARQUE,
        slug: MARQUE,
        titre: "Formation d'essai",
        offreSiteId: offre.id,
        dureeHeures: 7,
      },
      select: { id: true },
    });
    formationId = f.id;
  });
  const session = (plus: Record<string, unknown>) =>
    prisma.trainingSession.create({
      data: {
        numero: numero(),
        titreSession: "Session d'essai",
        formationId,
        dateDebut: new Date("2026-11-02T08:00:00Z"),
        dateFin: new Date("2026-11-02T16:00:00Z"),
        modalite: "presentiel",
        montantHtCents: 100_000,
        nbParticipantsPrevus: 5,
        ...plus,
      } as never,
      select: { id: true, numero: true },
    });
  const inscrire = async (
    sessionId: string,
    plus: {
      nom: string;
      entreprise?: string;
      domaine?: string;
      inscription?: object;
      efface?: boolean;
    },
  ) => {
    const t = await prisma.trainee.create({
      data: {
        nom: plus.nom,
        prenom: "Alix",
        email: `${MARQUE}-${++n}@${plus.domaine ?? "ailleurs.invalid"}`,
        entreprise: plus.entreprise ?? null,
        deletedAt: plus.efface ? new Date() : null,
      },
    });
    return prisma.enrollment.create({
      data: { sessionId, traineeId: t.id, ...plus.inscription } as never,
      select: { id: true },
    });
  };
  /** Un SIREN au hasard, clé de contrôle juste : la règle commune ignore les autres. */
  const sirenValide = (): string => {
    const debut = String(10_000_000 + Math.floor(Math.random() * 8e7));
    const somme = [...debut].reduce((t, c, i) => {
      const v = Number(c) * (i % 2 === 1 ? 2 : 1);
      return t + (v > 9 ? v - 9 : v);
    }, 0);
    return `${debut}${(10 - (somme % 10)) % 10}`;
  };
  const facture = (plus: Record<string, unknown>) =>
    prisma.factureFormation.create({
      data: {
        numero: numero(),
        destinataire: "entreprise",
        destinataireNom: "Autre société",
        montantHtCents: 1000,
        statut: "emise",
        emiseAt: new Date("2026-11-03"),
        ...plus,
      } as never,
      select: { id: true, numero: true },
    });

  it("inscriptions inter sans entreprise : seulement les plausibles, avec leur raison", async () => {
    const domaine = `d-${randomUUID().slice(0, 8)}.fr`;
    const f = await fiche({ raisonSociale: `Société Éclair ${MARQUE} SAS` });
    await personne(f.id, `daf@${domaine}`);
    await personne(f.id, `perso-${randomUUID()}@gmail.com`);
    const autre = await fiche();
    const inter = await session({ interEntreprises: true });
    const interDeF = await session({ interEntreprises: true, clientId: f.id });
    const intra = await session({ interEntreprises: false, clientId: f.id });

    await inscrire(inter.id, { nom: "ParNom", entreprise: `eclair ${MARQUE}` });
    await inscrire(inter.id, { nom: "ParDomaine", domaine });
    await inscrire(interDeF.id, { nom: "ParSession" });
    // Écartés.
    await inscrire(inter.id, { nom: "Inconnu" });
    await inscrire(inter.id, { nom: "Gmail", domaine: "gmail.com" });
    await inscrire(inter.id, { nom: "Rattache", domaine, inscription: { clientId: autre.id } });
    await inscrire(inter.id, { nom: "Efface", domaine, efface: true });
    await inscrire(inter.id, { nom: "Cpf", domaine, inscription: { financementType: "cpf" } });
    await inscrire(intra.id, { nom: "Intra", domaine });

    const { inscriptions } = await lireRapportsEspaceClient(f.id);
    expect(inscriptions.lignes.map((l) => [l.personne, l.raison]).sort()).toEqual([
      ["Alix ParDomaine", "même fin d'adresse e-mail que la fiche"],
      ["Alix ParNom", "nom d'entreprise identique"],
      ["Alix ParSession", "session au nom de cette entreprise"],
    ]);
    // Lire ne rattache rien.
    expect(await prisma.enrollment.count({ where: { sessionId: inter.id, clientId: f.id } })).toBe(
      0,
    );
  });

  it("pièces non rattachées : fiche absorbée sans même SIREN, factures sans client", async () => {
    const siren = sirenValide();
    const f = await fiche({ siren });
    const [memeSiren, sansSiren] = [await fiche({ siren }), await fiche()];
    for (const [absorbeId, avant] of [
      [memeSiren.id, siren],
      [sansSiren.id, null],
    ] as const) {
      await prisma.clientFusion.create({
        data: {
          absorbeId,
          absorbantId: f.id,
          parAdminId: ADMIN,
          motif: "essai de rapport",
          sirenAbsorbeAvant: avant,
        },
      });
    }
    await facture({ clientId: memeSiren.id });
    const horsEspace = await facture({ clientId: sansSiren.id });
    await facture({ clientId: sansSiren.id, statut: "brouillon" });
    await facture({ clientId: f.id });

    const parSiret = await facture({ destinataireSiret: `${siren}00011` });
    const parNom = await facture({ destinataireNom: f.raisonSociale.toUpperCase() });
    await facture({});
    const inter = await session({ interEntreprises: true, clientId: f.id });
    const intra = await session({ interEntreprises: false, clientId: f.id });
    const parSession = await facture({ sessionId: inter.id });
    // Visible dans l'espace : l'entreprise est le client de la session intra.
    await facture({ sessionId: intra.id, destinataireNom: f.raisonSociale });
    const convention = await prisma.documentGenere.create({
      data: {
        type: "convention",
        numero: numero(),
        sessionId: inter.id,
        hashSha256: "0".repeat(64),
        suppressionPrevueAt: new Date("2031-01-01"),
      },
      select: { numero: true },
    });

    const { pieces } = await lireRapportsEspaceClient(f.id);
    expect(pieces.lignes.map((l) => l.numero).sort()).toEqual(
      [horsEspace, parSiret, parNom, parSession, convention].map((x) => x.numero).sort(),
    );
    expect(pieces.lignes.find((l) => l.numero === horsEspace.numero)?.raison).toMatch(/fusionnée/);
  });

  const devis = (clientId: string) =>
    prisma.devis.create({
      data: {
        numero: numero(),
        clientId,
        statut: "envoye",
        lignes: [],
        mentionTva: "Essai",
        dateValidite: new Date("2027-01-01"),
        montantTotalHtCents: 1000,
      } as never,
      select: { id: true, numero: true },
    });
  const convention = (plus: Record<string, unknown>) =>
    prisma.documentGenere.create({
      data: {
        type: "convention",
        numero: numero(),
        hashSha256: "0".repeat(64),
        suppressionPrevueAt: new Date("2031-01-01"),
        ...plus,
      } as never,
      select: { numero: true },
    });
  const fusionner = (absorbeId: string, absorbantId: string, sirenAbsorbeAvant: string | null) =>
    prisma.clientFusion.create({
      data: { absorbeId, absorbantId, parAdminId: ADMIN, motif: "essai", sirenAbsorbeAvant },
    });
  const raisons = async (clientId: string) =>
    new Map(
      (await lireRapportsEspaceClient(clientId)).pieces.lignes.map((l) => [l.numero, l.raison]),
    );

  it("session sans client, trouvée par son devis : c'est le devis qui est nommé", async () => {
    const f = await fiche();
    const dv = await devis(f.id);
    const lien = /liée au devis de cette entreprise/;
    for (const interEntreprises of [true, false]) {
      const s = await session({ interEntreprises, devisId: dv.id });
      const c = await convention({ sessionId: s.id });
      expect((await raisons(f.id)).get(c.numero)).toMatch(lien);
    }
    const inter = await session({ interEntreprises: true, devisId: dv.id });
    const fa = await facture({ sessionId: inter.id });
    expect((await raisons(f.id)).get(fa.numero)).toMatch(lien);
  });

  it("en inter, le devis de la session n'écarte ni ne prouve : seule la facture parle", async () => {
    const [f, autre] = [await fiche({ raisonSociale: `Orme ${MARQUE}` }), await fiche()];
    const dv = await devis(autre.id);
    const inter = await session({ interEntreprises: true, devisId: dv.id });
    const parNom = await facture({ sessionId: inter.id, destinataireNom: `ORME ${MARQUE}` });
    expect((await raisons(f.id)).get(parNom.numero)).toMatch(/même nom de destinataire/);
    // En intra, le devis d'une autre entreprise l'emporte sur le nom.
    const intra = await session({ interEntreprises: false, devisId: dv.id });
    const ecartee = await facture({ sessionId: intra.id, destinataireNom: `ORME ${MARQUE}` });
    // Au nom de l'autre société : elle n'est pas signalée ici.
    const alAutre = await facture({ sessionId: inter.id, destinataireNom: autre.raisonSociale });
    const vues = await raisons(f.id);
    expect(vues.has(ecartee.numero)).toBe(false);
    expect(vues.has(alAutre.numero)).toBe(false);
  });

  it("pièces sans client d'une fiche absorbée refusée, par session, devis ou mission", async () => {
    const [siren, ancien] = [sirenValide(), sirenValide()];
    const f = await fiche({ siren });
    const refusee = await fiche({ siren: ancien });
    const tierce = await fiche();
    await fusionner(refusee.id, f.id, ancien);
    const dv = await devis(refusee.id);
    const mission = await prisma.auditMission.create({
      data: {
        numero: numero(),
        clientId: refusee.id,
        titre: "Audit d'essai",
        dateDebut: new Date("2026-11-02"),
        dateFin: new Date("2026-11-03"),
        montantHtCents: 1000,
      } as never,
      select: { id: true },
    });
    const [intra, inter, parDevis] = [
      await session({ interEntreprises: false, clientId: refusee.id }),
      await session({ interEntreprises: true, clientId: refusee.id }),
      await session({ interEntreprises: false, devisId: dv.id }),
    ];
    const chezTierce = await session({ interEntreprises: false, clientId: tierce.id });
    const attendues = [
      await facture({ devisId: dv.id }),
      await facture({ auditMissionId: mission.id }),
      await facture({ sessionId: intra.id }),
      await facture({ sessionId: inter.id }),
      await facture({ sessionId: inter.id, destinataireSiret: `${ancien}00011` }),
      await facture({ devisId: dv.id, destinataireSiret: `${ancien}00011` }),
      await convention({ sessionId: intra.id }),
      await convention({ sessionId: inter.id }),
      await convention({ sessionId: parDevis.id }),
    ];
    const ecartees = [
      await facture({ devisId: dv.id, destinataireSiret: `${sirenValide()}00011` }),
      await facture({ devisId: dv.id, sessionId: chezTierce.id }),
    ];
    const vues = await raisons(f.id);
    for (const p of attendues) {
      expect(vues.get(p.numero)).toMatch(/fiche fusionnée « .* » : SIREN différent, sans client/);
    }
    for (const p of ecartees) expect(vues.has(p.numero)).toBe(false);
    await prisma.factureFormation.deleteMany({ where: { auditMissionId: mission.id } });
    await prisma.auditMission.delete({ where: { id: mission.id } });
  });

  it("fiche absorbée refusée : la vraie cause est dite", async () => {
    const siren = sirenValide();
    const f = await fiche({ siren });
    const cas = [
      ["sans SIREN avant", await fiche({ siren }), null, /n'avait pas de SIREN avant la fusion$/],
      ["autre SIREN", await fiche({ siren: sirenValide() }), sirenValide(), /: SIREN différent$/],
      ["particulier", await fiche({ type: "particulier" }), null, /c'était un particulier$/],
    ] as const;
    for (const [, absorbee, avant] of cas) await fusionner(absorbee.id, f.id, avant);
    // Même SIREN, mais absorbée par la fiche au SIREN différent : c'est celle-là qui bloque.
    const enChaine = await fiche({ siren });
    await fusionner(enChaine.id, cas[1][1].id, siren);
    const attendus: Array<[string, RegExp]> = [];
    for (const [, absorbee, , motif] of cas) {
      attendus.push([(await devis(absorbee.id)).numero, motif]);
    }
    attendus.push([(await devis(enChaine.id)).numero, /même SIREN, mais venue par une autre/]);
    const vues = await raisons(f.id);
    for (const [n, motif] of attendus) expect(vues.get(n)).toMatch(motif);

    const sansSiren = await fiche();
    const absorbee = await fiche({ siren });
    await fusionner(absorbee.id, sansSiren.id, siren);
    const dv = await devis(absorbee.id);
    expect((await raisons(sansSiren.id)).get(dv.numero)).toMatch(/ouverte n'a pas de SIREN$/);
  });

  it("session au nom de l'entreprise, stagiaire d'une autre : son entreprise est écrite", async () => {
    const f = await fiche();
    const inter = await session({ interEntreprises: true, clientId: f.id });
    await inscrire(inter.id, { nom: "Autre", entreprise: " Menuiserie Bois " });
    await inscrire(inter.id, { nom: "Vide", entreprise: "  " });
    const { inscriptions } = await lireRapportsEspaceClient(f.id);
    expect(new Map(inscriptions.lignes.map((l) => [l.personne, l.raison]))).toEqual(
      new Map([
        [
          "Alix Autre",
          "session au nom de cette entreprise, mais le stagiaire indique « Menuiserie Bois »",
        ],
        ["Alix Vide", "session au nom de cette entreprise"],
      ]),
    );
  });

  describe("lecture par pages", () => {
    /** `n` inscriptions sans intérêt, plus récentes que tout le reste. */
    async function noyer(sessionId: string, n: number, inscription: object = {}) {
      const lot = numero();
      await prisma.trainee.createMany({
        data: Array.from({ length: n }, (_, i) => ({
          nom: "Bruit",
          prenom: "Alix",
          email: `${lot}-${i}@bruit.invalid`,
        })),
      });
      const ids = await prisma.trainee.findMany({
        where: { email: { startsWith: `${lot}-` } },
        select: { id: true },
      });
      await prisma.enrollment.createMany({
        // Toutes à la même date : l'ordre se départage sur l'identifiant, sans saut ni doublon.
        data: ids.map((t) => ({
          sessionId,
          traineeId: t.id,
          createdAt: new Date("2030-01-01"),
          ...inscription,
        })) as never,
      });
    }

    it("une inscription ancienne se trouve derrière plus d'une page, sans doublon", async () => {
      const f = await fiche({ raisonSociale: `Tilleul ${MARQUE}` });
      const inter = await session({ interEntreprises: true });
      await inscrire(inter.id, { nom: "Ancien", entreprise: `tilleul ${MARQUE}` });
      await noyer(inter.id, 1_050);
      const { inscriptions } = await lireRapportsEspaceClient(f.id);
      expect(inscriptions.lignes.map((l) => l.personne)).toEqual(["Alix Ancien"]);
      expect(inscriptions).toMatchObject({ total: 1, borne: false });
    });

    it("le plafond de sécurité arrête la lecture, et se dit ; pile au plafond, il se tait", async () => {
      const f = await fiche();
      const inter = await session({ interEntreprises: true, clientId: f.id });
      for (let i = 0; i < 7; i++) await inscrire(inter.id, { nom: `N${i}` });
      const n = await prisma.enrollment.count({
        where: {
          clientId: null,
          session: { interEntreprises: true },
          trainee: { deletedAt: null },
          facturesFormation: { none: { destinataire: "stagiaire" } },
          financementType: null,
        },
      });
      const juste = await lireRapportsEspaceClient(f.id, { page: 100, plafond: n });
      expect(juste.inscriptions).toMatchObject({ total: 7, borne: false, plafond: n });
      const court = await lireRapportsEspaceClient(f.id, { page: 3, plafond: 5 });
      expect(court.inscriptions).toMatchObject({ total: 5, borne: true, plafond: 5 });
      const parPetites = await lireRapportsEspaceClient(f.id, { page: 3, plafond: 7 });
      expect(parPetites.inscriptions.total).toBe(7);
    });

    it("places financées par la personne : écartées par la requête, elles n'usent pas le plafond", async () => {
      const f = await fiche();
      const inter = await session({ interEntreprises: true, clientId: f.id });
      const cpf = await session({
        interEntreprises: true,
        clientId: f.id,
        financementType: "france_travail",
      });
      await inscrire(inter.id, { nom: "Utile" });
      await inscrire(cpf.id, { nom: "Employeur", inscription: { financementType: "opco" } });
      const facturee = await inscrire(inter.id, { nom: "Payeur" });
      await facture({
        sessionId: inter.id,
        enrollmentId: facturee.id,
        destinataire: "stagiaire",
      });
      await noyer(inter.id, 10, { financementType: "cpf" });
      await noyer(cpf.id, 10);
      const { inscriptions } = await lireRapportsEspaceClient(f.id, { page: 2, plafond: 2 });
      expect(inscriptions.lignes.map((l) => l.personne).sort()).toEqual([
        "Alix Employeur",
        "Alix Utile",
      ]);
    });
  });

  it("bornés, et vides pour une fiche sans espace", async () => {
    const f = await fiche();
    const inter = await session({ interEntreprises: true, clientId: f.id });
    for (let i = 0; i < 23; i++) await inscrire(inter.id, { nom: `N${i}` });
    const { inscriptions } = await lireRapportsEspaceClient(f.id);
    expect(inscriptions.lignes).toHaveLength(20);
    expect(inscriptions.total).toBe(23);
    const p = await fiche({ type: "particulier" });
    expect(await lireRapportsEspaceClient(p.id)).toMatchObject({
      inscriptions: { lignes: [], total: 0 },
      pieces: { lignes: [], total: 0 },
    });
  });
});
