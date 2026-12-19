/**
 * « Rappels annoncés, sans nouvelles » contre un VRAI Postgres : la requête et ses exclusions.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/rappels-sans-suite-postgres.spec.ts
 *
 * Sème ses propres lignes (motif `test-rappels-sans-suite`) et les retire. Sans `DATABASE_URL` jetable, il se SAUTE.
 */
// @vitest-environment node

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

describe.skipIf(!jetable)("rappels annoncés sans nouvelles, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let lire: typeof import("@/server/equipe/demandes/rappels-sans-suite").lireRappelsSansSuite;

  const TAG = "test-rappels-sans-suite";
  // Un lundi : les rappels annoncés plus de sept jours civils avant sont échus.
  const MAINTENANT = new Date("2027-02-15T10:00:00.000Z");
  const jours = (n: number) => new Date(MAINTENANT.getTime() - n * 86_400_000);
  const demandes: string[] = [];
  const soumissions: string[] = [];
  const membres: string[] = [];

  async function semer(
    o: {
      regime?: string;
      sansContact?: boolean;
      repriseAt?: Date;
      effacement?: boolean;
      soumissionSupprimee?: boolean;
      issue?: string;
      exclueCampagne?: boolean;
      effacementSansDate?: boolean;
      nomContact?: string;
    } = {},
  ) {
    const id = randomUUID();
    const submissionId = randomUUID();
    const memberId = randomUUID();
    demandes.push(id);
    soumissions.push(submissionId);
    membres.push(memberId);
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
        companyName: `Entreprise ${id.slice(0, 6)}`,
        contactName: o.nomContact ?? "Alex Martin",
        contactEmail: `${submissionId}@exemple.invalid`,
        details: {},
        deletedAt: o.soumissionSupprimee ? jours(1) : null,
      },
    });
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId,
        memberId,
        informe: TAG,
        apporteurId: randomUUID(),
        regime: o.regime ?? "appel_v4",
        repriseAt: o.repriseAt ?? null,
        issue: o.issue ?? "en_cours",
        campagneExclueAt: o.effacement || o.exclueCampagne ? jours(1) : null,
        campagneExclueMotif:
          o.effacement || o.effacementSansDate
            ? "effacement"
            : o.exclueCampagne
              ? "opposition"
              : null,
      },
    });
    return { id, sansContact: o.sansContact === true };
  }

  async function ligne(
    demandeId: string,
    o: {
      declare: Date;
      suite?: string | null;
      suiteAt?: Date | null;
      nature?: string;
      controle?: string;
      remplaceId?: string;
      id?: string;
    },
  ) {
    const id = o.id ?? randomUUID();
    await prisma.teamMemberDemandeAppel.create({
      data: {
        id,
        demandeId,
        auteur: "apporteur",
        nature: o.nature ?? "contact",
        faitAt: o.declare,
        declareAt: o.declare,
        moyen: "telephone",
        suite: o.suite === undefined ? "rappel" : o.suite,
        suiteAt: o.suiteAt === undefined ? jours(14) : o.suiteAt,
        controle: o.controle ?? "a_controler",
        remplaceId: o.remplaceId ?? null,
      },
    });
    return id;
  }

  /** Une demande à contact noté, dont la dernière ligne annonce un rappel : la base de chaque cas. */
  async function rappel(
    o: Parameters<typeof semer>[0] & { suiteAt?: Date; suite?: string } = {},
    declare = jours(20),
  ) {
    const d = await semer(o);
    const l = await ligne(d.id, {
      declare,
      suiteAt: o.suiteAt ?? jours(14),
      suite: o.suite ?? "rappel",
    });
    if (!d.sansContact)
      await prisma.teamMemberDemande.update({ where: { id: d.id }, data: { appelContactId: l } });
    return { ...d, ligneId: l };
  }

  const listees = async () => {
    const r = await lire(MAINTENANT);
    return r.lignes.map((l) => l.demandeId).filter((id) => demandes.includes(id));
  };

  beforeAll(async () => {
    process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);
    ({ prisma } = await import("@/lib/prisma"));
    ({ lireRappelsSansSuite: lire } = await import("@/server/equipe/demandes/rappels-sans-suite"));
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberDemandeAppel.deleteMany({ where: { demandeId: { in: demandes } } });
    await prisma.teamMemberDemande.deleteMany({ where: { informe: TAG } });
    await prisma.submission.deleteMany({ where: { id: { in: soumissions } } });
    await prisma.teamMember.deleteMany({ where: { id: { in: membres } } });
    await prisma.$disconnect();
  });

  it("liste le rappel échu, avec l'entreprise et la date annoncée", async () => {
    const a = await rappel();
    const r = await lire(MAINTENANT);
    const l = r.lignes.find((x) => x.demandeId === a.id);
    expect(l).toBeDefined();
    expect(l!.rappelAnnonceLe.toISOString()).toBe(jours(14).toISOString());
    expect(l!.entreprise).toMatch(/^Entreprise /);
  });

  it("plus ancien d'abord", async () => {
    const recent = await rappel({ suiteAt: jours(10) });
    const ancien = await rappel({ suiteAt: jours(30) });
    const ids = await listees();
    expect(ids.indexOf(ancien.id)).toBeLessThan(ids.indexOf(recent.id));
  });

  it("délai pas écoulé : cinq jours ouvrés non dépassés, jamais listé", async () => {
    // Annoncé il y a 3 jours civils, et annoncé il y a 8 jours mais un week-end plus tôt n'aide pas : 5 jours ouvrés.
    const trop_tot = await rappel({ suiteAt: jours(3) });
    const limite = await rappel({ suiteAt: jours(6) }); // lundi 8 février : dernier jour accordé le lundi 15 : pas dépassé
    const ids = await listees();
    expect(ids).not.toContain(trop_tot.id);
    expect(ids).not.toContain(limite.id);
  });

  it("une ligne postérieure (essai, contact) : plus listé", async () => {
    const a = await rappel();
    await ligne(a.id, { declare: jours(5), nature: "essai", suite: null, suiteAt: null });
    expect(await listees()).not.toContain(a.id);
  });

  it("ligne remplacée par une correction qui n'annonce plus de rappel : plus listé", async () => {
    const a = await rappel();
    await ligne(a.id, { declare: jours(19), suite: "rdv", suiteAt: null, remplaceId: a.ligneId });
    expect(await listees()).not.toContain(a.id);
  });

  it("correction déclarée au même instant que la ligne qu'elle remplace : la ligne remplacée ne compte plus", async () => {
    const d = await semer();
    const at = jours(20);
    const originale = await ligne(d.id, {
      declare: at,
      id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
    });
    await ligne(d.id, {
      declare: at,
      id: "00000000-0000-4000-8000-000000000001",
      suite: "rdv",
      suiteAt: null,
      remplaceId: originale,
    });
    await prisma.teamMemberDemande.update({
      where: { id: d.id },
      data: { appelContactId: originale },
    });
    expect(await listees()).not.toContain(d.id);
  });

  it("reprise par l'équipe : jamais listé", async () => {
    const a = await rappel({ repriseAt: jours(2) });
    expect(await listees()).not.toContain(a.id);
  });

  it("autre régime, ou aucun contact noté : jamais listé", async () => {
    const autre = await rappel({ regime: "garde_v3" });
    const sans = await rappel({ sansContact: true });
    const ids = await listees();
    expect(ids).not.toContain(autre.id);
    expect(ids).not.toContain(sans.id);
  });

  it("autre suite que « rappel » (rendez-vous, documentation) : jamais listé", async () => {
    const rdv = await rappel({ suite: "rdv" });
    const doc = await rappel({ suite: "documentation" });
    const ids = await listees();
    expect(ids).not.toContain(rdv.id);
    expect(ids).not.toContain(doc.id);
  });

  it("appel non retenu, effacement demandé, soumission en corbeille : jamais listé", async () => {
    const nr = await rappel();
    await prisma.teamMemberDemandeAppel.update({
      where: { id: nr.ligneId },
      data: { controle: "non_retenue" },
    });
    const ef = await rappel({ effacement: true });
    const corbeille = await rappel({ soumissionSupprimee: true });
    const ids = await listees();
    expect(ids).not.toContain(nr.id);
    expect(ids).not.toContain(ef.id);
    expect(ids).not.toContain(corbeille.id);
  });

  it("issue autre que « en_cours » (sans suite, commande…) : jamais listé", async () => {
    const sansSuite = await rappel({ issue: "sans_suite" });
    const commande = await rappel({ issue: "commande" });
    const ids = await listees();
    expect(ids).not.toContain(sansSuite.id);
    expect(ids).not.toContain(commande.id);
  });

  it("motif « effacement » posé sans date d'exclusion : jamais listé (garde propre au motif)", async () => {
    const a = await rappel({ effacementSansDate: true });
    expect(await listees()).not.toContain(a.id);
  });

  it("exclusion de campagne posée (hors effacement) : jamais listé", async () => {
    const a = await rappel({ exclueCampagne: true });
    expect(await listees()).not.toContain(a.id);
  });

  it("une ligne « opposition » au journal, même plus ancienne que le rappel : jamais listé", async () => {
    const a = await rappel();
    await ligne(a.id, { declare: jours(25), suite: "opposition", suiteAt: null });
    expect(await listees()).not.toContain(a.id);
  });

  it("demande d'essai : écartée avec son nombre, puis listée et étiquetée avec tests: true", async () => {
    const essai = await rappel({ nomContact: "Test Essai" });
    const vraie = await rappel();
    const defaut = await lire(MAINTENANT);
    const idsDefaut = defaut.lignes.map((l) => l.demandeId);
    expect(idsDefaut).not.toContain(essai.id);
    expect(idsDefaut).toContain(vraie.id);
    expect(defaut.ecarteesCommeTest).toBeGreaterThanOrEqual(1);
    expect(defaut.lignes.every((l) => !l.testProbable)).toBe(true);
    const avec = await lire(MAINTENANT, { tests: true });
    const l = avec.lignes.find((x) => x.demandeId === essai.id);
    expect(l?.testProbable).toBe(true);
    expect(avec.lignes.find((x) => x.demandeId === vraie.id)?.testProbable).toBe(false);
    expect(avec.ecarteesCommeTest).toBe(0);
    expect(JSON.stringify(avec)).not.toMatch(/Test Essai|exemple\.invalid/);
  });

  it("la limite coupe", async () => {
    await rappel();
    await rappel();
    const r = await lire(MAINTENANT, { limite: 1 });
    expect(r.lignes).toHaveLength(1);
    expect(r.plus).toBe(true);
  });
});
