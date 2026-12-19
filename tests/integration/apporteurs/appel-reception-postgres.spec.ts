/**
 * RÉCEPTION D'UNE DEMANDE SOUS LE RÉGIME « appel_v4 », contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/appel-reception-postgres.spec.ts
 *
 * Sème ses propres lignes (SIREN fictifs, préfixe de motif `test-appel-reception`) et les supprime. Sans `DATABASE_URL`
 * d'une base jetable, il se SAUTE. Aucun e-mail, aucune file : `poserGarde`, `regimeDemande` et le garde de
 * `creerPresentation` seulement.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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

// Le registre public n'est jamais interrogé : le garde de `creerPresentation` refuse avant d'écrire.
vi.mock("@/features/apporteurs-reseau/registre-presentation", () => ({
  constaterRegistre: async () => ({ etat: "active", ville: null }),
  enregistrerConstat: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/annuaire", () => ({
  lireEtablissementParSiret: async () => ({ ok: false }),
}));

describe.skipIf(!jetable)("réception appel_v4 sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let g: typeof import("@/server/equipe/demandes/garde");
  let p: typeof import("@/features/apporteurs-reseau/presentations");
  let o: typeof import("@/features/apporteurs-reseau/option-appel");

  const TAG = "test-appel-reception";
  const CLE = "equipe.appel_reception";
  const S1 = "552100554";
  const S2 = "732829320";
  const S3 = "404833048";
  const S4 = "775665912";
  const S5 = "380129866";
  const S6 = "542065479";
  const S7 = "309117242";
  const ids: string[] = [];
  const apporteurs: string[] = [];
  const members: string[] = [];
  const RECUE = new Date("2026-12-21T09:30:00.000Z");

  async function interrupteur(actif: boolean) {
    const value = { actif, depuis: actif ? "2026-12-01T00:00:00.000Z" : null };
    await prisma.siteSetting.upsert({
      where: { key: CLE },
      create: { key: CLE, value },
      update: { value },
    });
    // Le cache de 30 s des interrupteurs ne doit jamais masquer un changement fait par le test.
    (await import("@/server/equipe/interrupteurs")).viderCacheInterrupteursEquipe();
  }

  async function semer(o: {
    siren: string | null;
    siret?: string | null;
    apporteurId?: string;
    regime?: string | null;
    etat?: string | null;
    promesse?: boolean;
    jusqu?: Date | null;
  }) {
    const id = randomUUID();
    const memberId = randomUUID();
    ids.push(id);
    members.push(memberId);
    // Les traces (`team_member_events`) portent une clé étrangère vers `team_members`.
    await prisma.teamMember.create({
      data: {
        id: memberId,
        slug: `${TAG}-${memberId}`,
        category: "test",
        firstName: "Test",
        jobTitle: "Test",
      },
    });
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId: randomUUID(),
        memberId,
        informe: TAG,
        siren: o.siren,
        siret: o.siret ?? null,
        apporteurId: o.apporteurId ?? randomUUID(),
        regime: o.regime === undefined ? "appel_v4" : o.regime,
        appelEtat: o.etat ?? null,
        promesseClientAt: o.promesse ? new Date("2026-12-21T10:00:00Z") : null,
        gardeJusquAt: o.jusqu ?? null,
      },
    });
    return id;
  }

  const ligne = async (id: string) => prisma.teamMemberDemande.findUniqueOrThrow({ where: { id } });

  async function recevoir(a: {
    siren: string | null;
    siret?: string | null;
    apporteurId?: string;
  }) {
    const apporteurId = a.apporteurId ?? randomUUID();
    const id = await semer({ siren: a.siren, siret: a.siret ?? null, apporteurId });
    const issue = await g.poserGarde(
      {
        id,
        memberId: randomUUID(),
        apporteurId,
        siren: a.siren,
        siret: a.siret ?? null,
        regime: "appel_v4",
      },
      RECUE,
      null,
      prisma,
    );
    return { id, issue, apporteurId };
  }

  async function apporteurAvecSiren(siren: string | null, statut = "signe") {
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: statut as "signe",
        prenom: "x",
        nom: "x",
        email: "x",
        emailHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
        siren,
      },
    });
    return id;
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    g = await import("@/server/equipe/demandes/garde");
    p = await import("@/features/apporteurs-reseau/presentations");
    o = await import("@/features/apporteurs-reseau/option-appel");
  });

  beforeEach(async () => {
    await interrupteur(true);
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberDemande.deleteMany({ where: { informe: TAG } });
    await prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: members } } });
    await prisma.teamMember.deleteMany({ where: { id: { in: members } } });
    await prisma.apporteurAvenant.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.priseEnChargeSociete.deleteMany({
      where: { siren: { in: [S1, S2, S3, S4, S5, S6, S7] } },
    });
    await prisma.siteSetting.deleteMany({ where: { key: CLE } });
    await prisma.$disconnect();
  });

  describe("regimeDemande", () => {
    // Lecture de l'avenant injectée : la vraie fonction est fermée par défaut (le marquage viendra avec le lot de l'avenant).
    const avenantOuvert = async (_a: string, date: Date) => date > new Date("2026-12-20T00:00:00Z");

    it("fermé par défaut : sans lecture injectée, jamais appel_v4, même interrupteur allumé et apporteur actif", async () => {
      const a = await apporteurAvecSiren(null);
      expect(await g.avenantAppelEnVigueur(a, RECUE, prisma)).toBe(false);
      expect(await g.regimeDemande(a, RECUE, prisma)).toBeNull();
    });

    it("interrupteur éteint : jamais appel_v4 ; allumé + signé + avenant en vigueur : appel_v4", async () => {
      const a = await apporteurAvecSiren(null);
      await interrupteur(false);
      expect(await g.regimeDemande(a, RECUE, prisma, avenantOuvert)).toBeNull();
      await interrupteur(true);
      expect(await g.regimeDemande(a, RECUE, prisma, avenantOuvert)).toBe("appel_v4");
      // Avenant pas encore en vigueur à la réception : pas de régime.
      expect(
        await g.regimeDemande(a, new Date("2026-12-19T00:00:00Z"), prisma, avenantOuvert),
      ).toBeNull();
      // Apporteur plus actif.
      await prisma.apporteurReseau.update({ where: { id: a }, data: { statut: "resilie" } });
      expect(await g.regimeDemande(a, RECUE, prisma, avenantOuvert)).toBeNull();
    });
  });

  describe("poserGarde sous appel_v4", () => {
    it("entreprise libre : heure limite et promesse écrites, fenêtre de rappel laissée vide", async () => {
      const r = await recevoir({ siren: S1, siret: `${S1}00011` });
      expect(r.issue.statut).toBe("garde");
      const l = await ligne(r.id);
      expect(l.regime).toBe("appel_v4");
      expect(l.gardeJusquAt).toBeInstanceOf(Date);
      expect(l.promesseClientAt).toBeInstanceOf(Date);
      expect(l.fenetreRappelFinAt).toBeNull();
      expect(l.repriseAt).toBeNull();
    });

    it("sans SIRET : l'offre est posée (aucune exclusion), sans rien comparer", async () => {
      const r = await recevoir({ siren: null, siret: null });
      expect(r.issue.statut).toBe("garde");
      expect((await ligne(r.id)).gardeJusquAt).toBeInstanceOf(Date);
    });

    it("lit le régime de la LIGNE : une ligne sans régime n'est jamais touchée", async () => {
      const id = await semer({ siren: S2, regime: null });
      const issue = await g.poserGarde(
        { id, memberId: randomUUID(), apporteurId: randomUUID(), siren: S2, regime: "appel_v4" },
        RECUE,
        null,
        prisma,
      );
      expect(issue.statut).toBe("non_ecrit");
      const l = await ligne(id);
      expect([l.regime, l.gardeJusquAt, l.promesseClientAt]).toEqual([null, null, null]);
    });

    it("option d'un AUTRE apporteur sur le même établissement : demande rendue à l'équipe, aucune prise en charge créée", async () => {
      await semer({ siren: S3, siret: `${S3}00019`, etat: "option" });
      const r = await recevoir({ siren: S3, siret: `${S3}00019` });
      expect(r.issue.statut).toBe("prise_en_charge");
      const l = await ligne(r.id);
      expect(l.repriseAt).not.toBeNull();
      expect(l.reprisePar).toBe("systeme");
      expect(l.gardeJusquAt).toBeNull();
      expect(l.promesseClientAt).not.toBeNull();
      expect(l.regime).toBe("appel_v4");
      expect(await prisma.priseEnChargeSociete.count({ where: { siren: S3 } })).toBe(0);
    });

    it("offre ouverte d'un autre (appel_v4 ou garde_v3) : rendue à l'équipe ; un établissement différent reste libre", async () => {
      const futur = new Date(Date.now() + 3_600_000);
      await semer({ siren: S4, siret: `${S4}00012`, promesse: true, jusqu: futur });
      await semer({
        siren: S5,
        siret: `${S5}00014`,
        promesse: true,
        jusqu: futur,
        regime: "garde_v3",
      });
      expect((await recevoir({ siren: S4, siret: `${S4}00012` })).issue.statut).toBe(
        "prise_en_charge",
      );
      expect((await recevoir({ siren: S5, siret: `${S5}00014` })).issue.statut).toBe(
        "prise_en_charge",
      );
      expect((await recevoir({ siren: S4, siret: `${S4}00020` })).issue.statut).toBe("garde");
    });

    it("prise en charge vivante : rendue à l'équipe sans en créer une seconde", async () => {
      await prisma.priseEnChargeSociete.create({
        data: {
          siren: S6,
          siret: null,
          enregistreeAt: new Date("2026-12-01T00:00:00Z"),
          reserveeJusquAt: new Date("2027-01-30T00:00:00Z"),
          parId: "systeme",
          motif: TAG,
        },
      });
      const r = await recevoir({ siren: S6, siret: `${S6}00011` });
      expect(r.issue.statut).toBe("prise_en_charge");
      // Motif dédié : aucune offre n'a existé, ce n'est pas une offre caduque.
      expect((await ligne(r.id)).repriseMotif).toBe("occupee_a_reception");
      expect(await prisma.priseEnChargeSociete.count({ where: { siren: S6 } })).toBe(1);
    });

    it("entreprise de l'apporteur lui-même : rendue à l'équipe ; deux SIREN vides ne sont jamais égaux", async () => {
      const lui = await apporteurAvecSiren(S7);
      const r = await recevoir({ siren: S7, siret: `${S7}00018`, apporteurId: lui });
      expect(r.issue.statut).toBe("prise_en_charge");
      expect((await ligne(r.id)).repriseMotif).toBe("occupee_a_reception");
      const sans = await apporteurAvecSiren(null);
      const v = await recevoir({ siren: null, siret: null, apporteurId: sans });
      expect(v.issue.statut).toBe("garde");
      expect(o.memeEntrepriseQueLApporteur(null, null)).toBe(false);
      expect(o.memeEntrepriseQueLApporteur("", "")).toBe(false);
    });

    it("interrupteur éteint au moment de la pose : échec fermé, la demande va à l'équipe, aucune offre", async () => {
      await interrupteur(false);
      const r = await recevoir({ siren: "123456782", siret: "12345678200010" });
      expect(r.issue.statut).toBe("prise_en_charge");
      expect((await ligne(r.id)).gardeJusquAt).toBeNull();
    });

    it("beaucoup d'établissements sur le même SIREN : l'offre du même établissement n'est pas manquée (filtre en base)", async () => {
      const siren = "552081317";
      const siret = `${siren}00040`;
      const autres = await apporteurAvecSiren(null);
      for (let i = 0; i < 105; i++)
        await semer({
          siren,
          siret: `${siren}${String(100 + i).padStart(5, "0")}`.slice(0, 14),
          etat: "option",
          apporteurId: autres,
        });
      await semer({ siren, siret, etat: "option", apporteurId: autres });
      const r = await recevoir({ siren, siret });
      expect(r.issue.statut).toBe("prise_en_charge");
    });

    it("interrupteur éteint SANS vider le cache : la pose le relit dans la transaction et rend la demande à l'équipe", async () => {
      const { interrupteurEquipeActif, CLES_EQUIPE } =
        await import("@/server/equipe/interrupteurs");
      expect(await interrupteurEquipeActif(CLES_EQUIPE.appelReception, prisma)).toBe(true); // met le cache à « allumé »
      await prisma.siteSetting.update({
        where: { key: CLE },
        data: { value: { actif: false, depuis: null } },
      });
      const r = await recevoir({ siren: "732829320", siret: "73282932000074" });
      expect(r.issue.statut).toBe("prise_en_charge");
      expect((await ligne(r.id)).gardeJusquAt).toBeNull();
    });

    it("deux réceptions SIMULTANÉES sur le même établissement : une seule offre, l'autre va à l'équipe", async () => {
      const siren = "443061841";
      const siret = `${siren}00034`;
      const lots = await Promise.all([recevoir({ siren, siret }), recevoir({ siren, siret })]);
      const statuts = lots.map((l) => l.issue.statut).sort();
      expect(statuts).toEqual(["garde", "prise_en_charge"]);
      const offres = await prisma.teamMemberDemande.count({
        where: { siren, informe: TAG, gardeJusquAt: { not: null }, repriseAt: null },
      });
      expect(offres).toBe(1);
    });
  });

  describe("garde_v3 inchangé, avec l'heure annoncée écrite à la reprise (reprendreTout)", () => {
    it("la reprise immédiate d'une ligne garde_v3 écrit aussi promesse_client_at", async () => {
      await interrupteurGardeEteint();
      const id = await semer({ siren: "380129866", regime: null });
      const issue = await g.poserGarde(
        { id, memberId: randomUUID(), apporteurId: randomUUID(), siren: "380129866" },
        RECUE,
        null,
        prisma,
        async () => "garde_v3",
      );
      expect(issue.statut).toBe("prise_en_charge");
      const l = await ligne(id);
      expect(l.regime).toBe("garde_v3");
      expect(l.promesseClientAt).toBeInstanceOf(Date);
    });
  });

  describe("passerGardes : ligne appel_v4 dont l'offre n'a pas été posée", () => {
    const MAINTENANT = new Date("2026-12-21T10:00:00.000Z");
    const vieille = async (id: string) =>
      prisma.teamMemberDemande.update({
        where: { id },
        data: { creeAt: new Date("2026-12-21T09:00:00.000Z") },
      });
    const dep = () => ({
      envoyer: vi.fn(async () => ""),
      alerter: vi.fn(async () => undefined),
      priseEnCharge: vi.fn(async () => ({ ok: true as const })),
    });

    for (const allume of [true, false]) {
      it(`la réception ne reprend PAS l'orpheline appel_v4 (interrupteur des gardes ${allume ? "allumé" : "éteint"}) : l'échéance est seule à le faire`, async () => {
        if (allume) {
          await prisma.siteSetting.upsert({
            where: { key: "equipe.garde_demandes" },
            create: {
              key: "equipe.garde_demandes",
              value: { actif: true, depuis: "2026-12-01T00:00:00.000Z" },
            },
            update: { value: { actif: true, depuis: "2026-12-01T00:00:00.000Z" } },
          });
          (await import("@/server/equipe/interrupteurs")).viderCacheInterrupteursEquipe();
        } else await interrupteurGardeEteint();
        const id = await semer({ siren: null });
        await vieille(id);
        const d = dep();
        await g.passerGardes(MAINTENANT, prisma, d as never);
        const l = await ligne(id);
        expect(l.repriseAt).toBeNull();
        expect(d.envoyer).not.toHaveBeenCalled();
        expect(
          d.alerter.mock.calls.filter(
            (c: unknown[]) => (c[0] as { demandeId?: string } | undefined)?.demandeId === id,
          ),
        ).toHaveLength(0);
        await interrupteurGardeEteint();
      });
    }

    async function echeance() {
      const e = await import("@/server/equipe/demandes/echeance-appel");
      return (t: Date) =>
        e.passerEcheancesAppel(t, prisma as never, {
          ...e.DEPENDANCES_ECHEANCE,
          heure: async () => t,
        });
    }
    const APRES = new Date("2026-12-21T12:00:00.000Z");

    it("panne de pose : la ligne reste sans heure limite ; la réception n'y touche pas, l'échéance la reprend UNE fois (appel_sans_offre, sans prise en charge)", async () => {
      const id = await semer({ siren: S1, siret: `${S1}00011` });
      await vieille(id);
      const enPanne = new Proxy(prisma, {
        get: (cible, nom) =>
          nom === "$transaction"
            ? async () => {
                throw new Error("base indisponible");
              }
            : Reflect.get(cible, nom),
      }) as typeof prisma;
      await g
        .poserGarde(
          {
            id,
            memberId: randomUUID(),
            apporteurId: randomUUID(),
            siren: S1,
            siret: `${S1}00011`,
            regime: "appel_v4",
          },
          RECUE,
          null,
          enPanne,
        )
        .catch(() => undefined);
      expect((await ligne(id)).gardeJusquAt).toBeNull();
      const d = dep();
      await g.passerGardes(MAINTENANT, prisma, d as never);
      expect((await ligne(id)).repriseAt).toBeNull();
      const passer = await echeance();
      const r1 = await passer(APRES);
      const r2 = await passer(APRES);
      const l = await ligne(id);
      expect(l.repriseAt).toBeInstanceOf(Date);
      expect(l.repriseMotif).toBe("appel_sans_offre");
      expect(r1.sansOffre).toBeGreaterThanOrEqual(1);
      expect(r2.sansOffre).toBe(0);
      expect(await prisma.priseEnChargeSociete.count({ where: { siren: S1 } })).toBe(0);
      expect(d.alerter).not.toHaveBeenCalled();
    });

    it("deux passages consécutifs ET simultanés (réception + échéance) : une seule reprise, une seule trace, aucune prise en charge", async () => {
      for (const simultane of [false, true]) {
        const id = await semer({ siren: S2, siret: `${S2}00019` });
        await vieille(id);
        const d = dep();
        const passer = await echeance();
        if (simultane)
          await Promise.all([
            g.passerGardes(APRES, prisma, d as never),
            passer(APRES),
            passer(APRES),
            g.passerGardes(APRES, prisma, d as never),
          ]);
        else {
          await g.passerGardes(APRES, prisma, d as never);
          await passer(APRES);
          await g.passerGardes(APRES, prisma, d as never);
          await passer(APRES);
        }
        const l = await ligne(id);
        expect(l.repriseMotif).toBe("appel_sans_offre");
        expect(
          d.alerter.mock.calls.filter(
            (c: unknown[]) => (c[0] as { demandeId?: string } | undefined)?.demandeId === id,
          ),
        ).toHaveLength(0);
        const traces = await prisma.teamMemberEvent.count({
          where: { action: "demande.reprise", details: { path: ["demandeId"], equals: id } },
        });
        expect(traces).toBe(1);
        expect(await prisma.priseEnChargeSociete.count({ where: { siren: S2 } })).toBe(0);
        await prisma.teamMemberDemande.delete({ where: { id } });
      }
    });

    it("une option ouverte (appel_etat posé) n'est jamais prise pour une orpheline", async () => {
      const id = await semer({ siren: null, etat: "option" });
      await vieille(id);
      await g.passerGardes(MAINTENANT, prisma, dep() as never);
      expect((await ligne(id)).repriseAt).toBeNull();
    });
  });

  describe("creerPresentation", () => {
    it("refuse (texte neutre) dès qu'une offre ou une option appel_v4 est ouverte, y compris pour le titulaire", async () => {
      const siren = "356000000";
      const siret = `${siren}00048`;
      const titulaire = await apporteurAvecSiren(null);
      await semer({ siren, siret, etat: "option", apporteurId: titulaire });
      const saisie = (apporteurId: string) => ({
        apporteurId,
        siret,
        denomination: "Société d'essai",
        personneNom: "Test",
        personneEmail: "personne@example.invalid",
      });
      const autre = await apporteurAvecSiren(null);
      for (const qui of [autre, titulaire]) {
        const r = await p.creerPresentation(saisie(qui) as never, RECUE);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.message).toBe(p.MESSAGE_DOUBLON_CONSOLE);
      }
      expect(
        await prisma.presentationEntreprise.count({
          where: { apporteurId: { in: [autre, titulaire] } },
        }),
      ).toBe(0);
    });

    it("une option reprise ou une offre échue ne retient plus rien", async () => {
      const siren = "552081317";
      await semer({ siren, siret: `${siren}00011`, etat: "option" });
      const lire = (maintenant: Date) =>
        o.offreOuOptionOuverte(prisma, {
          siren,
          siret: `${siren}00011`,
          regimes: ["appel_v4"],
          maintenant,
        });
      expect(await lire(RECUE)).toBe(true);
      await prisma.teamMemberDemande.updateMany({
        where: { siren, informe: TAG },
        data: { repriseAt: RECUE },
      });
      expect(await lire(RECUE)).toBe(false);
    });
  });

  async function interrupteurGardeEteint() {
    await prisma.siteSetting.deleteMany({ where: { key: "equipe.garde_demandes" } });
    (await import("@/server/equipe/interrupteurs")).viderCacheInterrupteursEquipe();
  }
});
