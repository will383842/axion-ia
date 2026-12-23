/**
 * Alertes internes du régime appel : les FILTRES Prisma (chemins JSON, `in`, bornes de dates, `deletedAt`) joués contre
 * un vrai Postgres. Telegram et la file d'e-mails sont des doublures ; aucune clé Redis n'est lue.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/alertes-appel-postgres.spec.ts
 *
 * Sème ses propres lignes (`informe` = `test-alertes-appel`) et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

describe.skipIf(!jetable)("alertes d'appel : filtres sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let a: typeof import("@/server/equipe/demandes/alertes-appel");

  const TAG = "test-alertes-appel";
  const demandes: string[] = [];
  const membres: string[] = [];
  const soumissions: string[] = [];
  // Mardi 15/12/2026, 10 h à Paris (09:00 UTC).
  const T0 = new Date("2026-12-15T09:00:00.000Z");
  const min = (n: number) => new Date(T0.getTime() + n * 60_000);

  async function semer(o: {
    reprise?: Date | null;
    motif?: string | null;
    etat?: string | null;
    limite?: Date | null;
    promesse?: Date | null;
    supprimee?: boolean;
    nom?: string;
  }) {
    const id = randomUUID();
    const memberId = randomUUID();
    const submissionId = randomUUID();
    demandes.push(id);
    membres.push(memberId);
    soumissions.push(submissionId);
    await prisma.teamMember.create({
      data: {
        id: memberId,
        slug: `${TAG}-${memberId}`,
        category: "test",
        firstName: "Test",
        jobTitle: "Test",
      },
    });
    await prisma.submission.create({
      data: {
        id: submissionId,
        type: "contact",
        companyName: "Société d'essai",
        contactName: o.nom ?? "Alex Martin",
        contactEmail: `${submissionId}@exemple.invalid`,
        details: {},
        deletedAt: o.supprimee ? min(-5) : null,
      },
    });
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId,
        memberId,
        informe: TAG,
        apporteurId: randomUUID(),
        regime: "appel_v4",
        appelEtat: o.etat === undefined ? "echue" : o.etat,
        appelJusquAt: o.limite ?? null,
        promesseClientAt: o.promesse ?? null,
        repriseAt: o.reprise === undefined ? T0 : o.reprise,
        repriseMotif: o.motif === undefined ? "appel_echu" : o.motif,
        reprisePar: "systeme",
      },
    });
    return id;
  }

  /** Une alerte par (étape, demande) : les textes sont lus, comme le fait `alerterUrgent` après réservation. */
  function doublures(statut: "envoye" | "echec" = "envoye") {
    const envoyees: { cle: string; texte: string }[] = [];
    const replis: string[] = [];
    const dep = {
      ...a.DEPENDANCES_ALERTES_APPEL,
      alerter: (async (arg: { cle: string; texte: string | (() => Promise<string>) }) => {
        const texte = typeof arg.texte === "function" ? await arg.texte() : arg.texte;
        envoyees.push({ cle: arg.cle, texte });
        return statut;
      }) as never,
      enfiler: (async (_t: string, _a: string, _l: string, _p: unknown, o?: { jobId?: string }) => {
        if (o?.jobId) {
          replis.push(o.jobId);
          await prisma.emailLog.create({
            data: {
              jobId: o.jobId,
              template: "alerte-demande-client",
              recipient: "interne@exemple.invalid",
            },
          });
        }
        return { enqueued: true };
      }) as never,
    };
    const mesCles = (id: string) => envoyees.filter((e) => e.cle.endsWith(`:${id}`));
    return { dep, envoyees, replis, mesCles };
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    a = await import("@/server/equipe/demandes/alertes-appel");
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.emailLog.deleteMany({ where: { jobId: { contains: "appel-alerte-repli-" } } });
    await prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: membres } } });
    await prisma.teamMemberDemande.deleteMany({ where: { informe: TAG } });
    await prisma.submission.deleteMany({ where: { id: { in: soumissions } } });
    await prisma.teamMember.deleteMany({ where: { id: { in: membres } } });
    await prisma.$disconnect();
  });

  it("U1 : une reprise échue est alertée ; une soumission effacée ne l'est pas ; un nom « test » l'est", async () => {
    const vivante = await semer({});
    const effacee = await semer({ supprimee: true });
    const test = await semer({ nom: "test test" });
    const d = doublures();
    await a.passerAlertesAppel(min(1), prisma, d.dep);
    expect(d.mesCles(vivante).map((e) => e.cle)).toContain(`appel-u1:${vivante}`);
    expect(d.mesCles(effacee)).toHaveLength(0);
    expect(d.mesCles(test).map((e) => e.cle)).toContain(`appel-u1:${test}`);
  });

  it("U3 : seuls appel_echu, appel_sans_offre et occupee_a_reception, après deux heures ouvrées", async () => {
    const echeance = await semer({ motif: "echeance" });
    const sansFenetre = await semer({ motif: "sans_fenetre" });
    const sansOffre = await semer({ motif: "appel_sans_offre", etat: null });
    const echu = await semer({ motif: "appel_echu" });
    const occupee = await semer({ motif: "occupee_a_reception", etat: null });
    const d = doublures();
    await a.passerAlertesAppel(min(200), prisma, d.dep);
    const u3 = (id: string) => d.mesCles(id).filter((e) => e.cle.startsWith("appel-u3:"));
    expect(u3(echeance)).toHaveLength(0);
    expect(u3(sansFenetre)).toHaveLength(0);
    expect(u3(sansOffre)).toHaveLength(1);
    expect(u3(echu)).toHaveLength(1);
    expect(u3(occupee)).toHaveLength(1);
  });

  it("U4 : option dépassée de plus de 30 minutes, sans reprise ; pas avant", async () => {
    const enPanne = await semer({ reprise: null, motif: null, etat: "option", limite: T0 });
    const d = doublures();
    await a.passerAlertesAppel(min(29), prisma, d.dep);
    expect(d.mesCles(enPanne)).toHaveLength(0);
    await a.passerAlertesAppel(min(31), prisma, d.dep);
    const u4 = d.mesCles(enPanne);
    expect(u4).toHaveLength(1);
    expect(u4[0]!.texte).toContain("Échéance en panne");
  });

  it("U2 : l'heure annoncée dépassée (borne de dates, promesse non nulle)", async () => {
    const id = await semer({ promesse: min(30) });
    const d = doublures();
    await a.passerAlertesAppel(min(29), prisma, d.dep);
    expect(d.mesCles(id).filter((e) => e.cle.startsWith("appel-u2:"))).toHaveLength(0);
    await a.passerAlertesAppel(min(31), prisma, d.dep);
    expect(d.mesCles(id).filter((e) => e.cle.startsWith("appel-u2:"))).toHaveLength(1);
  });

  it("« entreprise déjà suivie » : le chemin JSON du refus de prise en charge est lu", async () => {
    const id = await semer({});
    const membre = membres[membres.length - 1]!;
    await prisma.teamMemberEvent.create({
      data: {
        memberId: membre,
        action: "demande.prise_en_charge_refusee",
        actor: "systeme",
        details: { demandeId: id, motif: "occupee" },
      },
    });
    const d = doublures();
    await a.passerAlertesAppel(min(1), prisma, d.dep);
    expect(d.mesCles(id).find((e) => e.cle.startsWith("appel-u1:"))!.texte).toContain(
      "Entreprise déjà suivie",
    );
  });

  it("échecs : comptés en base par demande ET étape, un seul e-mail de repli au 3e", async () => {
    const id = await semer({});
    const d = doublures("echec");
    for (const t of [1, 2, 3, 4, 5]) await a.passerAlertesAppel(min(t), prisma, d.dep);
    const echecs = await prisma.teamMemberEvent.findMany({
      where: {
        action: a.ACTION_ALERTE_ECHEC,
        AND: [
          { details: { path: ["demandeId"], equals: id } },
          { details: { path: ["etape"], equals: "u1" } },
        ],
      },
    });
    expect(echecs).toHaveLength(a.SEUIL_ECHECS_ALERTE_APPEL);
    expect(d.replis.filter((j) => j === a.jobIdRepliAlerteAppel("u1", id))).toHaveLength(1);
  });
});
