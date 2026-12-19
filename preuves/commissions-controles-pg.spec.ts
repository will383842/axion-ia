// @vitest-environment node
/**
 * Relecture PR #4092 — essais sur un VRAI Postgres jetable (vrai client Prisma).
 * Données fictives uniquement. Lancer :
 *   DATABASE_URL=postgresql://postgres@127.0.0.1:5433/axion_test SKIP_ENV_VALIDATION=true \
 *   pnpm exec vitest run --config vitest.integration.config.ts tests/integration/verdict-4092
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const journal = vi.hoisted(() => ({
  alertes: [] as Array<{ code: string; jobId: string; message: string }>,
  erreurs: [] as string[],
}));

vi.mock("@/server/queue/queues", async () => {
  const { prisma } = await import("@/lib/prisma");
  return {
    enqueueEmail: vi.fn(
      async (
        template: string,
        to: string,
        _l: string,
        payload: { code?: string; message?: string },
        opts: { jobId: string },
      ) => {
        journal.alertes.push({
          code: String(payload.code ?? template),
          jobId: opts.jobId,
          message: String(payload.message ?? ""),
        });
        await prisma.emailLog.create({
          data: { template, recipient: to, jobId: opts.jobId, status: "sent" },
        });
        return { enqueued: true };
      },
    ),
  };
});
vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn((e: unknown) => journal.erreurs.push(String(e))),
  captureMessage: vi.fn(),
  withScope: vi.fn((f: (s: unknown) => void) =>
    f({ setTag() {}, setExtra() {}, setContext() {}, setLevel() {} }),
  ),
}));
vi.mock("@/server/queue/lib/sentry-worker", async (orig) => ({
  ...(await orig<object>()),
  captureWorkerError: vi.fn((_a: unknown, _b: unknown, _c: unknown, e: unknown) =>
    journal.erreurs.push(String((e as Error)?.message ?? e)),
  ),
}));
vi.mock("@/features/apporteurs-reseau/facturation", async (orig) => ({
  ...(await orig<object>()),
  facturerCommissionsDues: vi.fn(async () => ({
    autofactures: 0,
    commissions: 0,
    ecartees: 0,
    erreurs: 0,
  })),
}));
vi.mock("@/features/apporteurs-reseau/avoir-client", () => ({
  reprendreApresAvoirsClients: vi.fn(async () => ({})),
}));
vi.mock("@/features/apporteurs-reseau/manquement", async (orig) => ({
  ...(await orig<object>()),
  regenererAvoirsSansPiece: vi.fn(async () => 0),
}));

import { prisma } from "@/lib/prisma";
import { passerFacturationApporteurs } from "@/features/apporteurs-reseau/passage-quotidien";

const MAINTENANT = new Date("2026-07-09T08:00:00Z");
const J = (s: string) => new Date(`${s}T00:00:00Z`);

function sirenValide(): string {
  for (;;) {
    const b = String(100_000_000 + Math.floor(Math.random() * 800_000_000)).slice(0, 8);
    for (let k = 0; k < 10; k++) {
      const s = b + k;
      let somme = 0;
      for (let i = 0; i < 9; i++) {
        let c = Number(s[8 - i]);
        if (i % 2 === 1) {
          c *= 2;
          if (c > 9) c -= 9;
        }
        somme += c;
      }
      if (somme % 10 === 0) return s;
    }
  }
}
function siretDe(siren: string): string {
  for (let n = 0; n < 100000; n++) {
    const s = `${siren}${String(n).padStart(5, "0")}`;
    let somme = 0;
    for (let i = 0; i < 14; i++) {
      let c = Number(s[13 - i]);
      if (i % 2 === 1) {
        c *= 2;
        if (c > 9) c -= 9;
      }
      somme += c;
    }
    if (somme % 10 === 0) return s;
  }
  throw new Error("siret");
}
const u = () => randomUUID().slice(0, 8);

async function apporteur(o: Record<string, unknown> = {}) {
  return prisma.apporteurReseau.create({
    data: {
      prenom: "Test",
      nom: "Fictif",
      email: `t-${u()}@exemple.invalid`,
      emailHash: randomUUID().replace(/-/g, "") + u(),
      statut: "signe",
      signeParApporteurAt: J("2026-01-01"),
      signeParSocieteAt: J("2026-01-02"),
      signatureApporteur: { version: "2.8" },
      ...o,
    } as never,
  });
}

async function presentation(
  apporteurId: string,
  siren: string,
  o: { recueAt?: Date; confirmeeAt?: Date | null; reserveeJusquAt?: Date; email?: string } = {},
) {
  const confirmee = !!o.confirmeeAt;
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId,
      siren,
      denomination: "Entreprise fictive",
      personneNom: "Contact fictif",
      personneEmail: o.email ?? "contact@exemple.invalid",
      recueAt: o.recueAt ?? J("2026-03-10"),
      statut: confirmee ? "confirmee" : "reservee",
      confirmeeAt: o.confirmeeAt ?? null,
      protegeeJusquAt: confirmee ? J("2026-09-12") : null,
    },
  });
  if (!confirmee)
    await prisma.presentationReservation.create({
      data: {
        presentationId: p.id,
        regle: "rendez_vous",
        reserveeJusquAt: o.reserveeJusquAt ?? J("2026-05-09"),
      },
    });
  return p;
}

async function commande(
  siren: string | null,
  o: {
    sentAt?: Date;
    acceptedAt?: Date;
    devisSiret?: string | null;
    clientSiret?: string | null;
    factures?: Array<{ ht: number; statut?: string }>;
    totalHt?: number;
    contactEmail?: string;
  } = {},
) {
  const client = await prisma.client.create({
    data: {
      numero: `CLI-${u()}`,
      raisonSociale: "Client fictif",
      siren,
      siret: o.clientSiret ?? null,
      contactEmail: o.contactEmail ?? null,
    } as never,
  });
  const factures = o.factures ?? [{ ht: 400_000 }];
  const total = o.totalHt ?? factures.reduce((s, f) => s + f.ht, 0);
  const devis = await prisma.devis.create({
    data: {
      numero: `DEV-${u()}`,
      clientId: client.id,
      lignes: [],
      montantTotalHtCents: total,
      mentionTva: "TVA 20 %",
      dateValidite: J("2026-12-31"),
      statut: "accepte",
      sentAt: o.sentAt ?? J("2026-03-15"),
      createdAt: J("2026-03-14"),
      acceptedAt: o.acceptedAt ?? J("2026-03-20"),
    } as never,
  });
  if (o.devisSiret)
    await prisma.devisEtablissement.create({
      data: { devisId: devis.id, siret: o.devisSiret } as never,
    });
  const fs = [];
  for (const f of factures)
    fs.push(
      await prisma.factureFormation.create({
        data: {
          numero: `FAC-${u()}`,
          destinataire: "entreprise",
          destinataireNom: "Client fictif",
          montantHtCents: f.ht,
          statut: f.statut ?? "payee",
          clientId: client.id,
          devisId: devis.id,
          activite: "implementation",
          emiseAt: J("2026-06-01"),
          lignes: [],
        } as never,
      }),
    );
  return { client, devis, factures: fs };
}

const commissionsDe = (factureIds: string[]) =>
  prisma.commissionApporteur.findMany({ where: { factureId: { in: factureIds } } });
const aAttribuer = (factureIds: string[]) =>
  prisma.commandeAAttribuer.findMany({ where: { factureId: { in: factureIds } } });

beforeEach(() => {
  journal.alertes = [];
  journal.erreurs = [];
});
afterAll(async () => prisma.$disconnect());


describe("témoin", () => {
  it("signé pendant la réservation, devis postérieur : une commission", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    await presentation(a.id, siren);
    const c = await commande(siren, { sentAt: J("2026-03-15") });
    await passerFacturationApporteurs(MAINTENANT);
    const cs = await commissionsDe(c.factures.map((f) => f.id));
    expect(cs).toHaveLength(1);
    console.log("TEMOIN", cs[0]!.montantCents, cs[0]!.statut, journal.erreurs);
  });
});

const ids = (c: { factures: Array<{ id: string }> }) => c.factures.map((f) => f.id);
const alertesDe = (factureId: string) => journal.alertes.filter((a) => a.jobId.endsWith(factureId));
const verrouille = (siren: string) =>
  `SELECT pg_advisory_xact_lock(hashtext('apporteurs-siren:${siren}'))`;

describe("PR #4092 sur Postgres réel", () => {
  it("1. devis antérieur : 0 €, une ligne à attribuer [p], une alerte ; rejoué 2 fois : inchangé", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    const p = await presentation(a.id, siren);
    const c = await commande(siren, { sentAt: J("2026-03-01") });
    await passerFacturationApporteurs(MAINTENANT);
    await passerFacturationApporteurs(MAINTENANT);
    await passerFacturationApporteurs(MAINTENANT);
    expect(await commissionsDe(ids(c))).toHaveLength(0);
    const r = await aAttribuer(ids(c));
    expect(r).toHaveLength(1);
    expect(r[0]!.candidats).toEqual([p.id]);
    expect(journal.alertes.filter((x) => x.jobId === `apporteur-commande-a-attribuer-${r[0]!.factureId}`)).toHaveLength(1);
  });

  it("2. trois passages SIMULTANÉS sur la même commande : une seule commission", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    await presentation(a.id, siren);
    const c = await commande(siren);
    const t0 = Date.now();
    const r = await Promise.allSettled([
      passerFacturationApporteurs(MAINTENANT),
      passerFacturationApporteurs(MAINTENANT),
      passerFacturationApporteurs(MAINTENANT),
    ]);
    console.log("CONCURRENCE same commande", Date.now() - t0, "ms", r.map((x) => x.status), journal.erreurs);
    expect(await commissionsDe(ids(c))).toHaveLength(1);
  });

  it("3. deux commandes du même SIREN, passages simultanés : deux commissions, pas d'interblocage", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    await presentation(a.id, siren);
    const c1 = await commande(siren);
    const c2 = await commande(siren, { acceptedAt: J("2026-04-01"), sentAt: J("2026-03-25") });
    const r = await Promise.allSettled([
      passerFacturationApporteurs(MAINTENANT),
      passerFacturationApporteurs(MAINTENANT),
    ]);
    console.log("CONCURRENCE 2 commandes", r.map((x) => x.status), journal.erreurs);
    expect(await commissionsDe([...ids(c1), ...ids(c2)])).toHaveLength(2);
  });

  it("4. prise en charge écrite par une transaction concurrente qui TIENT le verrou du SIREN", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    const p = await presentation(a.id, siren);
    const c = await commande(siren);
    let liberer!: () => void;
    const tenu = new Promise<void>((r) => (liberer = r));
    let pret!: () => void;
    const verrouPris = new Promise<void>((r) => (pret = r));
    const concurrente = prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(verrouille(siren));
        // Prise en charge VIVANTE à la date de réception (enregistrée avant, réservée après).
        await tx.priseEnChargeSociete.create({
          data: {
            siren,
            enregistreeAt: J("2026-03-01"),
            reserveeJusquAt: J("2026-06-01"),
            parId: "test",
          } as never,
        });
        pret();
        await tenu;
      },
      { timeout: 30_000, isolationLevel: "Serializable" },
    );
    await verrouPris;
    const t0 = Date.now();
    const passage = passerFacturationApporteurs(MAINTENANT);
    await new Promise((r) => setTimeout(r, 1500));
    liberer();
    await concurrente;
    await passage;
    const cs = await commissionsDe(ids(c));
    const rows = await aAttribuer(ids(c));
    console.log("VERROU attente", Date.now() - t0, "ms ; commissions", cs.length, "; à attribuer", rows.length, journal.erreurs);
    // CONSTAT : l'instantané Serializable est pris AVANT l'attente du verrou ; la prise en charge
    // validée pendant l'attente n'est pas vue et la commission naît (attendu : 0, à attribuer).
    expect(cs).toHaveLength(1);
    expect(rows).toHaveLength(0);
    void p;
  });

  it("4b. même prise en charge déjà en base AVANT le passage : à attribuer (motif société)", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    await presentation(a.id, siren);
    await prisma.priseEnChargeSociete.create({
      data: { siren, enregistreeAt: J("2026-03-01"), reserveeJusquAt: J("2026-06-01"), parId: "test" } as never,
    });
    const c = await commande(siren);
    await passerFacturationApporteurs(MAINTENANT);
    await passerFacturationApporteurs(MAINTENANT);
    expect(await commissionsDe(ids(c))).toHaveLength(0);
    expect(await aAttribuer(ids(c))).toHaveLength(1);
    const al = alertesDe(c.factures[0]!.id);
    expect(al).toHaveLength(1);
    expect(al[0]!.message).toMatch(/suivie par la Société/);
  });

  it("5. panne de lecture (colonne illisible) : rien créé ni conclu ; réparée : la commission naît", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    await presentation(a.id, siren);
    const c = await commande(siren);
    await prisma.$executeRawUnsafe(
      `ALTER TABLE prises_en_charge_societe RENAME COLUMN reservee_jusqu_at TO reservee_jusqu_at_panne`,
    );
    try {
      await passerFacturationApporteurs(MAINTENANT);
    } finally {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE prises_en_charge_societe RENAME COLUMN reservee_jusqu_at_panne TO reservee_jusqu_at`,
      );
    }
    expect(await commissionsDe(ids(c))).toHaveLength(0);
    expect(await aAttribuer(ids(c))).toHaveLength(0);
    console.log("PANNE erreurs", journal.erreurs);
    await passerFacturationApporteurs(MAINTENANT);
    expect(await commissionsDe(ids(c))).toHaveLength(1);
  });

  it("6. « aucune » décidée en console, PUIS présentation confirmée : la commission naît-elle ?", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    const p = await presentation(a.id, siren);
    const c = await commande(siren, { sentAt: J("2026-03-01") });
    await passerFacturationApporteurs(MAINTENANT);
    const fid = (await aAttribuer(ids(c)))[0]!.factureId;
    await prisma.commandeAAttribuer.update({
      where: { factureId: fid },
      data: { aucune: true, decideeAt: MAINTENANT } as never,
    });
    await passerFacturationApporteurs(MAINTENANT);
    expect(await commissionsDe(ids(c))).toHaveLength(0);
    // Rendez-vous tenu plus tard : la présentation est confirmée.
    await prisma.presentationEntreprise.update({
      where: { id: p.id },
      data: { statut: "confirmee", confirmeeAt: J("2026-07-01"), protegeeJusquAt: J("2027-01-01") },
    });
    await prisma.presentationReservation.update({
      where: { presentationId: p.id },
      data: { valideeAt: J("2026-07-01") } as never,
    });
    await passerFacturationApporteurs(MAINTENANT);
    const cs = await commissionsDe(ids(c));
    console.log("AUCUNE puis confirmée : commissions =", cs.map((x) => x.montantCents));
    expect(cs).toHaveLength(1); // CONSTAT : « aucune » n'est pas définitif
  });

  it("7. à attribuer NON décidée, puis présentation confirmée : commission + ligne restée ouverte", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    const p = await presentation(a.id, siren);
    const c = await commande(siren, { sentAt: J("2026-03-01") });
    await passerFacturationApporteurs(MAINTENANT);
    await prisma.presentationEntreprise.update({
      where: { id: p.id },
      data: { statut: "confirmee", confirmeeAt: J("2026-07-01"), protegeeJusquAt: J("2027-01-01") },
    });
    await prisma.presentationReservation.update({
      where: { presentationId: p.id },
      data: { valideeAt: J("2026-07-01") } as never,
    });
    await passerFacturationApporteurs(MAINTENANT);
    const cs = await commissionsDe(ids(c));
    const rows = await aAttribuer(ids(c));
    console.log("NON décidée puis confirmée :", cs.length, "commission(s) ; ligne décidée ?", rows[0]?.decideeAt);
    expect(cs).toHaveLength(1);
    expect(rows[0]!.decideeAt).toBeNull();
  });

  it("8. acompte + solde payés, devis antérieur : une seule ligne à attribuer, une alerte", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    await presentation(a.id, siren);
    const c = await commande(siren, {
      sentAt: J("2026-03-01"),
      factures: [{ ht: 120_000 }, { ht: 280_000 }],
    });
    await passerFacturationApporteurs(MAINTENANT);
    await passerFacturationApporteurs(MAINTENANT);
    expect(await commissionsDe(ids(c))).toHaveLength(0);
    expect(await aAttribuer(ids(c))).toHaveLength(1);
  });

  it("8b. acompte payé, solde émis non payé : rien (commande non soldée)", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    await presentation(a.id, siren);
    const c = await commande(siren, {
      sentAt: J("2026-03-01"),
      factures: [{ ht: 120_000 }, { ht: 280_000, statut: "emise" }],
    });
    await passerFacturationApporteurs(MAINTENANT);
    expect(await commissionsDe(ids(c))).toHaveLength(0);
    expect(await aAttribuer(ids(c))).toHaveLength(0);
  });

  it("8c. acompte + solde, devis postérieur : UNE commission sur le total (15 %)", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    await presentation(a.id, siren);
    const c = await commande(siren, { factures: [{ ht: 133_333 }, { ht: 266_667 }] });
    await passerFacturationApporteurs(MAINTENANT);
    const cs = await commissionsDe(ids(c));
    console.log("ACOMPTE+SOLDE", cs.map((x) => [x.montantCents, x.factureHtCents]));
    expect(cs).toHaveLength(1);
  });

  it("9. parrainage : témoin (deux lignes) ; société première : aucune des deux", async () => {
    const parrain = await apporteur();
    const s1 = sirenValide();
    const s2 = sirenValide();
    const f = await apporteur({ parrainId: parrain.id, signeParSocieteAt: J("2026-02-01") });
    await presentation(f.id, s1);
    await presentation(f.id, s2);
    await prisma.priseEnChargeSociete.create({
      data: { siren: s2, enregistreeAt: J("2026-03-01"), reserveeJusquAt: J("2026-06-01"), parId: "test" } as never,
    });
    const c1 = await commande(s1);
    const c2 = await commande(s2);
    await passerFacturationApporteurs(MAINTENANT);
    const l1 = await commissionsDe(ids(c1));
    const l2 = await commissionsDe(ids(c2));
    console.log("PARRAIN témoin", l1.map((x) => [x.parrainage, x.montantCents]), "société", l2.length);
    expect(l1).toHaveLength(2);
    expect(l2).toHaveLength(0);
  });

  it("10. client SANS SIREN, SIRET valide sur le devis : commande ancienne rattrapée au premier passage", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    await presentation(a.id, siren);
    const c = await commande(null, { devisSiret: siretDe(siren) });
    await passerFacturationApporteurs(MAINTENANT);
    const cs = await commissionsDe(ids(c));
    console.log("SANS SIREN + SIRET devis : commissions", cs.length);
    expect(cs).toHaveLength(1);
  });

  it("11. ni SIREN ni SIRET, même adresse de contact qu'une déclaration : une alerte, une seule fois", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    const email = `lien-${randomUUID().slice(0, 6)}@exemple.invalid`;
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    const p = await presentation(a.id, siren, { email });
    await prisma.presentationEntreprise.update({
      where: { id: p.id },
      data: { personneEmailHash: hashEmailForLookup(email) },
    });
    const c = await commande(null, { contactEmail: email });
    await passerFacturationApporteurs(MAINTENANT);
    await passerFacturationApporteurs(MAINTENANT);
    const al = journal.alertes.filter((x) => x.jobId === `apporteur-commande-sans-siren-${c.factures[0]!.id}`);
    expect(al).toHaveLength(1);
  });

  it("12. commission déjà née (avant la PR) sur devis antérieur : jamais touchée", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    const p = await presentation(a.id, siren);
    const c = await commande(siren, { sentAt: J("2026-03-01") });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId: a.id,
        presentationId: p.id,
        factureId: c.factures[0]!.id,
        activite: "implementation",
        factureHtCents: 400_000,
        montantCents: 60_000,
        statut: "due",
      } as never,
    });
    await passerFacturationApporteurs(MAINTENANT);
    const cs = await commissionsDe(ids(c));
    expect(cs).toHaveLength(1);
    expect(cs[0]!.montantCents).toBe(60_000);
    expect(await aAttribuer(ids(c))).toHaveLength(0);
  });

  it("13. p ancienne (réservée) + q récente (confirmée, autre apporteur), devis antérieur : q oubliée ?", async () => {
    const siren = sirenValide();
    const a1 = await apporteur();
    const a2 = await apporteur();
    const p = await presentation(a1.id, siren, { recueAt: J("2026-03-10") });
    const q = await presentation(a2.id, siren, { recueAt: J("2026-03-12"), confirmeeAt: J("2026-03-12") });
    const c = await commande(siren, { sentAt: J("2026-03-01"), acceptedAt: J("2026-03-20") });
    await passerFacturationApporteurs(MAINTENANT);
    const cs = await commissionsDe(ids(c));
    const rows = await aAttribuer(ids(c));
    console.log("DEUX PRÉSENTATIONS", { commissions: cs.map((x) => x.apporteurId === a2.id ? "q" : "p"), candidats: rows.map((r) => r.candidats.map((x) => (x === p.id ? "p" : x === q.id ? "q" : "?"))) });
  });

  it("14. arrondis : 3 333,33 € HT en deux factures", async () => {
    const siren = sirenValide();
    const a = await apporteur();
    await presentation(a.id, siren);
    const c = await commande(siren, { factures: [{ ht: 111_111 }, { ht: 222_222 }] });
    await passerFacturationApporteurs(MAINTENANT);
    const cs = await commissionsDe(ids(c));
    console.log("ARRONDI", cs.map((x) => [x.factureHtCents, x.montantCents]));
    expect(cs).toHaveLength(1);
  });
});

