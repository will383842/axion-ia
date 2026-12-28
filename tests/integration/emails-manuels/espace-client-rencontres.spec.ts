/**
 * Espace client (ADR 0086, lot L9) : les rencontres à venir, contre un vrai Postgres migré. Chaque filtre a
 * son cas, qui ne diffère d'une rencontre montrée que par lui. Sans `DATABASE_URL`, il ÉCHOUE. Rangé ici,
 * car Gate D joue ce dossier.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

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
process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);

const { prisma } = await import("../../../src/lib/prisma");
const { hashEmailForLookup } = await import("../../../src/lib/security/email-hash");
const { lireMesRencontres } = await import("../../../src/server/espace-client/lecture/rencontres");

const MARQUE = `ec-rencontres-${Date.now()}`;
const MAINTENANT = new Date("2027-07-15T10:00:00Z");
const LENDEMAIN = new Date("2027-07-16T08:00:00Z");
const clients: string[] = [];
let n = 0;

async function fiche(): Promise<string> {
  const { id } = await prisma.client.create({
    data: { numero: `${MARQUE}-${++n}`, type: "entreprise", raisonSociale: "Société d'essai" },
  });
  clients.push(id);
  return id;
}

async function personne(clientId: string): Promise<{ contactId: string; emailHash: string }> {
  const email = `${randomUUID()}@exemple.invalid`;
  const emailHash = hashEmailForLookup(email) as string;
  const { id } = await prisma.clientContact.create({
    data: {
      clientId,
      nom: "Camille Fictive",
      origine: "saisie",
      adresses: { create: { email, emailHash, nature: "pro" } },
    },
  });
  return { contactId: id, emailHash };
}

async function membre(clientId: string) {
  const p = await personne(clientId);
  const { id } = await prisma.espaceClientMembre.create({
    data: { clientId, ...p, role: "lecteur" },
  });
  return { membreId: id, clientId, contactId: p.contactId };
}
type Membre = Awaited<ReturnType<typeof membre>>;

/** Montrée telle quelle ; `plus` change une seule chose. */
async function rencontre(
  m: Membre,
  plus: Record<string, unknown> = {},
  participant: Record<string, unknown> = {},
): Promise<string> {
  const { id } = await prisma.rencontre.create({
    data: {
      source: "saisie_manuelle",
      type: "visio",
      titre: "Titre interne",
      objet: "Objet interne",
      lieu: "Lieu interne",
      statut: "planifie",
      rattachementStatut: "valide",
      clientId: m.clientId,
      debutPrevu: LENDEMAIN,
      participants: {
        create: {
          clientId: m.clientId,
          contactId: m.contactId,
          nomAffiche: "Camille Fictive",
          role: "client",
          ...participant,
        },
      },
      ...plus,
    } as never,
  });
  return id;
}

async function calendly(status: "scheduled" | "canceled" | "completed" | "no_show") {
  const { id } = await prisma.calendlyEvent.create({
    data: { eventTypeName: "Essai", eventTypeSlug: MARQUE, status, rawPayload: {} },
  });
  return { source: "calendly", statut: null, calendlyEventId: id };
}

const ids = async (m: Membre) => (await lireMesRencontres(m, MAINTENANT))?.map((r) => r.id);

let moi: Membre;
beforeEach(async () => {
  moi = await membre(await fiche());
});

afterAll(async () => {
  verifierBaseJetable();
  const dans = { clientId: { in: clients } };
  await prisma.$transaction(async (tx) => {
    // Journaux en ajout seul, clés étrangères RESTRICT : les déclencheurs se taisent le temps du ménage.
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.rencontreParticipant.deleteMany({ where: { rencontre: dans } });
    await tx.rencontre.deleteMany({ where: dans });
    await tx.calendlyEvent.deleteMany({ where: { eventTypeSlug: MARQUE } });
    await tx.espaceClientMembre.deleteMany({ where: dans });
    await tx.clientContactAdresse.deleteMany({ where: { contact: dans } });
    await tx.clientContact.deleteMany({ where: dans });
    await tx.client.deleteMany({ where: { id: { in: clients } } });
  });
  await prisma.$disconnect();
});

describe("ce qui est montré", () => {
  it("planifiée dans la console, ou vivante chez Calendly : l'identifiant et la date, rien d'autre", async () => {
    const m = await membre(await fiche());
    const saisie = await rencontre(m);
    const prise = await rencontre(m, {
      ...(await calendly("scheduled")),
      debutPrevu: new Date("2027-07-17T08:00:00Z"),
    });
    expect(await lireMesRencontres(m, MAINTENANT)).toEqual([
      { id: saisie, debutPrevu: LENDEMAIN },
      { id: prise, debutPrevu: new Date("2027-07-17T08:00:00Z") },
    ]);
  });

  it("dès le début du jour à Paris, cinq au plus, les plus proches", async () => {
    const m = await membre(await fiche());
    const a = (iso: string) => rencontre(m, { debutPrevu: new Date(iso) });
    const tard = await a("2027-07-25T08:00:00Z");
    // Minuit à Paris, le 15 juillet : 22 h la veille en temps universel.
    const minuit = await a("2027-07-14T22:00:00Z");
    await a("2027-07-14T21:59:59Z");
    const suite: string[] = [];
    for (const j of [16, 17, 18, 19]) suite.push(await a(`2027-07-${j}T08:00:00Z`));
    expect(await ids(m)).toEqual([minuit, ...suite]);
    expect(await ids(m)).not.toContain(tard);
  });
});

describe("ce qui est absent", () => {
  const cas: Record<string, () => Promise<unknown>> = {
    "personne non participante": async () =>
      rencontre(moi, {}, { contactId: (await personne(moi.clientId)).contactId }),
    "participant non relié à la fiche": () => rencontre(moi, {}, { contactId: null }),
    "participant qui n'est pas noté côté client": () =>
      rencontre(moi, {}, { role: "invite_non_identifie" }),
    "à classer": () => rencontre(moi, { source: "agenda", rattachementStatut: "a_classer" }),
    "fiche seulement proposée": () =>
      rencontre(moi, { source: "agenda", rattachementStatut: "propose" }),
    "test interne": () => rencontre(moi, { estTestInterne: true }),
    fusionnée: async () => {
      // La cible est passée : elle n'apparaît pas non plus.
      const cible = await rencontre(moi, { debutPrevu: new Date("2027-07-01T08:00:00Z") });
      return rencontre(moi, { fusionneeDansId: cible });
    },
    "annulée côté Calendly, `statut` nul": async () => rencontre(moi, await calendly("canceled")),
    "terminée côté Calendly, `statut` nul": async () => rencontre(moi, await calendly("completed")),
    "`statut` nul et lien Calendly disparu": () =>
      rencontre(moi, { source: "calendly", statut: null }),
    annulée: () => rencontre(moi, { statut: "annule" }),
    reportée: () => rencontre(moi, { statut: "reporte" }),
    "sans date": () => rencontre(moi, { debutPrevu: null }),
  };
  it.each(Object.entries(cas))("%s", async (_, creer) => {
    await creer();
    expect(await ids(moi)).toEqual([]);
  });

  it("celle d'une autre entreprise", async () => {
    const autre = await membre(await fiche());
    const id = await rencontre(autre);
    expect(await ids(autre)).toEqual([id]);
    expect(await ids(moi)).toEqual([]);
  });

  it("rangée chez une autre entreprise, même si la personne y a participé", async () => {
    const autre = await fiche();
    // Le participant garde sa fiche : seule la rencontre est ailleurs.
    await rencontre(moi, { clientId: autre });
    expect(await ids(moi)).toEqual([]);
  });
});

describe("accès retiré : `null`, jamais une liste vide", () => {
  it("membre retiré, membre d'une autre fiche, fiche inconnue", async () => {
    const m = await membre(await fiche());
    await rencontre(m);
    expect(await ids(m)).toHaveLength(1);
    expect(await lireMesRencontres({ ...m, clientId: moi.clientId }, MAINTENANT)).toBeNull();
    expect(await lireMesRencontres({ ...m, clientId: randomUUID() }, MAINTENANT)).toBeNull();
    await prisma.espaceClientMembre.update({
      where: { id: m.membreId },
      data: { retireLe: new Date(), retireMotif: "retrait" },
    });
    expect(await lireMesRencontres(m, MAINTENANT)).toBeNull();
  });

  it("fiche qui n'est plus celle d'une entreprise, membre encore en place", async () => {
    await rencontre(moi);
    expect(await ids(moi)).toHaveLength(1);
    await prisma.client.update({ where: { id: moi.clientId }, data: { type: "particulier" } });
    expect(await lireMesRencontres(moi, MAINTENANT)).toBeNull();
  });
});
