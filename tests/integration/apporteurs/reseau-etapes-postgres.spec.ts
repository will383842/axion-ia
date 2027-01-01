/**
 * Étapes des contrats vers le CRM (ADR 0051 § m), contre un vrai Postgres ; le CRM est une doublure.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/reseau-etapes-postgres.spec.ts
 *
 * Sème ses propres lignes. Sans `DATABASE_URL` jetable, il est sauté. Aucune donnée réelle.
 */
import { createHash, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Les alertes passent par Redis, absent ici.
const alerte = vi.hoisted(() => vi.fn(async (_: unknown) => undefined));
vi.mock("@/server/crm-sync/alerts", () => ({ alertCrmSync: alerte }));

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

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
type Corps = Record<string, unknown>;

describe.skipIf(!jetable)("réseau apporteurs : étapes des contrats sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let balayer: typeof import("@/server/crm-sync/reseau-apporteur").balayerReseauApporteurs;
  let hacher: typeof import("@/lib/security/email-hash").hashEmailForLookup;
  let connusActifs: typeof import("@/server/crm-sync/apporteurs-actifs-connus").apporteursConnusActifs;
  const semes: string[] = [];
  let envoyes: Corps[] = [];
  let avantReponse: ((c: Corps) => Promise<void>) | null = null;
  /** Réponse du CRM à la place du « cree » habituel. */
  let reponse: (() => Response) | null = null;
  let plancher: Date;
  let plancherReel = 0;
  let horloge = Date.parse("2026-12-28T10:00:00.000Z");
  const passage = async () => {
    envoyes = [];
    horloge += 3_600_000;
    return balayer(new Date(horloge));
  };

  const reglages = (x: Record<string, string> = {}) => {
    const tout = {
      // La clé des essais « e-mails écrits à la main » : ils laissent dans la base de la CI des
      // lignes sans empreinte, qu'un effacement doit pouvoir relire.
      PII_ENCRYPTION_KEY: "ab".repeat(32),
      CRM_SYNC_ENABLED: "true",
      CRM_SYNC_RESEAU_ENABLED: "true",
      CRM_SYNC_RESEAU_ETAPES_ENABLED: "true",
      CRM_SYNC_RESEAU_EMPREINTES_ENABLED: "true",
      CRM_SYNC_RESEAU_NOMS_ENABLED: "false",
      CRM_SYNC_RESEAU_NOMS_RETIRER_ENABLED: "false",
      CRM_RESEAU_INFORMES_DEPUIS: "2026-01-01T00:00:00+01:00",
      CRM_RESEAU_URL:
        "https://crm.exemple.invalid/api/internal/partners/v1/reseau-apporteur-synchro",
      CRM_RESEAU_KID: "kid-1",
      CRM_RESEAU_SECRET: "x".repeat(40),
      ...x,
    };
    for (const [k, v] of Object.entries(tout)) vi.stubEnv(k, v);
  };

  beforeAll(async () => {
    reglages();
    // Les noms sont essayés comme après la mise à jour de la mention (`mention-publiee.spec.ts`).
    const config = await import("@/server/crm-sync/config");
    config.MENTION_PUBLIEE.noms = true;
    // Les essais sont datés de 2026 : plancher de « informé » abaissé, éprouvé à part.
    plancher = config.PLANCHER_INFORMES;
    plancherReel = plancher.getTime();
    plancher.setTime(0);
    ({ prisma } = await import("@/lib/prisma"));
    ({ balayerReseauApporteurs: balayer } = await import("@/server/crm-sync/reseau-apporteur"));
    ({ hashEmailForLookup: hacher } = await import("@/lib/security/email-hash"));
    ({ apporteursConnusActifs: connusActifs } =
      await import("@/server/crm-sync/apporteurs-actifs-connus"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: string, init: RequestInit) => {
        const c = JSON.parse(init.body as string) as Corps;
        envoyes.push(c);
        if (avantReponse) await avantReponse(c);
        if (reponse) return reponse();
        return new Response(JSON.stringify({ ok: true, resultat: "cree" }), { status: 200 });
      }),
    );
  });

  beforeEach(async () => {
    avantReponse = null;
    reponse = null;
    alerte.mockClear();
    reglages();
    // Chaque essai repart d'une base vide de dossiers semés (le journal des changements reste).
    await prisma.crmReseauSynchro.deleteMany({ where: { apporteurId: { in: semes } } });
    await prisma.emailOpposition.deleteMany({});
    await prisma.emailLog.deleteMany({ where: { entityId: { in: semes } } });
    await prisma.apporteurConnexion.deleteMany({ where: { apporteurId: { in: semes } } });
    await prisma.apporteurReseauRetrait.deleteMany({ where: { apporteurId: { in: semes } } });
    await prisma.submission.deleteMany({ where: { companyName: "essai-etapes" } });
    await prisma.apporteurReseau.deleteMany({
      where: { id: { in: semes }, NOT: { id: { in: avecJournal } } },
    });
    semes.length = 0;
  });
  const avecJournal: string[] = [];

  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await prisma?.$disconnect();
  });

  interface Semis {
    contrat?: "envoye" | "signe" | "contresigne";
    informe?: boolean;
    forme?: string | null;
  }

  async function semer(x: Semis = {}) {
    const id = randomUUID();
    const email = `essai-${id}@exemple.invalid`;
    const contrat = x.contrat ?? "envoye";
    semes.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Camille",
        nom: "Sentinelle",
        email,
        emailHash: hacher(email)!,
        statut: contrat === "contresigne" ? "signe" : "dossier_en_cours",
        statutJuridique: x.forme === undefined ? "sas" : x.forme,
        ...(contrat !== "envoye" ? { signeParApporteurAt: new Date("2026-12-01T10:00:00Z") } : {}),
        ...(contrat === "contresigne"
          ? {
              statut: "signe",
              signeParSocieteAt: new Date("2026-12-02T10:00:00Z"),
              contratSigneCle: "essai/contrat.pdf",
            }
          : {}),
      },
    });
    await prisma.emailLog.create({
      data: {
        template: "apporteur-dossier-lien",
        recipient: email,
        entityType: "ApporteurReseau",
        entityId: id,
        status: "sent",
        sentAt: new Date("2026-11-20T10:00:00Z"),
      },
    });
    if (x.informe !== false) {
      await prisma.submission.create({
        data: {
          type: "contact",
          companyName: "essai-etapes",
          contactName: "Camille",
          contactEmail: email,
          contactEmailHash: hacher(email)!,
          details: { unifiedType: "recrutement", subType: "candidature-commerciale" },
          submittedAt: new Date("2026-10-01T10:00:00Z"),
        },
      });
    }
    return { id, email };
  }

  /** Une fiche que le CRM a accusée avant la garde « sans empreinte » : la photo continue. */
  const dejaAccuse = (id: string) => {
    const le = new Date("2026-12-03T10:00:00Z");
    const suivi = { dernierEssaiLe: le, acquitteLe: le };
    return prisma.crmReseauSynchro.upsert({
      where: { apporteurId: id },
      create: { apporteurId: id, ...suivi },
      update: { empreinte: null, emisLe: null, ...suivi },
    });
  };

  const de = (id: string) =>
    envoyes.filter((c) => c["reference_externe"] === `site:apporteur:${id}`);

  const marquerEffacement = (email: string) =>
    prisma.emailOpposition.create({
      data: { emailHash: hacher(email)!, effacementDemandeLe: new Date("2026-12-27T00:00:00Z") },
    });
  const opposer = (email: string) =>
    prisma.emailOpposition.create({ data: { emailHash: hacher(email)! } });

  it("réglages neufs éteints, ou empreintes éteintes : mêmes octets qu'avant, aucun pré-contrat", async () => {
    const c = await semer({ contrat: "contresigne" });
    const p = await semer({ contrat: "signe" });
    const attendu = (le: unknown) =>
      JSON.stringify({
        reference_externe: `site:apporteur:${c.id}`,
        type: "societe",
        statut: "actif",
        contrat_signe_le: "2026-12-02",
        contrat_fin_le: null,
        emis_le: le,
      });
    for (const x of [
      { CRM_SYNC_RESEAU_ETAPES_ENABLED: "false" },
      {
        CRM_SYNC_RESEAU_EMPREINTES_ENABLED: "false",
        CRM_SYNC_RESEAU_NOMS_ENABLED: "true",
      },
    ]) {
      reglages(x);
      await dejaAccuse(c.id);
      await passage();
      expect(JSON.stringify(de(c.id)[0])).toBe(attendu(de(c.id)[0]!["emis_le"]));
      expect(de(p.id)).toEqual([]);
      const suivi = await prisma.crmReseauSynchro.findUnique({ where: { apporteurId: c.id } });
      expect(suivi!.empreinte).toBe(
        sha(JSON.stringify([`site:apporteur:${c.id}`, "societe", "actif", "2026-12-02", null])),
      );
    }
  });

  it("envoyé, signé, actif, résilié : une référence, quatre étapes", async () => {
    const a = await semer();
    await passage();
    expect(de(a.id)[0]).toMatchObject({
      statut: "en_attente",
      etape: "contrat_envoye",
      etape_le: "2026-11-20",
      contrat_signe_le: null,
      empreintes: [sha(a.email)],
    });
    expect(de(a.id)[0]).not.toHaveProperty("prenom");

    await prisma.apporteurReseau.update({
      where: { id: a.id },
      data: { signeParApporteurAt: new Date("2026-12-10T10:00:00Z") },
    });
    await passage();
    expect(de(a.id)[0]).toMatchObject({ etape: "contrat_signe", etape_le: "2026-12-10" });

    await prisma.apporteurReseau.update({
      where: { id: a.id },
      data: {
        statut: "signe",
        signeParSocieteAt: new Date("2026-12-12T10:00:00Z"),
        contratSigneCle: "essai/contrat.pdf",
      },
    });
    await passage();
    expect(de(a.id)[0]).toMatchObject({
      statut: "actif",
      etape: "actif",
      etape_le: "2026-12-12",
      contrat_signe_le: "2026-12-12",
    });

    await prisma.apporteurReseau.update({
      where: { id: a.id },
      data: { statut: "resilie", resilieAt: new Date("2026-12-20T10:00:00Z") },
    });
    await passage();
    expect(de(a.id)[0]).toMatchObject({
      statut: "termine",
      etape: "termine",
      etape_le: "2026-12-20",
      contrat_fin_le: "2026-12-20",
    });
  });

  it("sans forme juridique : type inconnu", async () => {
    const a = await semer({ forme: null });
    await passage();
    expect(de(a.id)[0]).toMatchObject({ type: "inconnu", etape: "contrat_envoye" });
  });

  it("personne non informée : ne part pas", async () => {
    const a = await semer({ informe: false });
    const c = await semer({ contrat: "contresigne", informe: false });
    await prisma.apporteurReseau.update({
      where: { id: c.id },
      data: { signeParApporteurAt: new Date("2025-01-01T00:00:00Z") },
    });
    await passage();
    expect(de(a.id)).toEqual([]);
    expect(de(c.id)).toEqual([]);
  });

  it("opposition avant contrat : jamais envoyé rien, déjà envoyé clôture sans empreinte", async () => {
    const jamais = await semer();
    const envoye = await semer({ contrat: "signe" });
    await opposer(jamais.email);
    await passage();
    expect(de(jamais.id)).toEqual([]);
    expect(de(envoye.id)).toHaveLength(1);

    reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    await opposer(envoye.email);
    await passage();
    expect(de(envoye.id)[0]).toMatchObject({
      statut: "termine",
      etape: "sans_suite",
      prenom: null,
      nom: null,
    });
    expect(de(envoye.id)[0]).not.toHaveProperty("empreintes");
    // Une clôture accusée n'est pas renvoyée.
    await passage();
    expect(de(envoye.id)).toEqual([]);
  });

  it("opposition avec un contrat en cours : le contrat continue", async () => {
    const c = await semer({ contrat: "contresigne" });
    await opposer(c.email);
    await passage();
    expect(de(c.id)[0]).toMatchObject({ etape: "actif", empreintes: [sha(c.email)] });
  });

  it("effacement : jamais envoyé rien ; déjà envoyé sans suite, ou suspendu sous contrat", async () => {
    const jamais = await semer();
    const avant = await semer();
    const sous = await semer({ contrat: "contresigne" });
    await marquerEffacement(jamais.email);
    await passage();
    expect(de(jamais.id)).toEqual([]);
    await marquerEffacement(avant.email);
    await marquerEffacement(sous.email);
    await passage();
    expect(de(avant.id)[0]).toMatchObject({ etape: "sans_suite", nom: null });
    expect(de(sous.id)[0]).toMatchObject({
      statut: "suspendu",
      etape: "suspendu",
      etape_le: "2026-12-27",
      nom: null,
    });
    expect(de(sous.id)[0]).not.toHaveProperty("empreintes");
  });

  it("dossier devenu essai : jamais envoyé rien, déjà envoyé clôture", async () => {
    const a = await semer();
    await passage();
    const { NOTE_ESSAI } = await import("@/features/apporteurs-reseau/dossier-essai");
    await prisma.apporteurReseau.update({ where: { id: a.id }, data: { noteInterne: NOTE_ESSAI } });
    await passage();
    expect(de(a.id)[0]).toMatchObject({ etape: "sans_suite", prenom: null, nom: null });
  });

  it("effacement complet : l'adresse et sa marque ne se retrouvent plus, la clôture part quand même", async () => {
    const a = await semer();
    reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    await passage();
    expect(de(a.id)[0]).toMatchObject({ nom: "Sentinelle" });
    const { eraseReseauApporteurForEmail } = await import("@/lib/rgpd-erase");
    expect((await eraseReseauApporteurForEmail(a.email)).apporteur).toBe("efface");
    await passage();
    expect(de(a.id)).toHaveLength(1);
    expect(de(a.id)[0]).toMatchObject({ etape: "sans_suite", prenom: null, nom: null });
    expect(de(a.id)[0]).not.toHaveProperty("empreintes");
    await passage();
    expect(de(a.id)).toEqual([]);
  });

  it("dossier d'essai en préavis : clos sans date future", async () => {
    const c = await semer({ contrat: "contresigne" });
    await passage();
    const { NOTE_ESSAI } = await import("@/features/apporteurs-reseau/dossier-essai");
    await prisma.apporteurReseau.update({ where: { id: c.id }, data: { noteInterne: NOTE_ESSAI } });
    await prisma.apporteurResiliation.create({
      data: {
        apporteurId: c.id,
        fondement: "11.1",
        initiative: "societe",
        notifieeLe: new Date("2026-12-28T00:00:00Z"),
        effetLe: new Date("2027-01-28T00:00:00Z"),
        parId: "essai",
      },
    });
    await passage();
    expect(de(c.id)[0]).toMatchObject({
      statut: "termine",
      etape: "termine",
      etape_le: null,
      contrat_fin_le: null,
    });
  });

  it("contresigné incohérent (daté résilié sans résiliation) : jamais annoncé « actif »", async () => {
    const c = await semer({ contrat: "contresigne" });
    await prisma.apporteurReseau.update({
      where: { id: c.id },
      data: { resilieAt: new Date("2026-12-20T10:00:00Z") },
    });
    const bilan = await passage();
    expect(de(c.id)).toEqual([]);
    expect(bilan.anomalies).toBeGreaterThan(0);
  });

  it("étapes éteintes : un contresigné effacé n'est jamais renvoyé « actif »", async () => {
    const c = await semer({ contrat: "contresigne" });
    const jamais = await semer({ contrat: "contresigne" });
    reglages({ CRM_SYNC_RESEAU_ETAPES_ENABLED: "false" });
    await dejaAccuse(c.id);
    await passage();
    expect(de(c.id)[0]).toMatchObject({ statut: "actif" });
    await prisma.crmReseauSynchro.deleteMany({ where: { apporteurId: jamais.id } });
    const { eraseReseauApporteurForEmail } = await import("@/lib/rgpd-erase");
    // Contrat contresigné : dossier conservé, adresse inchangée, seule la trace d'effacement reste.
    for (const x of [c, jamais]) {
      expect((await eraseReseauApporteurForEmail(x.email)).apporteur).toBe(
        "conserve_obligation_legale",
      );
    }
    // Au-delà du renvoi périodique (7 jours).
    horloge += 8 * 24 * 3_600_000;
    await passage();
    expect(de(c.id)).toHaveLength(1);
    expect(de(c.id)[0]).toMatchObject({ statut: "suspendu" });
    // Effacé et jamais tenté : le CRM n'apprend rien.
    expect(de(jamais.id)).toEqual([]);
    const { lireEcartes } = await import("@/server/crm-sync/reseau-apporteur");
    expect([...(await lireEcartes([c.id, jamais.id]))].sort()).toEqual([c.id, jamais.id].sort());
  });

  it("dossier neutralisé (adresse remplacée, `effaceLe`) : écarté aussi", async () => {
    const c = await semer({ contrat: "contresigne" });
    await prisma.apporteurReseau.update({
      where: { id: c.id },
      data: { emailHash: `erased:${c.id}`, effaceLe: new Date("2026-12-27T00:00:00Z") },
    });
    const { lireEcartes } = await import("@/server/crm-sync/reseau-apporteur");
    expect([...(await lireEcartes([c.id]))]).toEqual([c.id]);
  });

  it("opposée et jamais envoyée : contrat terminé, rien ; contrat en cours, sans son nom", async () => {
    reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    const fini = await semer({ contrat: "contresigne" });
    await prisma.apporteurReseau.update({
      where: { id: fini.id },
      data: { statut: "resilie", resilieAt: new Date("2026-12-20T10:00:00Z") },
    });
    const enCours = await semer({ contrat: "contresigne" });
    await opposer(fini.email);
    await opposer(enCours.email);
    await passage();
    expect(de(fini.id)).toEqual([]);
    expect(de(enCours.id)[0]).toMatchObject({ etape: "actif", prenom: null, nom: null });
  });

  it("opposition posée entre la préparation et l'envoi : rien ne part", async () => {
    const a = await semer();
    const b = await semer();
    avantReponse = async (c) => {
      const autre = c["reference_externe"] === `site:apporteur:${a.id}` ? b : a;
      await opposer(autre.email);
      avantReponse = null;
    };
    await passage();
    expect(de(a.id).length + de(b.id).length).toBe(1);
  });

  it("noms : seulement avec leur réglage, `null` au retrait", async () => {
    const a = await semer();
    reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    await passage();
    expect(de(a.id)[0]).toMatchObject({ prenom: "Camille", nom: "Sentinelle" });
    reglages({
      CRM_SYNC_RESEAU_NOMS_ENABLED: "true",
      CRM_SYNC_RESEAU_NOMS_RETIRER_ENABLED: "true",
    });
    await passage();
    expect(de(a.id)[0]).toMatchObject({ prenom: null, nom: null });
    reglages({ CRM_SYNC_RESEAU_ETAPES_ENABLED: "false", CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    await prisma.crmReseauSynchro.deleteMany({ where: { apporteurId: a.id } });
    await passage();
    expect(de(a.id)).toEqual([]);
  });

  it("étapes éteintes après usage : ni anomalie ni envoi pour un pré-contrat", async () => {
    const a = await semer();
    // Base partagée en CI : le pré-contrat n’ajoute aucune anomalie à celles déjà là.
    const deja = (await passage()).anomalies;
    reglages({ CRM_SYNC_RESEAU_ETAPES_ENABLED: "false" });
    const bilan = await passage();
    expect(de(a.id)).toEqual([]);
    expect(bilan.anomalies).toBe(deja);
  });

  it("cinq empreintes au plus, l'actuelle en tête, sans changement annulé", async () => {
    const a = await semer();
    avecJournal.push(a.id);
    const anciennes = [1, 2, 3, 4, 5, 6].map((n) => `ancienne${n}-${a.id}@exemple.invalid`);
    const annulee = `annulee-${a.id}@exemple.invalid`;
    const { encryptPii } = await import("@/lib/pii-crypto");
    for (const [adresse, statut] of [
      ...anciennes.map((x) => [x, "confirmee"] as const),
      [annulee, "annulee_retour"] as const,
    ]) {
      const ligne = randomUUID();
      await prisma.apporteurChangementEmail.create({
        data: {
          id: ligne,
          apporteurId: a.id,
          statut,
          origine: "espace",
          ancienMasque: "a***",
          nouveauMasque: "b***",
          ancienEmail: encryptPii(adresse, { aad: `changement-email:${ligne}:ancien` })!,
          nouvelEmail: encryptPii("nouvelle@exemple.invalid", {
            aad: `changement-email:${ligne}:nouveau`,
          })!,
          ancienEmailHash: hacher(adresse)!,
        },
      });
    }
    await passage();
    const liste = de(a.id)[0]!["empreintes"] as string[];
    expect(liste).toHaveLength(5);
    expect(liste[0]).toBe(sha(a.email));
    expect(liste).not.toContain(sha(annulee));
  });

  it("contresigné : connu actif seulement après un message émis après la contresignature", async () => {
    const c = await semer({ contrat: "contresigne" });
    const signe = new Date("2026-12-02T10:00:00Z");
    const ligne = { apporteurId: c.id, emisLe: new Date(signe.getTime() - 1) };
    expect(await connusActifs([ligne])).toEqual([]);
    expect(await connusActifs([{ ...ligne, emisLe: signe }])).toHaveLength(1);
  });

  describe("informée par une visite de son espace (journal des visites)", () => {
    const DEPUIS = "2026-12-15T00:00:00+01:00";
    const APRES = new Date("2026-12-20T09:00:00Z");

    /** Contresigné, signé AVANT la date de publication, sans aucun formulaire. */
    const ancien = async () => {
      reglages({ CRM_RESEAU_INFORMES_DEPUIS: DEPUIS });
      return semer({ contrat: "contresigne", informe: false });
    };
    const visite = (apporteurId: string, x: Record<string, unknown> = {}) =>
      prisma.apporteurConnexion.create({
        data: {
          apporteurId,
          evenement: "ouverture",
          debutAt: APRES,
          finAt: APRES,
          appareil: "telephone",
          automatique: false,
          nombre: 2,
          ...x,
        },
      });

    it("jamais revenu : non informé, rien ne part", async () => {
      const a = await ancien();
      await passage();
      expect(de(a.id)).toEqual([]);
    });

    it("a ouvert son espace après la date : informé, part AVEC son empreinte", async () => {
      const a = await ancien();
      const autre = await semer({ contrat: "contresigne", informe: false });
      await visite(a.id);
      await passage();
      expect(de(a.id)[0]).toMatchObject({ etape: "actif", empreintes: [sha(a.email)] });
      // La visite de l'un n'informe pas l'autre.
      expect(de(autre.id)).toEqual([]);
    });

    it.each([
      ["une seule page vue", { nombre: 1 }],
      ["visite avant la date", { debutAt: new Date("2026-12-10T09:00:00Z") }],
      ["robot ou aperçu de lien", { automatique: true }],
      ["appareil non reconnu", { appareil: "inconnu" }],
      ["détail retiré (allègement)", { appareil: null }],
      ["espace fermé", { evenement: "echec_espace_ferme" }],
      ["ancien lien", { evenement: "echec_ancien_lien" }],
      ["lien incorrect", { evenement: "echec_lien_invalide" }],
      ["lien expiré", { evenement: "echec_lien_expire" }],
      ["simple demande de lien", { evenement: "lien_demande" }],
      ["lien redemandé", { evenement: "lien_renouvele" }],
      ["déconnexion", { evenement: "deconnexion" }],
    ])("%s : non informé", async (_cas, x) => {
      const a = await ancien();
      await visite(a.id, x);
      await passage();
      expect(de(a.id)).toEqual([]);
    });

    it("dossier d'essai, opposé hors contrat, effacé : la visite n'y change rien", async () => {
      const essai = await ancien();
      const opposee = await semer({ contrat: "signe", informe: false });
      const effacee = await semer({ contrat: "contresigne", informe: false });
      await prisma.apporteurReseau.update({
        where: { id: opposee.id },
        data: { signeParApporteurAt: new Date("2026-12-01T10:00:00Z") },
      });
      const { NOTE_ESSAI } = await import("@/features/apporteurs-reseau/dossier-essai");
      await prisma.apporteurReseau.update({
        where: { id: essai.id },
        data: { noteInterne: NOTE_ESSAI },
      });
      await opposer(opposee.email);
      await marquerEffacement(effacee.email);
      for (const x of [essai, opposee, effacee]) await visite(x.id);
      await passage();
      for (const x of [essai, opposee, effacee]) expect(de(x.id)).toEqual([]);
    });

    it("journal illisible : rien ne part", async () => {
      const a = await ancien();
      await visite(a.id);
      const renommer = (de_: string, vers: string) =>
        prisma.$executeRawUnsafe(`ALTER TABLE ${de_} RENAME TO ${vers}`);
      await renommer("apporteur_connexions", "apporteur_connexions_illisible");
      let bilan;
      try {
        bilan = await passage();
      } finally {
        await renommer("apporteur_connexions_illisible", "apporteur_connexions");
      }
      expect(envoyes).toEqual([]);
      expect(bilan.arret).toBe("table_absente");
    });
  });

  describe("jamais tenté : pas de photo sans empreinte", () => {
    const SEULE = {
      CRM_SYNC_RESEAU_ETAPES_ENABLED: "false",
      CRM_SYNC_RESEAU_EMPREINTES_ENABLED: "false",
    };

    it("synchro seule : aucun envoi, compté sans alerte ; puis étapes : part avec empreinte", async () => {
      const c = await semer({ contrat: "contresigne" });
      reglages(SEULE);
      const bilan = await passage();
      expect(de(c.id)).toEqual([]);
      expect(bilan.sans_empreinte).toBeGreaterThanOrEqual(1);
      expect(await prisma.crmReseauSynchro.findUnique({ where: { apporteurId: c.id } })).toBeNull();
      reglages();
      expect((await passage()).sans_empreinte).toBe(0);
      expect(de(c.id)[0]).toMatchObject({ etape: "actif", empreintes: [sha(c.email)] });
    });

    it("déjà accusée : la photo continue, inchangée", async () => {
      const c = await semer({ contrat: "contresigne" });
      await dejaAccuse(c.id);
      reglages(SEULE);
      await passage();
      expect(de(c.id)[0]).toMatchObject({ statut: "actif" });
      expect(de(c.id)[0]).not.toHaveProperty("empreintes");
    });
  });

  describe("plancher de « informé »", () => {
    let avant = 0;
    beforeAll(() => {
      avant = horloge;
      plancher.setTime(plancherReel);
    });
    afterAll(() => {
      plancher.setTime(0);
      horloge = avant;
    });

    it.each([
      ["2027-01-02T23:59:59+01:00", 0],
      ["2027-01-03T00:00:00+01:00", 1],
    ])("date réglée à %s : %i envoi", async (depuis, attendu) => {
      reglages({ CRM_RESEAU_INFORMES_DEPUIS: depuis });
      horloge = Date.parse("2027-01-10T10:00:00Z");
      const c = await semer({ contrat: "contresigne", informe: false });
      const le = new Date("2027-01-05T09:00:00Z");
      await prisma.apporteurConnexion.create({
        data: {
          apporteurId: c.id,
          evenement: "ouverture",
          debutAt: le,
          appareil: "ordinateur",
          nombre: 2,
        },
      });
      await passage();
      expect(de(c.id)).toHaveLength(attendu);
    });
  });

  describe("envoi tenté, jamais accusé : aucune fiche sans empreinte", () => {
    const ETEINTES = { CRM_SYNC_RESEAU_ETAPES_ENABLED: "false" };
    const ECHECS: ReadonlyArray<readonly [string, () => Response]> = [
      ["503", () => new Response("", { status: 503 })],
      ["404", () => new Response("", { status: 404 })],
      [
        "délai dépassé",
        () => {
          throw new DOMException("trop long", "TimeoutError");
        },
      ],
      ["422", () => new Response("", { status: 422 })],
      ["200 ignoré", () => new Response(JSON.stringify({ ok: true, resultat: "ignore" }))],
    ];
    const aLaMain = () =>
      alerte.mock.calls
        .map(([a]) => a as { nature?: string; count?: number; detail?: string })
        .filter((a) => a.nature?.startsWith("cloture_a_la_main"));
    const resilier = (id: string) =>
      prisma.apporteurReseau.update({
        where: { id },
        data: { statut: "resilie", resilieAt: new Date("2026-12-20T10:00:00Z") },
      });
    /** Premier envoi (étapes, avec empreinte) raté : le CRM ne l'a pas accusé. */
    const rate = async (echec: () => Response, x: Semis = { contrat: "contresigne" }) => {
      const a = await semer(x);
      reponse = echec;
      await passage();
      expect(de(a.id)[0]).toHaveProperty("empreintes");
      reponse = null;
      alerte.mockClear();
      return a;
    };
    /** Deux passages, au-delà du délai de nouvel essai : tout ce que le CRM reçoit. */
    const ensuite = async (id: string) => {
      const recus: Corps[] = [];
      for (let i = 0; i < 2; i += 1) {
        horloge += 25 * 3_600_000;
        await passage();
        recus.push(...de(id));
      }
      return recus;
    };

    describe.each(ECHECS)("premier envoi : %s", (_nom, echec) => {
      it("date retirée : rien, sans alerte (aucune clôture)", async () => {
        const a = await rate(echec);
        reglages({ CRM_RESEAU_INFORMES_DEPUIS: "" });
        expect(await ensuite(a.id)).toEqual([]);
        expect(aLaMain()).toEqual([]);
      });

      it("étapes éteintes : rien", async () => {
        const a = await rate(echec);
        reglages(ETEINTES);
        expect(await ensuite(a.id)).toEqual([]);
        expect(aLaMain()).toEqual([]);
      });

      it.each([
        ["contrat en cours", false],
        ["contrat résilié", true],
      ])("effacement, %s : rien, une seule alerte", async (_cas, fini) => {
        const a = await rate(echec);
        if (fini) await resilier(a.id);
        await marquerEffacement(a.email);
        expect(await ensuite(a.id)).toEqual([]);
        expect(aLaMain()).toHaveLength(1);
        expect(aLaMain()[0]!.count).toBe(1);
        const dit = JSON.stringify(aLaMain());
        expect(dit).not.toContain(a.id);
        expect(dit).not.toContain(a.email);
      });

      it("résiliation, étapes éteintes : rien, une seule alerte", async () => {
        const a = await rate(echec);
        await resilier(a.id);
        reglages(ETEINTES);
        expect(await ensuite(a.id)).toEqual([]);
        expect(aLaMain()).toHaveLength(1);
      });

      it("résiliation, étapes allumées : la fiche part avec son empreinte", async () => {
        const a = await rate(echec);
        await resilier(a.id);
        const recus = await ensuite(a.id);
        expect(recus.length).toBeGreaterThan(0);
        for (const c of recus) expect(c["empreintes"]).toEqual([sha(a.email)]);
        expect(aLaMain()).toEqual([]);
      });

      it.each([
        ["étapes allumées", {}],
        ["étapes éteintes", ETEINTES],
      ])("avant contrat, effacement, %s : rien, une seule alerte", async (_cas, x) => {
        const a = await rate(echec, {});
        await marquerEffacement(a.email);
        reglages(x);
        expect(await ensuite(a.id)).toEqual([]);
        expect(aLaMain()).toHaveLength(1);
      });
    });

    it("dossier devenu essai : rien, une seule alerte", async () => {
      const a = await rate(ECHECS[0]![1]);
      const { NOTE_ESSAI } = await import("@/features/apporteurs-reseau/dossier-essai");
      await prisma.apporteurReseau.update({
        where: { id: a.id },
        data: { noteInterne: NOTE_ESSAI },
      });
      expect(await ensuite(a.id)).toEqual([]);
      expect(aLaMain()).toHaveLength(1);
    });
  });

  it("le journal ne contient ni nom ni empreinte", async () => {
    const espions = (["log", "info", "warn", "error"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    const a = await semer();
    await passage();
    const dit = JSON.stringify(espions.map((e) => e.mock.calls));
    for (const e of espions) e.mockRestore();
    expect(dit).not.toContain("Sentinelle");
    expect(dit).not.toContain(sha(a.email));
    expect(dit).not.toContain(a.id);
  });
});
