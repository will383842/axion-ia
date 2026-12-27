/**
 * « Défaire » dans une CHAÎNE de fusions (A dans B, puis B dans C), contre un vrai Postgres migré : le
 * journal de la seconde fusion liste aussi ce qui venait de A. Un élément déjà rendu, ou parti ailleurs,
 * ne doit plus jamais bouger ; ni une personne, ni une prestation, ni un rendez-vous, ni un accès de
 * l'espace client ne change d'entreprise par erreur. Sans `DATABASE_URL`, il ÉCHOUE. Rangé ici, à côté
 * des autres tests de fusion, car Gate D joue ce dossier.
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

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
const { hacherToken } = await import("../../../src/server/qualiopi/tokens/hacher-token");
const { hashEmailForLookup } = await import("../../../src/lib/security/email-hash");
const { dansLaTransaction } = await import("../../../src/features/dossier-client/base");
const { fusionnerFiches } = await import("../../../src/features/dossier-client/fusionner");
const { defaireFusion } = await import("../../../src/features/dossier-client/defaire-fusion");
const { verrouillerAvantDefusion } =
  await import("../../../src/features/dossier-client/couper-acces-espace-client");
const { deplacerRencontre } = await import("../../../src/features/dossier-client/deplacer");
const { validerRattachement } = await import("../../../src/features/dossier-client/rattacher");

const MARQUE = `defaire-chaine-${Date.now()}`;
const DEMAIN = new Date(Date.now() + 86_400_000);
const clients: string[] = [];
let parAdminId = "";

beforeAll(async () => {
  const a = await prisma.adminUser.create({
    data: { name: "Test", email: `${MARQUE}@example.invalid`, passwordHash: "x" },
    select: { id: true },
  });
  parAdminId = a.id;
});

const creerRencontre = async (data: { clientId?: string; projetId?: string; propose?: string }) => {
  const r = await prisma.rencontre.create({
    data: {
      source: "agenda",
      type: "visio",
      titre: MARQUE,
      statut: "tenu",
      clientId: data.clientId ?? null,
      projetId: data.projetId ?? null,
      clientProposeId: data.propose ?? null,
      motifProposition: data.propose ? "email_calendly" : null,
      rattachementStatut: data.propose ? "propose" : "valide",
    },
    select: { id: true },
  });
  return r.id;
};

/** Une fiche avec une personne et une prestation ; `rdv` : avec tout ce qu'un rendez-vous porte. */
async function fiche(rdv: boolean) {
  const { id } = await prisma.client.create({
    data: { numero: `T-${randomUUID().slice(0, 20)}`, type: "entreprise", raisonSociale: MARQUE },
    select: { id: true },
  });
  clients.push(id);
  const { id: contactId } = await prisma.clientContact.create({
    data: { clientId: id, nom: MARQUE, origine: "saisie" },
    select: { id: true },
  });
  const { id: projetId } = await prisma.projet.create({
    data: { numero: `T-${randomUUID().slice(0, 30)}`, clientId: id, titre: MARQUE },
    select: { id: true },
  });
  await prisma.projetContact.create({
    data: { projetId, contactId, clientId: id, role: "decideur" },
  });
  await prisma.questionnaireCadrage.create({
    data: {
      projetId,
      clientId: id,
      contactDestinataireId: contactId,
      version: 1,
      mode: "a_copier",
      statut: "brouillon",
      genereLe: new Date(),
    },
  });
  await prisma.emailManuel.create({
    data: {
      cleIdempotence: randomUUID(),
      entiteType: "Client",
      entiteId: id,
      clientId: id,
      contactId,
      projetId,
      destinataireChiffre: "x",
      destinataireHash: hacherToken(randomUUID()),
      expediteurNom: MARQUE,
      objet: MARQUE,
      corpsSource: MARQUE,
      ecritParNom: MARQUE,
    },
  });
  if (!rdv) return { id, contactId, projetId, rencontreId: null, proposeeId: null };

  const rencontreId = await creerRencontre({ clientId: id, projetId });
  // Une personne non identifiée et un fait d'entreprise : aucune clé ne les emmène, le code seul le fait.
  const participant = { rencontreId, clientId: id, nomAffiche: MARQUE, role: "client" as const };
  await prisma.rencontreParticipant.createMany({
    data: [{ ...participant, contactId }, participant],
  });
  await prisma.emailSuivi.create({ data: { rencontreId, clientId: id, contactId } });
  const fait = {
    clientId: id,
    type: "besoin",
    cle: "former",
    enonce: "x",
    certitude: "dit_explicitement",
    confiance: "haute",
    source: "dictee",
    rencontreId,
    constateLe: new Date(),
    statut: "valide",
  } as const;
  await prisma.fait.createMany({
    data: [
      { ...fait, portee: "projet", projetId, contactSujetId: contactId },
      { ...fait, portee: "entreprise" },
    ],
  });
  return {
    id,
    contactId,
    projetId,
    rencontreId,
    proposeeId: await creerRencontre({ propose: id }),
  };
}
type Fiche = Awaited<ReturnType<typeof fiche>>;

/** Sur quelles fiches sont les éléments partis de `f`, famille par famille. */
async function emplacements(f: Fiche): Promise<Record<string, (string | null)[]>> {
  const select = { clientId: true } as const;
  const duProjet = { where: { projetId: f.projetId }, select };
  const lignes: Record<string, { clientId: string | null }[]> = {
    personnes: await prisma.clientContact.findMany({ where: { id: f.contactId }, select }),
    prestations: await prisma.projet.findMany({ where: { id: f.projetId }, select }),
    roles: await prisma.projetContact.findMany(duProjet),
    questionnaires: await prisma.questionnaireCadrage.findMany(duProjet),
    emails: await prisma.emailManuel.findMany(duProjet),
  };
  if (f.rencontreId !== null && f.proposeeId !== null) {
    const duRdv = { where: { rencontreId: f.rencontreId }, select };
    lignes["rencontres"] = await prisma.rencontre.findMany({
      where: { id: f.rencontreId },
      select,
    });
    lignes["participants"] = await prisma.rencontreParticipant.findMany(duRdv);
    lignes["faits"] = await prisma.fait.findMany(duRdv);
    lignes["suivis"] = await prisma.emailSuivi.findMany(duRdv);
    const p = await prisma.rencontre.findUniqueOrThrow({ where: { id: f.proposeeId } });
    lignes["propositions"] = [{ clientId: p.clientProposeId }];
  }
  return Object.fromEntries(
    Object.entries(lignes).map(([k, v]) => [k, [...new Set(v.map((l) => l.clientId))]]),
  );
}

/** Tout ce qui est parti de `f` est sur la fiche `ou`, et rien n'a disparu. */
async function toutEstSur(f: Fiche, ou: Fiche): Promise<void> {
  const lus = await emplacements(f);
  expect(lus).toEqual(Object.fromEntries(Object.keys(lus).map((k) => [k, [ou.id]])));
}

const chezElles = async (...fiches: Fiche[]) => {
  for (const f of fiches) await toutEstSur(f, f);
};

const fusionner = async (absorbee: Fiche, absorbante: Fiche) =>
  (
    await fusionnerFiches(prisma, {
      absorbeeId: absorbee.id,
      absorbanteId: absorbante.id,
      motif: "Même client, deux fiches de test",
      parAdminId,
      reporterSiren: false,
    })
  ).fusionId;

const defaire = (fusionId: string, db: Parameters<typeof defaireFusion>[0] = prisma) =>
  defaireFusion(db, { fusionId, motif: "Fusion de test à défaire", parAdminId });

async function chaine(rdv: boolean) {
  const [a, b, c] = [await fiche(rdv), await fiche(rdv), await fiche(rdv)];
  const aDansB = await fusionner(a, b);
  const bDansC = await fusionner(b, c);
  for (const f of [a, b, c]) await toutEstSur(f, c);
  return { a, b, c, aDansB, bDansC };
}

const ficheDuRdv = async (id: string) =>
  (await prisma.rencontre.findUniqueOrThrow({ where: { id } })).clientId;

const acces = () => ({ tokenHash: hacherToken(randomUUID()), expiresAt: DEMAIN });
async function inviter(ou: Fiche, personne: Fiche): Promise<string> {
  const m = await prisma.espaceClientMembre.create({
    data: {
      clientId: ou.id,
      contactId: personne.contactId,
      emailHash: hashEmailForLookup(`${randomUUID()}@example.invalid`) as string,
      role: "responsable",
      liens: { create: { ...acces(), nature: "invitation" } },
      sessions: { create: acces() },
    },
    select: { id: true },
  });
  return m.id;
}
const membre = (id: string) =>
  prisma.espaceClientMembre.findUniqueOrThrow({
    where: { id },
    include: { liens: true, sessions: true },
  });
const COUPE = {
  retireLe: expect.any(Date),
  retireMotif: "fusion",
  liens: [{ revokedAt: expect.any(Date) }],
  sessions: [{ revokedAt: expect.any(Date) }],
};
const OUVERT = { retireLe: null, liens: [{ revokedAt: null }], sessions: [{ revokedAt: null }] };

/** `replica`, limité à la transaction : les journaux sont en ajout seul. Rien d'autre n'est touché. */
afterAll(async () => {
  try {
    verifierBaseJetable();
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      const deLaFiche = { where: { clientId: { in: clients } } };
      const membres = { where: { membre: { clientId: { in: clients } } } };
      const rdv = await tx.rencontre.findMany({ where: { titre: MARQUE }, select: { id: true } });
      const desRdv = { where: { rencontreId: { in: rdv.map((r) => r.id) } } };
      const projets = await tx.projet.findMany({ ...deLaFiche, select: { id: true } });
      const faits = await tx.fait.findMany({ ...deLaFiche, select: { id: true } });
      const fusions = { fusion: { absorbeId: { in: clients } } };
      await tx.espaceClientLien.deleteMany(membres);
      await tx.espaceClientSession.deleteMany(membres);
      await tx.espaceClientMembre.deleteMany(deLaFiche);
      await tx.emailManuel.deleteMany(deLaFiche);
      await tx.emailSuivi.deleteMany(desRdv);
      await tx.faitEvenement.deleteMany({ where: { faitId: { in: faits.map((f) => f.id) } } });
      await tx.fait.deleteMany(deLaFiche);
      await tx.rencontreRattachementEvenement.deleteMany(desRdv);
      await tx.rencontreParticipant.deleteMany(desRdv);
      await tx.rencontre.deleteMany({ where: { titre: MARQUE } });
      await tx.questionnaireCadrage.deleteMany(deLaFiche);
      await tx.projetContact.deleteMany(deLaFiche);
      await tx.projetEvenement.deleteMany({
        where: { projetId: { in: projets.map((p) => p.id) } },
      });
      await tx.projet.deleteMany(deLaFiche);
      await tx.clientFusionElement.deleteMany({ where: fusions });
      await tx.clientFusion.deleteMany({ where: fusions.fusion });
      await tx.clientContact.deleteMany(deLaFiche);
      await tx.client.deleteMany({ where: { id: { in: clients } } });
      await tx.adminUser.deleteMany({ where: { id: parAdminId } });
    });
    expect(await prisma.client.count({ where: { id: { in: clients } } })).toBe(0);
  } finally {
    await prisma.$disconnect();
  }
});

describe.each([
  { quoi: "personnes et prestations seules", rdv: false },
  { quoi: "avec rendez-vous, faits et propositions", rdv: true },
])("A dans B, puis B dans C : $quoi", ({ rdv }) => {
  it("défaire la première, puis la seconde : chacun retourne chez soi", async () => {
    const s = await chaine(rdv);
    await defaire(s.aDansB);
    await toutEstSur(s.a, s.a);
    await toutEstSur(s.b, s.c);

    const rendus = await defaire(s.bDansC);
    await chezElles(s.a, s.b, s.c);
    expect(rendus).toEqual({
      contacts: 1,
      projets: 1,
      rencontres: rdv ? 1 : 0,
      nonRendus: rdv ? 3 : 2,
    });
  });

  it("défaire la seconde, puis la première : chacun retourne chez soi", async () => {
    const s = await chaine(rdv);
    const rendus = await defaire(s.bDansC);
    expect(rendus).toEqual({ contacts: 2, projets: 2, rencontres: rdv ? 2 : 0, nonRendus: 0 });
    await toutEstSur(s.a, s.b);
    await toutEstSur(s.b, s.b);

    await defaire(s.aDansB);
    await chezElles(s.a, s.b, s.c);
  });

  it("A rendue, puis fusionnée directement dans C : défaire B dans C ne l'emmène pas", async () => {
    const s = await chaine(rdv);
    await defaire(s.aDansB);
    const aDansC = await fusionner(s.a, s.c);
    await defaire(s.bDansC);
    await toutEstSur(s.a, s.c);
    await toutEstSur(s.b, s.b);
    await defaire(aDansC);
    await chezElles(s.a, s.b, s.c);
  });
});

/** Une suite de fusions et de « Défaire » : la position des fiches ne dit plus qui vient d'où. */
describe.each([
  { quoi: "personnes et prestations seules", rdv: false },
  { quoi: "avec rendez-vous, faits et propositions", rdv: true },
])("l'appartenance se lit dans le journal : $quoi", ({ rdv }) => {
  it("C fusionnée dans A, déjà rendue : défaire B dans C n'emporte rien de A", async () => {
    const s = await chaine(rdv);
    await defaire(s.aDansB);
    await fusionner(s.c, s.a);
    const rendus = await defaire(s.bDansC);
    await toutEstSur(s.a, s.a);
    await toutEstSur(s.b, s.b);
    await toutEstSur(s.c, s.a);
    // La personne, la prestation (et le rendez-vous) de A : listés, déjà chez elle.
    expect(rendus).toEqual({
      contacts: 1,
      projets: 1,
      rencontres: rdv ? 1 : 0,
      nonRendus: rdv ? 3 : 2,
    });
  });

  it("trois fusions défaites dans l'ordre inverse : chacun retourne chez soi", async () => {
    const s = await chaine(rdv);
    const d = await fiche(rdv);
    const cDansD = await fusionner(s.c, d);
    await defaire(cDansD);
    await defaire(s.bDansC);
    expect(await defaire(s.aDansB)).toMatchObject({ contacts: 1, projets: 1, nonRendus: 0 });
    await chezElles(s.a, s.b, s.c, d);
  });

  it("B rendue, puis fusionnée dans D qui avait absorbé C : défaire A dans B rend A", async () => {
    const s = await chaine(rdv);
    const d = await fiche(rdv);
    await fusionner(s.c, d);
    await defaire(s.bDansC);
    const bDansD = await fusionner(s.b, d);
    expect(await defaire(s.aDansB)).toMatchObject({ contacts: 1, projets: 1, nonRendus: 0 });
    await toutEstSur(s.a, s.a);
    for (const f of [s.b, s.c, d]) await toutEstSur(f, d);
    await defaire(bDansD);
    await toutEstSur(s.b, s.b);
  });

  it("D fusionnée dans B, déjà rendue : défaire C dans D n'emporte ni A ni B", async () => {
    const s = await chaine(rdv);
    const d = await fiche(rdv);
    const cDansD = await fusionner(s.c, d);
    await defaire(s.bDansC);
    await fusionner(d, s.b);
    await defaire(cDansD);
    for (const f of [s.a, s.b, d]) await toutEstSur(f, s.b);
    await toutEstSur(s.c, s.c);
  });

  it("C fusionnée dans B après avoir rendu B : défaire A dans B rend tout à A", async () => {
    const s = await chaine(rdv);
    await defaire(s.bDansC);
    await fusionner(s.c, s.b);
    await defaire(s.aDansB);
    await toutEstSur(s.a, s.a);
    for (const f of [s.b, s.c]) await toutEstSur(f, s.b);
  });
});

it("un rendez-vous sans prestation revient aussi, après trois fusions défaites à l'envers", async () => {
  const [a, b, c, d] = [
    await fiche(false),
    await fiche(false),
    await fiche(false),
    await fiche(false),
  ];
  const rencontreId = await creerRencontre({ clientId: a.id });
  const fusions = [await fusionner(a, b), await fusionner(b, c), await fusionner(c, d)];
  for (const f of fusions.reverse()) await defaire(f);
  expect(await ficheDuRdv(rencontreId)).toBe(a.id);
  await chezElles(a, b, c, d);
});

describe("défaire A dans B alors que tout est sur C", () => {
  it("le journal du rendez-vous dit d'où il part vraiment", async () => {
    const s = await chaine(true);
    await defaire(s.aDansB);
    const retour = await prisma.rencontreRattachementEvenement.findMany({
      where: {
        rencontreId: { in: [s.a.rencontreId as string, s.a.proposeeId as string] },
        nouveauClientId: s.a.id,
        ancienClientId: { not: null },
      },
      select: { action: true, ancienClientId: true },
      orderBy: { action: "asc" },
    });
    expect(retour).toHaveLength(2);
    expect(retour).toEqual(
      expect.arrayContaining([
        { action: "annule", ancienClientId: s.c.id },
        { action: "propose", ancienClientId: s.c.id },
      ]),
    );
  });

  it("un fait à rendre cite une personne de C : refus clair, rien ne bouge", async () => {
    const s = await chaine(true);
    await prisma.fait.updateMany({
      where: { rencontreId: s.a.rencontreId, portee: "entreprise" },
      data: { contactSujetId: s.c.contactId },
    });
    await expect(defaire(s.aDansB)).rejects.toThrow(/un fait à rendre cite une personne/);
    await toutEstSur(s.a, s.c);
  });
});

describe("un rendez-vous déplacé à la main depuis la fusion", () => {
  it("vers une autre entreprise : « Défaire » ne le reprend pas", async () => {
    const [a, b, x] = [await fiche(false), await fiche(false), await fiche(false)];
    const rencontreId = await creerRencontre({ clientId: a.id });
    const aDansB = await fusionner(a, b);
    await deplacerRencontre(prisma, { rencontreId, versClientId: x.id, parAdminId });
    expect(await defaire(aDansB)).toMatchObject({ rencontres: 0 });
    const r = await prisma.rencontre.findUniqueOrThrow({ where: { id: rencontreId } });
    expect(r.clientId).toBe(x.id);
    await chezElles(a, b, x);
  });

  it("rendu à A, puis rangé sur C à la main : défaire B dans C ne l'emmène pas chez B", async () => {
    const [a, b, c] = [await fiche(false), await fiche(false), await fiche(false)];
    const rencontreId = await creerRencontre({ clientId: a.id });
    const aDansB = await fusionner(a, b);
    const bDansC = await fusionner(b, c);
    await defaire(aDansB);
    await deplacerRencontre(prisma, { rencontreId, versClientId: c.id, parAdminId });
    await defaire(bDansC);
    const r = await prisma.rencontre.findUniqueOrThrow({ where: { id: rencontreId } });
    expect(r.clientId).toBe(c.id);
  });
});

describe("un rendez-vous placé à la main reste où cette personne l'a mis", () => {
  const trois = async () => [await fiche(false), await fiche(false), await fiche(false)] as const;

  it("déplacé vers X, puis X fusionnée dans B : seule la fusion de X le rend, à X", async () => {
    const [a, b, x] = await trois();
    const rencontreId = await creerRencontre({ clientId: a.id });
    const aDansB = await fusionner(a, b);
    await deplacerRencontre(prisma, { rencontreId, versClientId: x.id, parAdminId });
    const xDansB = await fusionner(x, b);
    expect(await defaire(aDansB)).toMatchObject({ rencontres: 0, nonRendus: 1 });
    expect(await ficheDuRdv(rencontreId)).toBe(b.id);
    expect(await defaire(xDansB)).toMatchObject({ rencontres: 1, nonRendus: 0 });
    expect(await ficheDuRdv(rencontreId)).toBe(x.id);
  });

  it("déplacé ailleurs puis remis sur la fiche restée : il y reste", async () => {
    const [a, b, x] = await trois();
    const rencontreId = await creerRencontre({ clientId: a.id });
    const aDansB = await fusionner(a, b);
    await deplacerRencontre(prisma, { rencontreId, versClientId: x.id, parAdminId });
    await deplacerRencontre(prisma, { rencontreId, versClientId: b.id, parAdminId });
    await defaire(aDansB);
    expect(await ficheDuRdv(rencontreId)).toBe(b.id);
    await chezElles(a, b, x);
  });

  it("déplacé AVANT la fusion : la fusion l'a emmené, « Défaire » le rend", async () => {
    const [a, b, x] = await trois();
    const rencontreId = await creerRencontre({ clientId: x.id });
    await deplacerRencontre(prisma, { rencontreId, versClientId: a.id, parAdminId });
    await defaire(await fusionner(a, b));
    expect(await ficheDuRdv(rencontreId)).toBe(a.id);
  });

  it("proposé à A, rangé sur B par quelqu'un après la fusion : il reste sur B", async () => {
    const [a, b, c] = await trois();
    const rencontreId = await creerRencontre({ propose: a.id });
    const aDansB = await fusionner(a, b);
    await prisma.$transaction((tx) =>
      validerRattachement(tx, { rencontreId, clientId: b.id, parAdminId }),
    );
    const bDansC = await fusionner(b, c);
    await defaire(aDansB);
    expect(await ficheDuRdv(rencontreId)).toBe(c.id);
    await defaire(bDansC);
    expect(await ficheDuRdv(rencontreId)).toBe(b.id);
  });

  it("une proposition refaite vers C par le calcul, après sa restitution à A, reste à C", async () => {
    const [a, b, c] = await trois();
    const rencontreId = await creerRencontre({ propose: a.id });
    const aDansB = await fusionner(a, b);
    const bDansC = await fusionner(b, c);
    await defaire(aDansB);
    // Ce qu'écrit `proposerRattachement` : la proposition, et un événement sans fiche d'avant.
    await prisma.rencontre.update({ where: { id: rencontreId }, data: { clientProposeId: c.id } });
    await prisma.rencontreRattachementEvenement.create({
      data: { rencontreId, action: "propose", nouveauClientId: c.id, motif: "contact_connu" },
    });
    await defaire(bDansC);
    const r = await prisma.rencontre.findUniqueOrThrow({ where: { id: rencontreId } });
    expect(r.clientProposeId).toBe(c.id);
  });
});

describe("gestes concurrents", () => {
  /** Attend qu'une connexion de cette base soit EN ATTENTE d'un verrou. */
  const attendreVerrou = () =>
    vi.waitFor(
      async () => {
        const [r] = await prisma.$queryRaw<{ n: bigint }[]>`
          SELECT count(*) AS n FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'`;
        expect(Number(r?.n)).toBeGreaterThanOrEqual(1);
      },
      { timeout: 3_000 },
    );
  type Base = Parameters<typeof defaireFusion>[0];
  /** `geste` garde sa transaction ouverte jusqu'à ce que `concurrent` attende un verrou. */
  async function pendant(
    geste: (db: Base) => Promise<unknown>,
    concurrent: () => Promise<unknown>,
  ) {
    let parti: Promise<PromiseSettledResult<unknown>[]> | undefined;
    await prisma.$transaction(
      async (tx) => {
        await geste(dansLaTransaction(tx));
        parti = Promise.allSettled([concurrent()]);
        await attendreVerrou();
      },
      { timeout: 10_000 },
    );
    return (await parti)?.[0];
  }

  it("les deux « Défaire » de la chaîne en même temps : chacun retourne chez soi", async () => {
    const s = await chaine(true);
    const issue = await pendant(
      (db) => defaire(s.aDansB, db),
      () => defaire(s.bDansC),
    );
    expect(issue).toMatchObject({ status: "fulfilled" });
    await chezElles(s.a, s.b, s.c);
  });

  it("un rendez-vous en cours de déplacement vers une autre fiche y reste", async () => {
    const [a, b, x] = [await fiche(false), await fiche(false), await fiche(false)];
    const rencontreId = await creerRencontre({ clientId: a.id });
    const aDansB = await fusionner(a, b);
    const issue = await pendant(
      (db) => deplacerRencontre(db, { rencontreId, versClientId: x.id, parAdminId }),
      () => defaire(aDansB),
    );
    expect(issue).toMatchObject({ status: "fulfilled" });
    const r = await prisma.rencontre.findUniqueOrThrow({ where: { id: rencontreId } });
    expect(r.clientId).toBe(x.id);
  });

  it("une proposition en cours d'acceptation ailleurs n'est pas réécrite", async () => {
    const [a, b, x] = [await fiche(false), await fiche(false), await fiche(false)];
    const id = await creerRencontre({ propose: a.id });
    const aDansB = await fusionner(a, b);
    const issue = await pendant(
      (db) =>
        db.$transaction((tx) =>
          tx.rencontre.update({
            where: { id },
            data: { clientId: x.id, rattachementStatut: "valide" },
          }),
        ),
      () => defaire(aDansB),
    );
    expect(issue).toMatchObject({ status: "fulfilled" });
    expect(await prisma.rencontre.findUniqueOrThrow({ where: { id } })).toMatchObject({
      clientId: x.id,
      clientProposeId: b.id,
    });
  });

  it("une fiche apparue dans la chaîne pendant l'attente du verrou fait tout rejouer", async () => {
    // Base simulée : B n'est absorbée par C qu'entre la lecture et le verrou.
    let verrouille = false;
    const tx = {
      $queryRaw: async () => {
        verrouille = true;
        return [];
      },
      clientFusion: {
        findFirst: async (q: { where: { absorbeId: string } }) =>
          verrouille && q.where.absorbeId === "b" ? { absorbantId: "c" } : null,
      },
    };
    await expect(
      verrouillerAvantDefusion(tx as never, { absorbeeId: "a", absorbanteId: "b" }),
    ).rejects.toMatchObject({ code: "40001" });
  });
});

describe("les accès de l'espace client, dans la chaîne", () => {
  it("restent coupés et ne passent jamais à une autre entreprise", async () => {
    const [a, b, c] = [await fiche(true), await fiche(true), await fiche(true)];
    const [surA, surB] = [await inviter(a, a), await inviter(b, b)];
    const aDansB = await fusionner(a, b);
    const bDansC = await fusionner(b, c);
    const [aSurC, bSurC, cSurC] = [await inviter(c, a), await inviter(c, b), await inviter(c, c)];

    await defaire(aDansB);
    for (const id of [surA, aSurC])
      expect(await membre(id)).toMatchObject({ clientId: a.id, ...COUPE });
    expect(await membre(surB)).toMatchObject({ clientId: c.id, ...COUPE });
    expect(await membre(bSurC)).toMatchObject({ clientId: c.id, retireLe: null });

    // A, redevenue seule, reçoit un accès neuf : défaire l'autre fusion ne la concerne plus.
    const neuf = await inviter(a, a);
    await defaire(bDansC);
    expect(await membre(neuf)).toMatchObject({ clientId: a.id, ...OUVERT });
    for (const id of [surA, aSurC])
      expect(await membre(id)).toMatchObject({ clientId: a.id, ...COUPE });
    for (const id of [surB, bSurC])
      expect(await membre(id)).toMatchObject({ clientId: b.id, ...COUPE });
    expect(await membre(cSurC)).toMatchObject({
      clientId: c.id,
      retireLe: null,
      sessions: [{ revokedAt: expect.any(Date) }],
    });
  });

  it("C fusionnée dans A, déjà rendue : défaire B dans C ne coupe pas les accès de A", async () => {
    const [a, b, c] = [await fiche(false), await fiche(false), await fiche(false)];
    const aDansB = await fusionner(a, b);
    const bDansC = await fusionner(b, c);
    await defaire(aDansB);
    await fusionner(c, a);
    const [deA, deB, deC] = [await inviter(a, a), await inviter(a, b), await inviter(a, c)];
    await defaire(bDansC);
    // Leur accès tient ; seules les sessions ouvertes sur l'ancien périmètre se ferment.
    for (const id of [deA, deC])
      expect(await membre(id)).toMatchObject({
        clientId: a.id,
        retireLe: null,
        liens: [{ revokedAt: null }],
        sessions: [{ revokedAt: expect.any(Date) }],
      });
    expect(await membre(deB)).toMatchObject({ clientId: b.id, ...COUPE });
  });
});
