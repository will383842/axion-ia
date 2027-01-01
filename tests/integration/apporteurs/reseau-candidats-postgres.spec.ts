/**
 * Prospects et rendez-vous vers le CRM (ADR 0051 § m), contre un vrai Postgres ; le CRM est une
 * doublure qui tient une fiche par référence et applique `remplace_ref`.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/reseau-candidats-postgres.spec.ts
 *
 * Sème ses propres lignes. Sans `DATABASE_URL` jetable, il est sauté. Aucune donnée réelle.
 */
import { createHash, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Les alertes passent par Redis, absent ici.
vi.mock("@/server/crm-sync/alerts", () => ({ alertCrmSync: vi.fn(async () => undefined) }));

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
const SOCIETE = "essai-candidats";

describe.skipIf(!jetable)("réseau apporteurs : prospects et rendez-vous sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let apporteurs: typeof import("@/server/crm-sync/reseau-apporteur").balayerReseauApporteurs;
  let candidats: typeof import("@/server/crm-sync/reseau-candidat").balayerCandidatsReseau;
  let evaluer: typeof import("@/server/crm-sync/reseau-candidat").evaluerCandidats;
  let hacher: typeof import("@/lib/security/email-hash").hashEmailForLookup;
  const demandes: string[] = [];
  const dossiers: string[] = [];
  let envoyes: Corps[] = [];
  /** Les fiches tenues par le CRM, par référence. */
  const crm = new Map<string, Corps>();
  let avant: ((c: Corps) => Promise<Response | void>) | null = null;
  let horloge = Date.parse("2026-12-28T10:00:00.000Z");

  const ok = (resultat = "cree") =>
    new Response(JSON.stringify({ ok: true, resultat }), { status: 200 });
  const ranger = (c: Corps) => {
    const ref = c["reference_externe"] as string;
    const ancienne = c["remplace_ref"] as string | undefined;
    crm.set(ref, { ...(ancienne ? crm.get(ancienne) : {}), ...crm.get(ref), ...c });
    if (ancienne) crm.delete(ancienne);
  };

  /** Un passage du worker : la photo des apporteurs, puis les prospects. */
  const passage = async () => {
    envoyes = [];
    horloge += 3_600_000;
    const a = await apporteurs(new Date(horloge));
    horloge += 1;
    const c = await candidats(new Date(horloge));
    return { a, c };
  };

  const reglages = (x: Record<string, string> = {}) => {
    const tout = {
      PII_ENCRYPTION_KEY: "a".repeat(64),
      CRM_SYNC_ENABLED: "true",
      CRM_SYNC_RESEAU_ENABLED: "true",
      CRM_SYNC_RESEAU_ETAPES_ENABLED: "true",
      CRM_SYNC_RESEAU_EMPREINTES_ENABLED: "true",
      CRM_SYNC_RESEAU_CANDIDATS_ENABLED: "true",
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
    // Le canal est essayé comme après la mise à jour de la mention (`mention-publiee.spec.ts`).
    const { MENTION_PUBLIEE } = await import("@/server/crm-sync/config");
    MENTION_PUBLIEE.noms = true;
    MENTION_PUBLIEE.candidats = true;
    // Les essais sont datés de 2026 : plancher de « informé » abaissé (éprouvé sur les étapes).
    (await import("@/server/crm-sync/config")).PLANCHER_INFORMES.setTime(0);
    ({ prisma } = await import("@/lib/prisma"));
    ({ balayerReseauApporteurs: apporteurs } = await import("@/server/crm-sync/reseau-apporteur"));
    ({ balayerCandidatsReseau: candidats, evaluerCandidats: evaluer } =
      await import("@/server/crm-sync/reseau-candidat"));
    ({ hashEmailForLookup: hacher } = await import("@/lib/security/email-hash"));
    // La base de la CI sert à plusieurs fichiers : ce qu'ils ont laissé ne doit pas partir ici.
    const { NOTE_ESSAI } = await import("@/features/apporteurs-reseau/dossier-essai");
    await prisma.submission.updateMany({ data: { deletedAt: new Date() } });
    await prisma.apporteurReseau.updateMany({ data: { noteInterne: NOTE_ESSAI } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: string, init: RequestInit) => {
        const c = JSON.parse(init.body as string) as Corps;
        envoyes.push(c);
        const r = avant ? await avant(c) : undefined;
        if (r) return r;
        ranger(c);
        return ok();
      }),
    );
  });

  const vider = async () => {
    await prisma.crmReseauCandidatSynchro.deleteMany({});
    await prisma.crmReseauSynchro.deleteMany({});
    await prisma.emailOpposition.deleteMany({});
    await prisma.empreinteInterdite.deleteMany({});
    await prisma.calendlyEvent.deleteMany({ where: { linkedSubmissionId: { in: demandes } } });
    await prisma.emailLog.deleteMany({ where: { entityId: { in: [...dossiers, ...demandes] } } });
    await prisma.submission.deleteMany({ where: { companyName: SOCIETE } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: dossiers } } }).catch(() => null);
    demandes.length = 0;
    dossiers.length = 0;
  };

  beforeEach(async () => {
    avant = null;
    reglages();
    crm.clear();
    await vider();
  });

  afterAll(async () => {
    if (prisma) await vider();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await prisma?.$disconnect();
  });

  interface Semis {
    email?: string;
    nom?: string;
    details?: Record<string, unknown>;
    le?: string;
  }
  async function demande(x: Semis = {}) {
    const id = randomUUID();
    const email = x.email ?? `prospect-${id}@exemple.invalid`;
    demandes.push(id);
    await prisma.submission.create({
      data: {
        id,
        type: "contact",
        companyName: SOCIETE,
        contactName: x.nom ?? "Camille Sentinelle",
        contactEmail: email,
        contactEmailHash: hacher(email)!,
        details: {
          unifiedType: "recrutement",
          subType: "candidature-commerciale",
          ...x.details,
        },
        submittedAt: new Date(x.le ?? "2026-10-01T10:00:00Z"),
      },
    });
    return { id, email };
  }

  async function echange(submissionId: string, status: "scheduled" | "canceled" = "scheduled") {
    return prisma.calendlyEvent.create({
      data: {
        eventTypeName: "Echange apporteur d'affaires",
        eventTypeSlug: "apporteur",
        status,
        startTime: new Date("2027-02-01T10:00:00Z"),
        linkedSubmissionId: submissionId,
        rawPayload: { invitee: { created_at: "2026-10-05T10:00:00Z" } },
      },
    });
  }

  async function dossier(
    email: string,
    contrat: "ouvert" | "envoye" | "signe" | "contresigne",
    x: { note?: string } = {},
  ) {
    const id = randomUUID();
    dossiers.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Camille",
        nom: "Sentinelle",
        email,
        emailHash: hacher(email)!,
        statut: contrat === "contresigne" ? "signe" : "dossier_en_cours",
        statutJuridique: "sas",
        noteInterne: x.note ?? null,
      },
    });
    if (contrat !== "ouvert") await avancer(id, email, contrat);
    return id;
  }

  async function avancer(id: string, email: string, contrat: "envoye" | "signe" | "contresigne") {
    if (contrat === "envoye")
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
    else
      await prisma.apporteurReseau.update({
        where: { id },
        data: {
          signeParApporteurAt: new Date("2026-12-01T10:00:00Z"),
          ...(contrat === "contresigne"
            ? {
                statut: "signe",
                signeParSocieteAt: new Date("2026-12-02T10:00:00Z"),
                contratSigneCle: "essai/contrat.pdf",
              }
            : {}),
        },
      });
  }

  const deLa = (email: string) =>
    envoyes.filter((c) => (c["empreintes"] as string[] | undefined)?.[0] === sha(email));
  const ligne = (email: string) =>
    prisma.crmReseauCandidatSynchro.findUnique({ where: { clePersonne: hacher(email)! } });
  const fiches = () => [...crm.values()];

  it("le comptage de la console annonce ce que l'envoi envoie vraiment, une personne une fois", async () => {
    const { calculerBilanEtapes } = await import("@/server/crm-sync/bilan-etapes");
    const { ETAPES_CRM } = await import("@/lib/commercial-application/etapes-crm");
    const total = (b: Awaited<ReturnType<typeof calculerBilanEtapes>>) =>
      ETAPES_CRM.reduce(
        (t, e) => ({
          console: t.console + b.lignes[e].console,
          aJour: t.aJour + b.lignes[e].aJour,
          aEnvoyer: t.aEnvoyer + b.lignes[e].aEnvoyer,
          refuses: t.refuses + b.lignes[e].refuses,
          nonEnvoyes: t.nonEnvoyes + b.lignes[e].nonEnvoyes,
        }),
        { console: 0, aJour: 0, aEnvoyer: 0, refuses: 0, nonEnvoyes: 0 },
      );
    // La base de la CI est partagée : on ne compte que ce que ce scénario ajoute.
    await passage();
    const base = total(await calculerBilanEtapes(new Date(horloge)));

    const p = await demande();
    await demande({ email: p.email, le: "2026-10-02T10:00:00Z" });
    await demande({ email: p.email, le: "2026-10-03T10:00:00Z" });
    const r = await demande();
    await echange(r.id);
    const c = await demande();
    await dossier(c.email, "envoye");
    const a = await demande();
    await dossier(a.email, "contresigne");
    await demande({ le: "2025-06-01T10:00:00Z" });
    await demande({ details: { origine: "candidature-offre-emploi" } });

    // Éteint, le comptage juge comme allumé et n'envoie rien.
    reglages({ CRM_SYNC_RESEAU_ETAPES_ENABLED: "false" });
    envoyes = [];
    const eteint = total(await calculerBilanEtapes(new Date(horloge)));
    expect(envoyes).toEqual([]);
    reglages();

    horloge += 3_600_000;
    const avantEnvoi = await calculerBilanEtapes(new Date(horloge));
    const t = total(avantEnvoi);
    expect(t).toEqual(eteint);
    expect(t.console - base.console).toBe(6);
    expect(t.aEnvoyer - base.aEnvoyer).toBe(4);
    expect(t.nonEnvoyes - base.nonEnvoyes).toBe(2);
    for (const e of ETAPES_CRM) {
      const l = avantEnvoi.lignes[e];
      expect(l.aJour + l.aEnvoyer + l.refuses + l.nonEnvoyes, e).toBe(l.console);
    }
    await passage();
    expect(envoyes).toHaveLength(t.aEnvoyer);
    const apres = total(await calculerBilanEtapes(new Date(horloge)));
    expect(apres.aEnvoyer).toBe(0);
    expect(apres.aJour - base.aJour).toBe(4);
    expect(apres.console).toBe(t.console);
  });

  it("le comptage dit aussi les clôtures en plus, et jamais « à jour » pour un dossier à vérifier", async () => {
    const { calculerBilanEtapes } = await import("@/server/crm-sync/bilan-etapes");
    const bilan = () => calculerBilanEtapes(new Date(horloge + 60_000));
    await passage();
    const base = await bilan();
    expect(base.clotures).toBe(0);

    // Accusé, puis daté résilié sans résiliation : l'envoi compte une anomalie et se tait.
    const a = await demande();
    const id = await dossier(a.email, "contresigne");
    // Connu comme prospect, contrat parti, opposé avant l'envoi du contrat : l'ancienne fiche se clôt.
    const b = await demande();
    // Connu comme prospect, puis effacé : plus personne dans la console, une fiche à clore.
    const c = await demande();
    await passage();
    expect((await bilan()).lignes.actif.aJour - base.lignes.actif.aJour).toBe(1);

    // Refusé, puis revenu à ce que le CRM tient déjà : à jour, le vieux refus ne compte plus.
    const forme = (statutJuridique: "sas" | "micro_entrepreneur") =>
      prisma.apporteurReseau.update({ where: { id }, data: { statutJuridique } });
    await forme("micro_entrepreneur");
    avant = async () => new Response("{}", { status: 422 });
    await passage();
    avant = null;
    expect((await bilan()).lignes.actif.refuses - base.lignes.actif.refuses).toBe(1);
    await forme("sas");
    expect((await bilan()).lignes.actif.aJour - base.lignes.actif.aJour).toBe(1);

    await prisma.apporteurReseau.update({
      where: { id },
      data: { resilieAt: new Date("2026-12-20T10:00:00Z") },
    });
    await dossier(b.email, "envoye");
    await prisma.emailOpposition.create({
      data: { emailHash: hacher(b.email)!, source: "essai" },
    });
    const { eraseSubmissionsForEmail } = await import("@/lib/rgpd-erase");
    await eraseSubmissionsForEmail(c.email);

    const t = await bilan();
    expect(t.lignes.actif.aJour).toBe(base.lignes.actif.aJour);
    expect(t.motifs.anomalie - base.motifs.anomalie).toBe(1);
    expect(t.motifs.opposition - base.motifs.opposition).toBe(1);
    expect(t.clotures).toBe(2);
    const aEnvoyer = Object.values(t.lignes).reduce((n, l) => n + l.aEnvoyer, 0);
    await passage();
    expect(envoyes).toHaveLength(aEnvoyer + t.clotures);
    expect((await bilan()).clotures).toBe(0);
  });

  it("réglage éteint : rien ne part, et la photo des apporteurs ne change pas d'un octet", async () => {
    const p = await demande();
    const d = await demande();
    const id = await dossier(d.email, "contresigne");
    reglages({ CRM_SYNC_RESEAU_CANDIDATS_ENABLED: "false" });
    // Une ligne candidat tentée traîne : éteint, elle n'est même pas lue.
    await prisma.crmReseauCandidatSynchro.create({
      data: { clePersonne: hacher(d.email)!, acquitteLe: new Date() },
    });
    await passage();
    expect(deLa(p.email)).toEqual([]);
    const photo = envoyes.filter((c) => c["reference_externe"] === `site:apporteur:${id}`);
    expect(photo).toHaveLength(1);
    expect(photo[0]).not.toHaveProperty("remplace_ref");
  });

  it("prospect → rendez-vous → contrat envoyé → signé → actif : une seule fiche au CRM", async () => {
    const p = await demande();
    await passage();
    expect(deLa(p.email)).toHaveLength(1);
    expect(deLa(p.email)[0]).toMatchObject({
      type: "inconnu",
      statut: "en_attente",
      etape: "prospect",
      etape_le: "2026-10-01",
      contrat_signe_le: null,
    });
    const ref = deLa(p.email)[0]!["reference_externe"] as string;
    await echange(p.id);
    await passage();
    expect(deLa(p.email)[0]).toMatchObject({ reference_externe: ref, etape: "rendez_vous" });
    expect(deLa(p.email)[0]).toMatchObject({ etape_le: "2026-10-05" });
    const id = await dossier(p.email, "envoye");
    await passage();
    expect(fiches()).toHaveLength(1);
    expect(envoyes[0]).toMatchObject({
      reference_externe: `site:apporteur:${id}`,
      remplace_ref: ref,
      etape: "contrat_envoye",
    });
    for (const c of ["signe", "contresigne"] as const) {
      await avancer(id, p.email, c);
      await passage();
      expect(envoyes.some((m) => "remplace_ref" in m)).toBe(false);
    }
    expect(fiches()).toHaveLength(1);
    expect(fiches()[0]).toMatchObject({ etape: "actif" });
    expect((await ligne(p.email))!.remplaceLe).not.toBeNull();
    await passage();
    expect(envoyes).toEqual([]);
  });

  it("trois formulaires à la même adresse : une ligne ; deux adresses : deux lignes", async () => {
    const a = await demande({ email: "trois@exemple.invalid" });
    await demande({ email: a.email, le: "2026-10-02T10:00:00Z" });
    await demande({ email: a.email, le: "2026-10-03T10:00:00Z" });
    const b = await demande();
    await passage();
    expect(deLa(a.email)).toHaveLength(1);
    expect(deLa(b.email)).toHaveLength(1);
    expect(await prisma.crmReseauCandidatSynchro.count()).toBe(2);
    expect(deLa(a.email)[0]!["etape_le"]).toBe("2026-10-01");
  });

  it("rendez-vous annulé puis repris : rendez_vous, prospect, rendez_vous", async () => {
    const p = await demande();
    const e = await echange(p.id);
    const vues: unknown[] = [];
    await passage();
    vues.push(deLa(p.email)[0]!["etape"]);
    await prisma.calendlyEvent.update({ where: { id: e.id }, data: { status: "canceled" } });
    await passage();
    vues.push(deLa(p.email)[0]!["etape"]);
    await echange(p.id);
    await passage();
    vues.push(deLa(p.email)[0]!["etape"]);
    expect(vues).toEqual(["rendez_vous", "prospect", "rendez_vous"]);
    expect(fiches()).toHaveLength(1);
  });

  it("remplacement resté sans réponse, puis 409 « déjà connue » : la ligne est remplacée", async () => {
    const p = await demande();
    // Base partagée en CI : on compte ce que CE scénario ajoute aux anomalies déjà là.
    const deja = (await passage()).a.anomalies;
    const id = await dossier(p.email, "envoye");
    // Le CRM remplace, mais la réponse se perd.
    avant = async (c) => {
      ranger(c);
      throw new Error("coupure");
    };
    await passage();
    expect((await ligne(p.email))!.remplacementTenteLe).not.toBeNull();
    expect((await ligne(p.email))!.remplaceLe).toBeNull();
    avant = async (c) =>
      "remplace_ref" in c
        ? new Response('{"erreur":"nouvelle_reference_deja_connue"}', { status: 409 })
        : undefined;
    const r = await passage();
    expect(r.a.anomalies).toBe(deja);
    expect((await ligne(p.email))!.remplacePar).toBe(id);
    expect(fiches()).toHaveLength(1);
  });

  it("409 « déjà connue » au premier essai : renvoi sans remplacement, candidat clos", async () => {
    const p = await demande();
    // Base partagée en CI : on compte ce que CE scénario ajoute aux anomalies déjà là.
    const deja = (await passage()).a.anomalies;
    const ref = deLa(p.email)[0]!["reference_externe"] as string;
    await dossier(p.email, "envoye");
    avant = async (c) =>
      "remplace_ref" in c
        ? new Response('{"erreur":"nouvelle_reference_deja_connue"}', { status: 409 })
        : undefined;
    const r = await passage();
    expect(r.a.anomalies).toBe(deja + 1);
    expect(crm.get(ref)).toMatchObject({ etape: "sans_suite", prenom: null, nom: null });
    expect(fiches().filter((f) => f["statut"] !== "termine")).toHaveLength(1);
  });

  it("remplacement ignoré : la fiche candidat n'est pas donnée pour remplacée", async () => {
    const p = await demande();
    await passage();
    await dossier(p.email, "envoye");
    avant = async (c) => ("remplace_ref" in c ? ok("ignore") : undefined);
    await passage();
    const l = (await ligne(p.email))!;
    expect(l.remplaceLe).toBeNull();
    expect(l.remplacementTenteLe).toBeNull();
    await passage();
    expect(envoyes).toEqual([]);
  });

  it("contrats allumés avant les prospects : aucun doublon", async () => {
    const p = await demande();
    await dossier(p.email, "envoye");
    reglages({ CRM_SYNC_RESEAU_CANDIDATS_ENABLED: "false" });
    await passage();
    expect(fiches()).toHaveLength(1);
    reglages();
    await passage();
    expect(envoyes).toEqual([]);
    expect(await prisma.crmReseauCandidatSynchro.count()).toBe(0);
  });

  it("fiche née d'une offre d'emploi : rien ; après un échange réservé, elle part sans l'offre", async () => {
    const p = await demande({
      details: { origine: "candidature-offre-emploi", offreTitre: "Poste sentinelle" },
      le: "2026-10-01T10:00:00Z",
    });
    // Un formulaire de sa part, plus tard, informe la personne.
    await passage();
    expect(envoyes).toEqual([]);
    await echange(p.id);
    await passage();
    // Créée par nous : la personne n'est pas réputée informée.
    expect(envoyes).toEqual([]);
    await demande({ email: p.email, le: "2026-10-03T10:00:00Z" });
    await passage();
    expect(deLa(p.email)).toHaveLength(1);
    expect(JSON.stringify(envoyes)).not.toContain("Poste sentinelle");
  });

  it("ne partent jamais : annonce d'un tiers, accord absent, essai, corbeille, non informée", async () => {
    await demande({ details: { origine: "saisie-manuelle", origineSaisie: "site-annonces" } });
    await demande({ details: { origine: "saisie-manuelle", origineSaisie: "recommandation" } });
    await demande({ nom: "Test Essai" });
    const corbeille = await demande();
    await prisma.submission.update({
      where: { id: corbeille.id },
      data: { deletedAt: new Date() },
    });
    await demande({ le: "2025-06-01T10:00:00Z" });
    await passage();
    expect(envoyes).toEqual([]);
    expect(await prisma.crmReseauCandidatSynchro.count()).toBe(0);
  });

  it("toutes les lignes à la corbeille après envoi : clôture « sans suite », noms à null", async () => {
    reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    const p = await demande();
    await passage();
    expect(deLa(p.email)[0]).toMatchObject({ prenom: "Camille", nom: "Sentinelle" });
    await prisma.submission.update({ where: { id: p.id }, data: { deletedAt: new Date() } });
    await passage();
    expect(envoyes).toHaveLength(1);
    expect(envoyes[0]).toMatchObject({ etape: "sans_suite", prenom: null, nom: null });
    expect(envoyes[0]).not.toHaveProperty("empreintes");
    await passage();
    expect(envoyes).toEqual([]);
  });

  it("opposée et jamais envoyée : rien. Opposée après envoi : clôture", async () => {
    const jamais = await demande();
    await prisma.emailOpposition.create({ data: { emailHash: hacher(jamais.email)! } });
    const p = await demande();
    await passage();
    expect(deLa(jamais.email)).toEqual([]);
    await prisma.emailOpposition.create({ data: { emailHash: hacher(p.email)! } });
    await passage();
    expect(envoyes).toHaveLength(1);
    expect(envoyes[0]).toMatchObject({ statut: "termine", nom: null });
  });

  it("opposition posée entre la lecture et l'envoi : rien ne part", async () => {
    const a = await demande();
    const b = await demande();
    // La première réponse du CRM oppose l'autre personne, déjà dans la file.
    avant = async (c) => {
      const autre = (c["empreintes"] as string[])[0] === sha(a.email) ? b : a;
      await prisma.emailOpposition.create({ data: { emailHash: hacher(autre.email)! } });
      return undefined;
    };
    await passage();
    expect(envoyes).toHaveLength(1);
  });

  it("effacement complet après envoi : clôture, clé vidée, puis silence", async () => {
    reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    const p = await demande();
    await passage();
    const ref = deLa(p.email)[0]!["reference_externe"] as string;
    const { eraseSubmissionsForEmail } = await import("@/lib/rgpd-erase");
    await eraseSubmissionsForEmail(p.email);
    const l = await prisma.crmReseauCandidatSynchro.findFirst();
    expect(l).toMatchObject({ clePersonne: null, submissionId: null });
    await passage();
    expect(crm.get(ref)).toMatchObject({ etape: "sans_suite", prenom: null, nom: null });
    await passage();
    expect(envoyes).toEqual([]);
    // Elle revient : la trace d'effacement demeure, rien ne repart.
    await demande({ email: p.email });
    await passage();
    expect(envoyes).toEqual([]);
  });

  it("adresse corrigée sur la même demande : même référence, clé mise à jour", async () => {
    const p = await demande();
    await passage();
    const ref = envoyes[0]!["reference_externe"];
    const neuve = `corrigee-${p.id}@exemple.invalid`;
    await prisma.submission.update({
      where: { id: p.id },
      data: { contactEmail: neuve, contactEmailHash: hacher(neuve)! },
    });
    await passage();
    expect(deLa(neuve)[0]!["reference_externe"]).toBe(ref);
    expect(await ligne(neuve)).not.toBeNull();
    expect(await prisma.crmReseauCandidatSynchro.count()).toBe(1);
  });

  it("la référence ne se calcule pas, et aucune donnée d'une personne chez l'autre", async () => {
    reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    const a = await demande({ nom: "Alix Premiere" });
    const b = await demande({ nom: "Basile Seconde" });
    await passage();
    const [ma] = deLa(a.email);
    expect(ma!["reference_externe"]).toMatch(/^site:candidat:[0-9a-f-]{36}$/);
    expect(JSON.stringify(ma)).not.toContain(a.id);
    expect(JSON.stringify(ma)).not.toContain(hacher(a.email));
    expect(JSON.stringify(ma)).not.toMatch(/Basile|Seconde/);
    expect(JSON.stringify(deLa(b.email)[0])).not.toMatch(/Alix|Premiere/);
  });

  it("plus de 2 000 demandes : personne ne disparaît", async () => {
    await prisma.submission.createMany({
      data: Array.from({ length: 2_100 }, (_, i) => ({
        type: "contact" as const,
        companyName: SOCIETE,
        contactName: "Camille Sentinelle",
        contactEmail: `masse-${i}@exemple.invalid`,
        contactEmailHash: hacher(`masse-${i}@exemple.invalid`)!,
        details: { unifiedType: "recrutement", subType: "candidature-commerciale" },
        submittedAt: new Date("2026-10-01T10:00:00Z"),
      })),
    });
    const verdicts = await evaluer(new Date(horloge));
    expect(verdicts.filter((v) => v.genre === "envoi")).toHaveLength(2_100);
    await passage();
    expect(envoyes).toHaveLength(50);
  }, 60_000);

  it("table absente : sortie propre, la photo des apporteurs part quand même", async () => {
    const d = await demande();
    const id = await dossier(d.email, "contresigne");
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "crm_reseau_candidat_synchro" RENAME TO "crm_reseau_candidat_absente"`,
    );
    try {
      const r = await passage();
      expect(r.c.arret).toBe("table_absente");
      expect(r.a.arret).toBeNull();
      expect(envoyes.map((c) => c["reference_externe"])).toEqual([`site:apporteur:${id}`]);
    } finally {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "crm_reseau_candidat_absente" RENAME TO "crm_reseau_candidat_synchro"`,
      );
    }
  });

  it("la copie des données dit la fiche candidat", async () => {
    const p = await demande();
    await passage();
    const { exporterReseauApporteurPour } = await import("@/lib/rgpd-reseau-apporteur");
    const copie = await exporterReseauApporteurPour(p.email);
    expect(copie.ficheCandidatCrmPro).toMatchObject({ etat: "recue" });
  });

  const opposer = (email: string, effacement = false) =>
    prisma.emailOpposition.create({
      data: {
        emailHash: hacher(email)!,
        // L'horloge de l'essai, pas l'heure réelle : sinon l'étape change entre deux passages.
        ...(effacement ? { effacementDemandeLe: new Date(horloge) } : {}),
      },
    });
  /** Le CRM d'après la coupure : 409 si la fiche apporteur existe déjà. */
  const dejaConnue = async (c: Corps) =>
    "remplace_ref" in c && crm.has(c["reference_externe"] as string)
      ? new Response('{"erreur":"nouvelle_reference_deja_connue"}', { status: 409 })
      : undefined;

  it.each([
    ["opposition avant contrat, le CRM avait reçu", "envoye", true, false, "termine"],
    ["opposition avant contrat, le CRM n'avait rien reçu", "envoye", false, false, "termine"],
    ["effacement sous contrat, le CRM avait reçu", "contresigne", true, true, "suspendu"],
    ["effacement sous contrat, le CRM n'avait rien reçu", "contresigne", false, true, "suspendu"],
  ] as const)(
    "remplacement sans réponse, puis %s : une seule fiche, close, sans nom",
    async (_cas, contrat, recu, effacement, statut) => {
      reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
      const p = await demande();
      await passage();
      await dossier(p.email, contrat);
      avant = async (c) => {
        if (recu) ranger(c);
        throw new Error("coupure");
      };
      await passage();
      avant = dejaConnue;
      await opposer(p.email, effacement);
      await passage();
      expect(fiches()).toHaveLength(1);
      expect(fiches()[0]).toMatchObject({ statut, prenom: null, nom: null });
      await passage();
      expect(envoyes).toEqual([]);
    },
  );

  it("candidat connu, opposé, contrat déjà terminé : la fiche candidat est close", async () => {
    reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    const p = await demande();
    await passage();
    const id = await dossier(p.email, "contresigne");
    await prisma.apporteurReseau.update({
      where: { id },
      data: { statut: "resilie", resilieAt: new Date("2026-12-20T10:00:00Z") },
    });
    await opposer(p.email);
    await passage();
    expect(fiches()).toHaveLength(1);
    expect(fiches()[0]).toMatchObject({ statut: "termine", nom: null });
  });

  it("candidat connu par son nom, opposé sous contrat en cours : le nom ne reste pas au CRM", async () => {
    reglages({ CRM_SYNC_RESEAU_NOMS_ENABLED: "true" });
    const p = await demande();
    await passage();
    await dossier(p.email, "contresigne");
    await opposer(p.email);
    await passage();
    expect(fiches()).toHaveLength(1);
    expect(fiches()[0]).toMatchObject({ etape: "actif", prenom: null, nom: null });
  });

  it.each(["422", "ignore"])(
    "premier envoi sans réponse, puis %s, puis opposition : la clôture part",
    async (suite) => {
      const p = await demande();
      avant = async (c) => {
        ranger(c);
        throw new Error("coupure");
      };
      await passage();
      avant = async () => (suite === "ignore" ? ok("ignore") : new Response("{}", { status: 422 }));
      await passage();
      avant = null;
      await opposer(p.email);
      await passage();
      expect(fiches()[0]).toMatchObject({ statut: "termine", nom: null });
    },
  );

  it("refusé dès le premier envoi (422), puis opposé : rien ne part", async () => {
    const p = await demande();
    avant = async () => new Response("{}", { status: 422 });
    await passage();
    avant = null;
    await opposer(p.email);
    await passage();
    expect(envoyes).toEqual([]);
  });
});
