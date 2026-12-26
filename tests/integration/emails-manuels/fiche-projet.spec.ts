/**
 * Lot 9 — e-mails écrits depuis la page d'une prestation, sur un VRAI Postgres
 * (`pnpm test:integration tests/integration/emails-manuels`) : « la prestation est celle du client
 * du destinataire » à l'ouverture, à la modification, à l'aperçu, à l'envoi, au rejeu et au départ ;
 * l'historique de la prestation ; « Défaire » une fusion.
 *
 * Vrais : base, destinataires, éligibilité, rendu, adaptateur du worker. Simulés : BullMQ, Redis,
 * débit, stockage, session. Sans `DATABASE_URL`, il ÉCHOUE. Ce qu'il crée, il le retire.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  // Relu par le worker au départ (le site, lui, lit `env`).
  process.env["EMAIL_MANUEL_ACTIF"] = "true";
  process.env["OPPOSITION_JETON_SECRET"] = "secret-de-test-assez-long-pour-le-hmac-0123456789";
  return {
    env: {
      EMAIL_MANUEL_ACTIF: "true" as string | undefined,
      EMAIL_MANUEL_NOM_EXPEDITEUR: "Axion-IA.com",
      EMAIL_MANUEL_SIGNATURE: "L'équipe Axion-IA.com",
    },
    debit: vi.fn(async (_cle: string, _c: Record<string, unknown>) => ({ allowed: true })),
    jobs: new Map<string, { data: Record<string, unknown>; etat: string }>(),
    file: {
      // « muet » : Redis coupé, BullMQ ne rejette pas, il attend.
      ajout: "ok" as "ok" | "perdu" | "sans_reponse" | "muet",
      lecture: "ok" as "ok" | "panne" | "muet",
    },
  };
});

// L'historique monte « Réessayer » : ses dépendances d'écran ne servent pas ici.
vi.mock("@/features/email-manuel/actions", () => ({ rejouerAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/env", () => ({ env: h.env }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (cle: string, c: Record<string, unknown>) => h.debit(cle, c),
}));
vi.mock("@/lib/redis", () => ({ redis: { get: async () => null, set: async () => "OK" } }));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getObjectBufferR2: async () => Buffer.from("contenu"),
}));
vi.mock("@/server/careers/clamav", () => ({ analyserFlux: vi.fn() }));
vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({ host: "doublure" }),
  getBullConnectionOrThrow: () => ({ host: "doublure" }),
  isBullmqDisabled: () => false,
}));
vi.mock("bullmq", () => ({
  Queue: class {
    constructor(readonly nom: string) {}
    on() {
      return this;
    }
    async waitUntilReady() {}
    async add(_n: string, data: Record<string, unknown>, o: { jobId?: string }) {
      if (this.nom !== "emails") return { id: "autre" };
      if (h.file.ajout === "muet") return new Promise<never>(() => {});
      if (h.file.ajout === "perdu") throw new Error("file injoignable");
      h.jobs.set(o.jobId!, { data, etat: "waiting" });
      if (h.file.ajout === "sans_reponse") throw new Error("pas de réponse");
      return { id: o.jobId };
    }
    async getJob(id: string) {
      if (h.file.lecture === "muet") return new Promise<never>(() => {});
      if (h.file.lecture === "panne") throw new Error("file injoignable");
      const j = h.jobs.get(id);
      return j ? { id, data: j.data, getState: async () => j.etat, remove: async () => {} } : null;
    }
  },
  Worker: class {},
  QueueEvents: class {
    on() {
      return this;
    }
  },
  FlowProducer: class {},
  DelayedError: class extends Error {},
  UnrecoverableError: class extends Error {},
}));

import { renderToStaticMarkup } from "react-dom/server";

import { HistoriqueEmailsManuels } from "../../../src/components/admin/email-manuel/HistoriqueEmailsManuels";
import { PrismaClient } from "../../../prisma/generated/client";
import { defaireFusion } from "../../../src/features/dossier-client/defaire-fusion";
import { fusionnerFiches } from "../../../src/features/dossier-client/fusionner";
import { decryptPii, encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { modifierBrouillon, ouvrirBrouillon } from "../../../src/server/email-manuel/brouillon";
import { envoyerEmailManuel, rejouerEmailManuel } from "../../../src/server/email-manuel/envoyer";
import { gelerBrouillon } from "../../../src/server/email-manuel/geler";
import { adaptateurEmailManuel } from "../../../src/server/queue/workers/email-manuel-worker";

const db = new PrismaClient();
const MARQUE = `lot9-${randomUUID()}`;
let A: { id: string; role: string; nom: string };

/** Ce que CE fichier a créé, et rien d'autre. */
const crees = {
  clients: [] as string[],
  projets: [] as string[],
  fusions: [] as string[],
  rdvs: [] as string[],
  demandes: [] as string[],
  oppositions: [] as string[],
};

async function fiche(origine: "saisie" | "mention" = "saisie") {
  const client = await db.client.create({
    data: { numero: `T-${randomUUID().slice(0, 30)}`, raisonSociale: "Entreprise fictive" },
  });
  crees.clients.push(client.id);
  const adresse = `p-${randomUUID()}@exemple-fictif.fr`;
  const contact = await db.clientContact.create({
    data: {
      clientId: client.id,
      nom: "Camille Fictive",
      prenom: "Camille",
      origine,
      adresses: {
        create: { email: adresse, emailHash: hashEmailForLookup(adresse)!, nature: "pro" },
      },
    },
    include: { adresses: true },
  });
  return { clientId: client.id, contactId: contact.id, adresseId: contact.adresses[0]!.id };
}

async function prestation(clientId: string) {
  const p = await db.projet.create({
    data: { numero: `T-${randomUUID().slice(0, 20)}`, clientId, titre: MARQUE },
    select: { id: true },
  });
  crees.projets.push(p.id);
  return p.id;
}

const ouvrir = (clientId: string, projetId: string | null, cle: string = randomUUID()) =>
  ouvrirBrouillon({
    acteur: A,
    entiteType: "Client",
    entiteId: clientId,
    cleIdempotence: cle,
    projetId,
  });

const ligne = (id: string) => db.emailManuel.findUniqueOrThrow({ where: { id } });

const modifier = (emailManuelId: string, adresseId: string, objet = "Suite à notre échange") =>
  modifierBrouillon({
    acteur: A,
    emailManuelId,
    adresseId,
    objet,
    corpsSource: "Bonjour Camille,\n\nMerci pour votre temps.",
  });

/** Un brouillon d'une prestation, avec son aperçu figé. */
async function pret(origine: "saisie" | "mention" = "saisie") {
  const f = await fiche(origine);
  const projetId = await prestation(f.clientId);
  const r = await ouvrir(f.clientId, projetId);
  if (!r.ok) throw new Error(r.message);
  const id = r.brouillon.id;
  const m = await modifier(id, f.adresseId);
  if (!m.ok) throw new Error(m.message);
  const g = await gelerBrouillon({ acteur: A, emailManuelId: id });
  if (!g.ok) throw new Error(g.message);
  return { ...f, projetId, id, empreinte: g.empreinte, html: g.html };
}

/**
 * La ligne vise désormais le contact d'un AUTRE client en gardant sa prestation : la clé composée
 * (projet, client) l'accepte, seul le contrôle serveur la refuse.
 */
async function viserUnAutreClient(id: string) {
  const b = await fiche();
  const adresse = await db.clientContactAdresse.findUniqueOrThrow({ where: { id: b.adresseId } });
  const autre = await ouvrir(b.clientId, null);
  if (!autre.ok) throw new Error(autre.message);
  const modele = await ligne(autre.brouillon.id);
  await db.emailManuel.update({
    where: { id },
    data: {
      entiteId: b.clientId,
      contactId: b.contactId,
      destinataireHash: adresse.emailHash,
      destinataireChiffre: modele.destinataireChiffre,
    },
  });
  return b;
}

const enEchec = (id: string) =>
  db.emailManuel.update({
    where: { id },
    data: {
      statut: "echec",
      echecLe: new Date(),
      tentatives: 1,
      motif: "échec de test",
      corpsHtml: "<p>x</p>",
      corpsTexte: "x",
    },
  });

const depart = async (id: string) => {
  const a = adaptateurEmailManuel({ emailManuelId: id, piecesIds: [], n: 1 });
  const l = (await a.lire(id))!;
  return a.avantEnvoi(l, decryptPii(l.destinataireChiffre));
};

beforeAll(async () => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
  const u = await db.adminUser.create({
    data: {
      name: "Test lot 9",
      email: `l9-${randomUUID()}@example.invalid`,
      passwordHash: "inutilisable",
      role: "admin",
      status: "suspended",
    },
  });
  A = { id: u.id, role: "admin", nom: "Test lot 9" };
});

/**
 * La fixture volumétrique refuse une base déjà peuplée. La fusion laisse un journal en ajout seul
 * (AXV02) : `session_replication_role = replica`, sur les seuls identifiants mémorisés.
 */
afterAll(async () => {
  const { clients, projets, fusions } = crees;
  const clientId = { in: clients };
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.emailManuel.deleteMany({
      where: { OR: [{ clientId }, { entiteId: { in: clients } }] },
    });
    await tx.clientFusionElement.deleteMany({ where: { fusionId: { in: fusions } } });
    await tx.clientFusion.deleteMany({ where: { id: { in: fusions } } });
    await tx.projetEvenement.deleteMany({ where: { projetId: { in: projets } } });
    await tx.projet.deleteMany({ where: { id: { in: projets } } });
    await tx.clientContactAdresse.deleteMany({ where: { contact: { clientId } } });
    await tx.clientContact.deleteMany({ where: { clientId } });
    await tx.client.deleteMany({ where: { id: clientId } });
  });
  await db.calendlyEvent.deleteMany({ where: { id: { in: crees.rdvs } } });
  await db.submission.deleteMany({ where: { id: { in: crees.demandes } } });
  await db.emailOpposition.deleteMany({ where: { emailHash: { in: crees.oppositions } } });
  await db.$disconnect();
});

describe("ouvrir depuis une prestation", () => {
  it("rattache le brouillon à la prestation du client, et ne le mêle pas à ceux de la fiche", async () => {
    const f = await fiche();
    const projetId = await prestation(f.clientId);
    const deLaFiche = await ouvrir(f.clientId, null);
    const cle = randomUUID();
    const dePrestation = await ouvrir(f.clientId, projetId, cle);
    if (!deLaFiche.ok || !dePrestation.ok) throw new Error("ouverture refusée");
    expect(dePrestation.brouillon.id).not.toBe(deLaFiche.brouillon.id);
    expect((await ligne(dePrestation.brouillon.id)).projetId).toBe(projetId);
    expect((await ligne(deLaFiche.brouillon.id)).projetId).toBeNull();
    // Même clé rejouée sur la fiche, sans prestation : rien n'est révélé.
    expect(await ouvrir(f.clientId, null, cle)).toMatchObject({ ok: false, refus: "inconnu" });
  });

  it("refuse la prestation d'un autre client, et une prestation absente, sans rien écrire", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const deB = await prestation(b.clientId);
    for (const projetId of [deB, randomUUID(), "pas-un-identifiant"]) {
      expect(await ouvrir(a.clientId, projetId)).toMatchObject({ ok: false, refus: "projet" });
    }
    expect(await db.emailManuel.count({ where: { entiteId: a.clientId } })).toBe(0);
  });
});

describe("une prestation ne se vise que depuis la fiche client ou contact", () => {
  it("un rendez-vous du même client : refus avec la prestation, ouverture sans elle", async () => {
    const f = await fiche();
    const projetId = await prestation(f.clientId);
    const adresse = `rdv-${randomUUID()}@exemple-fictif.fr`;
    const demande = await db.submission.create({
      data: {
        companyName: "Entreprise fictive",
        contactName: "Camille Fictive",
        contactEmail: encryptPii(adresse),
        contactEmailHash: hashEmailForLookup(adresse)!,
        type: "contact",
        details: {},
        ficheClientId: f.clientId,
      },
    });
    crees.demandes.push(demande.id);
    const rdv = await db.calendlyEvent.create({
      data: {
        eventTypeName: "Échange fictif",
        eventTypeSlug: "echange-fictif",
        rawPayload: {},
        inviteeEmail: adresse,
        linkedSubmissionId: demande.id,
      },
    });
    crees.rdvs.push(rdv.id);
    const depuisLeRdv = (projet: string | null) =>
      ouvrirBrouillon({
        acteur: A,
        entiteType: "CalendlyEvent",
        entiteId: rdv.id,
        cleIdempotence: randomUUID(),
        projetId: projet,
      });
    expect(await depuisLeRdv(projetId)).toMatchObject({ ok: false, refus: "projet" });
    expect(await db.emailManuel.count({ where: { entiteId: rdv.id } })).toBe(0);
    // Le rendez-vous est bien celui de ce client : seul le type de fiche fait refuser.
    const sans = await depuisLeRdv(null);
    if (!sans.ok) throw new Error(sans.message);
    expect((await ligne(sans.brouillon.id)).clientId).toBe(f.clientId);
  });

  it("le contact du client : accepté", async () => {
    const f = await fiche();
    const projetId = await prestation(f.clientId);
    const r = await ouvrirBrouillon({
      acteur: A,
      entiteType: "ClientContact",
      entiteId: f.contactId,
      cleIdempotence: randomUUID(),
      projetId,
    });
    expect(r).toMatchObject({ ok: true });
  });
});

describe("prestation et premier contact à informer : tous les contrôles restent", () => {
  it("bloc à l'aperçu, départ permis ; sans bloc, opposée, ou depuis plus de 23 h : rien ne part", async () => {
    const p = await pret("mention");
    expect(p.html).toContain("Pourquoi vous recevez ce message");
    const envoi = { acteur: A, emailManuelId: p.id, empreinte: p.empreinte };
    expect(await envoyerEmailManuel(envoi)).toMatchObject({ ok: true });
    expect(await depart(p.id)).toMatchObject({ arret: false });

    const adaptateur = adaptateurEmailManuel({ emailManuelId: p.id, piecesIds: [], n: 1 });
    const l = (await adaptateur.lire(p.id))!;
    expect(adaptateur.horsDelai(l)).toBe(false);
    const ancienne = new Date(Date.now() - 24 * 3_600_000);
    expect(adaptateur.horsDelai({ ...l, misEnFileLe: ancienne })).toBe(true);

    const enFile = { statut: "en_file", motif: null, corpsHtml: l.corpsHtml };
    await db.emailManuel.update({ where: { id: p.id }, data: { corpsHtml: "<p>sans bloc</p>" } });
    expect(await depart(p.id)).toEqual({ arret: true });
    expect((await ligne(p.id)).motif).toContain("information sur l'origine");

    await db.emailManuel.update({ where: { id: p.id }, data: enFile });
    crees.oppositions.push(l.destinataireHash);
    await db.emailOpposition.create({ data: { emailHash: l.destinataireHash } });
    expect(await depart(p.id)).toEqual({ arret: true });
    expect((await ligne(p.id)).statut).toBe("retenu");
  });
});

describe("la prestation est recontrôlée à chaque étape", () => {
  it("à la modification", async () => {
    const p = await pret();
    const b = await viserUnAutreClient(p.id);
    expect(await modifier(p.id, b.adresseId, "Autre objet")).toMatchObject({ refus: "projet" });
    expect((await ligne(p.id)).objet).toBe("Suite à notre échange");
  });

  it("à l'aperçu", async () => {
    const p = await pret();
    await viserUnAutreClient(p.id);
    expect(await gelerBrouillon({ acteur: A, emailManuelId: p.id })).toMatchObject({
      refus: "projet",
    });
  });

  it("à l'envoi : rien ne passe en file", async () => {
    const p = await pret();
    await viserUnAutreClient(p.id);
    expect(
      await envoyerEmailManuel({ acteur: A, emailManuelId: p.id, empreinte: p.empreinte }),
    ).toMatchObject({ refus: "projet" });
    expect((await ligne(p.id)).statut).toBe("brouillon");
  });

  it("au rejeu", async () => {
    const p = await pret();
    await enEchec(p.id);
    await viserUnAutreClient(p.id);
    expect(await rejouerEmailManuel({ acteur: A, emailManuelId: p.id })).toMatchObject({
      refus: "projet",
    });
    expect((await ligne(p.id)).statut).toBe("echec");
  });

  it("au départ (worker) : il part pour sa prestation, pas pour celle d'un autre client", async () => {
    const enFile = (id: string) =>
      db.emailManuel.update({
        where: { id },
        data: { statut: "en_file", tentatives: 1, misEnFileLe: new Date() },
      });
    const bon = await pret();
    await enFile(bon.id);
    expect(await depart(bon.id)).toMatchObject({ arret: false });

    const p = await pret();
    await enFile(p.id);
    await viserUnAutreClient(p.id);
    expect(await depart(p.id)).toEqual({ arret: true });
    expect(await ligne(p.id)).toMatchObject({
      statut: "echec",
      motif: "la prestation n'est pas celle de ce client : rien n'est parti",
    });
  });
});

describe("historique de la prestation", () => {
  it("ne montre que les e-mails de cette prestation", async () => {
    const f = await fiche();
    const [ici, ailleurs] = [await prestation(f.clientId), await prestation(f.clientId)];
    for (const [projetId, objet] of [
      [ici, "Objet de cette prestation"],
      [ailleurs, "Objet d'une autre prestation"],
      [null, "Objet de la fiche seule"],
    ] as const) {
      const r = await ouvrir(f.clientId, projetId);
      if (!r.ok) throw new Error(r.message);
      await modifier(r.brouillon.id, f.adresseId, objet);
      await enEchec(r.brouillon.id);
    }
    const html = renderToStaticMarkup(
      await HistoriqueEmailsManuels({ clientId: f.clientId, projetId: ici, acteurId: null }),
    );
    expect(html).toContain("Objet de cette prestation");
    expect(html).not.toContain("autre prestation");
    expect(html).not.toContain("fiche seule");
    const deLaFiche = renderToStaticMarkup(
      await HistoriqueEmailsManuels({ clientId: f.clientId, acteurId: null }),
    );
    expect(deLaFiche).toContain("Objet de la fiche seule");
    expect(deLaFiche).toContain("Objet de cette prestation");
  });
});

describe("« Défaire » une fusion", () => {
  async function fusion() {
    const absorbee = await fiche();
    const restee = await fiche();
    const projetId = await prestation(absorbee.clientId);
    const { fusionId } = await fusionnerFiches(db, {
      absorbeeId: absorbee.clientId,
      absorbanteId: restee.clientId,
      motif: "Même client, deux fiches de test",
      parAdminId: A.id,
      reporterSiren: false,
    });
    crees.fusions.push(fusionId);
    const defaire = () =>
      defaireFusion(db, { fusionId, motif: "Fusion de test à défaire", parAdminId: A.id });
    const ecrire = async (adresseId: string) => {
      const r = await ouvrir(restee.clientId, projetId);
      if (!r.ok) throw new Error(r.message);
      const m = await modifier(r.brouillon.id, adresseId);
      if (!m.ok) throw new Error(m.message);
      return r.brouillon.id;
    };
    return { absorbee, restee, defaire, ecrire };
  }

  it("détache de la prestation un brouillon jamais mis en file vers une personne restée", async () => {
    const x = await fusion();
    const id = await x.ecrire(x.restee.adresseId);
    await x.defaire();
    expect(await ligne(id)).toMatchObject({
      clientId: x.restee.clientId,
      contactId: x.restee.contactId,
      projetId: null,
      statut: "brouillon",
    });
  });

  it("un brouillon mis en file entre la lecture et le détachement : tout est annulé", async () => {
    const x = await fusion();
    const id = await x.ecrire(x.restee.adresseId);
    const avant = await ligne(id);
    // Le détachement ne trouve plus la ligne, comme après une mise en file concurrente.
    let course = true;
    db.$use(async (params, suite) => {
      if (
        course &&
        params.model === "EmailManuel" &&
        params.action === "updateMany" &&
        params.args?.data?.projetId === null
      ) {
        course = false;
        return { count: 0 };
      }
      return suite(params);
    });
    await expect(x.defaire()).rejects.toThrow(/vient de changer/);
    expect(course).toBe(false);
    expect(await ligne(id)).toEqual(avant);
    expect(
      (await db.clientFusion.findFirstOrThrow({ where: { absorbeId: x.absorbee.clientId } }))
        .defaiteLe,
    ).toBeNull();
  });

  it.each([
    ["en file", { statut: "en_file", tentatives: 1 }],
    ["parti", { statut: "envoye", tentatives: 1, envoyeLe: new Date() }],
    ["en échec", { statut: "echec", tentatives: 1 }],
    ["retenu", { statut: "retenu", tentatives: 1 }],
    ["retenu sans aucune mise en file", { statut: "retenu", tentatives: 0 }],
    ["brouillon déjà mis en file une fois", { statut: "brouillon", tentatives: 1 }],
  ])(
    "refuse si un e-mail %s d'une prestation rendue vise une personne restée",
    async (_n, etat) => {
      const x = await fusion();
      const id = await x.ecrire(x.restee.adresseId);
      await db.emailManuel.update({
        where: { id },
        data: { ...etat, corpsHtml: "<p>x</p>", corpsTexte: "x" },
      });
      const avant = await ligne(id);
      await expect(x.defaire()).rejects.toThrow(/un e-mail d'une prestation à rendre/);
      expect(await ligne(id)).toEqual(avant);
    },
  );

  it("un refus annule aussi le détachement d'un brouillon voisin", async () => {
    const x = await fusion();
    const brouillon = await x.ecrire(x.restee.adresseId);
    const autre = await x.ecrire(x.restee.adresseId);
    expect(autre).not.toBe(brouillon);
    await enEchec(autre);
    const avant = await ligne(brouillon);
    await expect(x.defaire()).rejects.toThrow(/un e-mail d'une prestation à rendre/);
    expect(await ligne(brouillon)).toEqual(avant);
  });

  it("accepte si l'e-mail vise une personne venue de la fiche absorbée : il la suit", async () => {
    const x = await fusion();
    const id = await x.ecrire(x.absorbee.adresseId);
    await x.defaire();
    expect((await ligne(id)).clientId).toBe(x.absorbee.clientId);
  });
});
