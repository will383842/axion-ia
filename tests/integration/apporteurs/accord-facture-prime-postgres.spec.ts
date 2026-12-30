/**
 * « Axion-IA.com fait la facture de ma prime », contre un vrai Postgres. Données et montants INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/accord-facture-prime-postgres.spec.ts
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  active: true,
  pieces: [] as Array<Record<string, unknown>>,
  emails: [] as Array<Record<string, unknown>>,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/annuaire")>()),
  lireEntrepriseParSiren: async (siren: string) => ({
    ok: true,
    entreprise: { siren, active: h.active },
  }),
}));
vi.mock("@/features/apporteurs-reseau/envoi-argent", () => ({
  envoyerEmailArgent: async (e: Record<string, unknown>) => {
    h.emails.push(e);
    return "envoye";
  },
}));
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<typeof import("@/server/queue/queues")>()),
  enqueueEmail: async () => ({ enqueued: true }),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Société d'essai" }),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async (el: { props: { data: Record<string, unknown> } }) => {
    h.pieces.push(el.props.data);
    return { buffer: Buffer.from("pdf") };
  },
  storeAndSignPdf: async () => "https://signe.invalid",
}));
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: () => null,
}));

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

const MOTIF = "la facture à établir par l'apporteur";

describe.skipIf(!jetable)("accord pour faire la facture d'une prime", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let accord: typeof import("@/features/apporteurs-reseau/accord-facture-prime");
  let texte: typeof import("@/features/apporteurs-reseau/accord-facture-prime-texte");
  let facturation: typeof import("@/features/apporteurs-reseau/facturation");
  const challengeId = randomUUID();
  const titre = "Challenge d'essai";
  const personnes: string[] = [];
  const maintenant = new Date("2027-01-12T10:00:00Z");

  beforeAll(async () => {
    vi.stubEnv("APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED", "true");
    ({ prisma } = await import("@/lib/prisma"));
    accord = await import("@/features/apporteurs-reseau/accord-facture-prime");
    texte = await import("@/features/apporteurs-reseau/accord-facture-prime-texte");
    facturation = await import("@/features/apporteurs-reseau/facturation");
    await prisma.challengeApporteur.create({
      data: {
        id: challengeId,
        titre,
        debutLe: new Date("2026-12-01"),
        finLe: new Date("2026-12-31"),
        paiementJusquAu: new Date("2027-03-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 2,
        primeHtCents: 7_000,
        reglement: "La prime vous reste due. Versée au plus tard le 30 janvier 2027.",
        statut: "publie",
        publieAt: new Date("2026-12-01"),
      },
    });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!prisma) return;
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.challengeMandatFacture.deleteMany({ where: { challengeId } });
      // Sans ce ménage, un second passage sur la même base reprendrait ces numéros et serait refusé.
      for (const id of personnes)
        await tx.$executeRaw`DELETE FROM apporteur_numeros_reserves WHERE apporteur_id::text = ${id}`;
      await tx.pieceAutofactureApporteur.deleteMany({ where: { apporteurId: { in: personnes } } });
      await tx.challengePrime.deleteMany({ where: { challengeId } });
      await tx.challengeApporteur.deleteMany({ where: { id: challengeId } });
      await tx.commissionApporteur.deleteMany({ where: { apporteurId: { in: personnes } } });
    });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: personnes } } });
    await prisma.$disconnect();
  });

  async function personne(regimeTva: "franchise_293b" | "assujetti" = "franchise_293b") {
    const id = randomUUID();
    personnes.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Alex",
        nom: "Essai",
        email: `${id}@exemple.invalid`,
        emailHash: id,
        statut: "signe",
        siren: "732829320",
        adresse: "1 rue d'Essai, 69000 Essai",
        regimeTva,
        ...(regimeTva === "assujetti" ? { numeroTva: "FR00000000000" } : {}),
        signatureApporteur: { version: "2.11" },
        signeParApporteurAt: new Date("2026-11-01"),
        signeParSocieteAt: new Date("2026-11-02"),
      },
    });
    return id;
  }

  async function prime(apporteurId: string, montantCents = 7_000, motif: string | null = MOTIF) {
    const primeId = randomUUID();
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: primeId,
        activite: "prime_challenge",
        palier: `challenge:${challengeId}`,
        factureHtCents: 0,
        montantCents,
        statut: "due",
        regleAppliquee: "prime_challenge",
        autofactureAttenteMotif: motif,
        ...(motif ? { autofactureAttenteDepuis: new Date("2027-01-05") } : {}),
      },
    });
    await prisma.challengePrime.create({
      data: {
        id: primeId,
        challengeId,
        apporteurId,
        statut: "validee",
        atteintLe: new Date("2027-01-02T10:00:00Z"),
        nbJournees: 2,
        preuves: [],
        commissionId: c.id,
      },
    });
    return c.id;
  }

  const clic = (apporteurId: string, empreinte = texte.empreinteAccord(texte.texteAccord(titre))) =>
    accord.donnerAccord({
      apporteurId,
      challengeId,
      canal: "espace_clic",
      empreinte,
      ipHash: "h",
      maintenant,
    });
  const ligne = (id: string) => prisma.commissionApporteur.findUniqueOrThrow({ where: { id } });
  const piecesDe = (apporteurId: string) =>
    prisma.pieceAutofactureApporteur.findMany({
      where: { apporteurId },
      orderBy: { numero: "asc" },
    });

  it("sans accord : ni avec le motif, ni même sans lui, aucune facture", async () => {
    const a = await personne();
    const c = await prime(a);
    expect((await facturation.facturerApporteur(a, maintenant)).ok).toBe(false);
    await prisma.commissionApporteur.update({
      where: { id: c },
      data: { autofactureAttenteMotif: null },
    });
    expect(await facturation.facturerApporteur(a, maintenant)).toEqual({
      ok: false,
      message: facturation.MESSAGE_PRIME_SANS_ACCORD,
    });
    expect(await piecesDe(a)).toEqual([]);
  });

  it("double clic : un seul accord, texte exact gardé, une seule facture ; franchise : aucune TVA", async () => {
    const a = await personne();
    const c = await prime(a);
    const rs = await Promise.all([clic(a), clic(a)]);
    expect(rs.every((r) => r.ok)).toBe(true);
    const accords = await prisma.challengeMandatFacture.findMany({ where: { apporteurId: a } });
    expect(accords).toHaveLength(1);
    expect(accords[0]).toMatchObject({
      versionTexte: 1,
      texte: texte.texteAccord(titre),
      canal: "espace_clic",
      donneLe: maintenant,
    });
    // La date d'attente est gardée pour le relevé du mois.
    expect(await ligne(c)).toMatchObject({
      autofactureAttenteMotif: null,
      autofactureAttenteDepuis: new Date("2027-01-05"),
    });

    await Promise.allSettled([
      facturation.facturerApporteur(a, maintenant),
      facturation.facturerApporteur(a, maintenant),
    ]);
    const pieces = await piecesDe(a);
    expect(pieces).toHaveLength(1);
    expect(pieces[0]).toMatchObject({
      origine: "accord_prime",
      totalHtCents: 7_000,
      totalTvaCents: 0,
      totalTtcCents: 7_000,
    });
    const pdf = h.pieces.at(-1)!;
    expect(pdf["mandatReference"]).toBe(
      "Mandat de facturation donné par l'apporteur à la Société le 12 janvier 2027, pour la prime du challenge « Challenge d'essai », article 289, I, 2 du code général des impôts.",
    );
    expect(pdf["mandatFin"]).toBe(
      "L'accord peut être retiré à tout moment par écrit, sans effet sur les factures déjà émises.",
    );
    expect(h.emails.at(-1)).toMatchObject({ payload: { accordDonneLe: "12 janvier 2027" } });
    // La preuve est en ajout seul.
    await expect(
      prisma.challengeMandatFacture.update({
        where: { id: accords[0]!.id },
        data: { texte: "autre" },
      }),
    ).rejects.toThrow();
  });

  it("assujetti, reprise en attente : la prime part en entier avec la TVA, la reprise va sur la commission", async () => {
    const a = await personne("assujetti");
    await prime(a);
    const com = await prisma.commissionApporteur.create({
      data: {
        apporteurId: a,
        factureId: randomUUID(),
        activite: "formation",
        factureHtCents: 50_000,
        montantCents: 5_000,
        statut: "due",
        regleAppliquee: "grille",
      },
    });
    const reprise = await prisma.commissionApporteur.create({
      data: {
        apporteurId: a,
        factureId: randomUUID(),
        activite: "reprise",
        palier: `reprise-de:${com.id}`,
        factureHtCents: 0,
        montantCents: -1_300,
        statut: "reprise",
        regleAppliquee: "reprise",
      },
    });
    expect((await clic(a)).ok).toBe(true);
    expect((await facturation.facturerApporteur(a, maintenant)).ok).toBe(true);
    const pieces = await piecesDe(a);
    const laPrime = pieces.find((p) => p.origine === "accord_prime")!;
    expect(laPrime).toMatchObject({
      totalHtCents: 7_000,
      totalTvaCents: 1_400,
      totalTtcCents: 8_400,
    });
    expect((await ligne(reprise.id)).autofactureNumero).not.toBe(laPrime.numero);
    expect((await ligne(com.id)).autofactureNumero).not.toBe(laPrime.numero);
    // Virée seule, pour son montant exact.
    const v = await facturation.marquerVerse(a, maintenant, laPrime.numero);
    expect(v).toMatchObject({ ok: true, totalCents: 8_400 });
  });

  it("retrait avant la facture : la ligne redemande la facture de la personne", async () => {
    const a = await personne();
    const c = await prime(a);
    await clic(a);
    expect(
      await accord.retirerAccord({
        apporteurId: a,
        challengeId,
        motif: "demande",
        par: "adm",
        maintenant,
      }),
    ).toEqual({ ok: true });
    expect((await ligne(c)).autofactureAttenteMotif).toBe(MOTIF);
    expect((await facturation.facturerApporteur(a, maintenant)).ok).toBe(false);
    // Un nouvel accord reste possible.
    expect((await clic(a)).ok).toBe(true);
    expect((await ligne(c)).autofactureAttenteMotif).toBeNull();
  });

  it("entreprise fermée : aucun accord ; texte changé : rien ; l'accord de l'un ne vaut pas pour l'autre", async () => {
    const a = await personne();
    const b = await personne();
    const ca = await prime(a);
    const cb = await prime(b);
    h.active = false;
    expect(await clic(a)).toEqual({ ok: false, code: "ferme" });
    h.active = true;
    expect(await clic(a, "0".repeat(64))).toEqual({ ok: false, code: "change" });
    expect(await prisma.challengeMandatFacture.count({ where: { apporteurId: a } })).toBe(0);
    expect((await clic(a)).ok).toBe(true);
    expect((await ligne(ca)).autofactureAttenteMotif).toBeNull();
    expect((await ligne(cb)).autofactureAttenteMotif).toBe(MOTIF);
    expect((await accord.lireDemandesAccord(b, maintenant)).map((d) => d.etat)).toEqual([
      "a_donner",
    ]);
    expect((await accord.lireDemandesAccord(a, maintenant)).map((d) => d.etat)).toEqual(["donne"]);
  });

  it("réglage éteint : une prime sans motif part comme avant ce lot, et un accord déjà donné reste suivi", async () => {
    const sans = await personne();
    await prime(sans, 7_000, null);
    const avec = await personne();
    await prime(avec);
    expect((await clic(avec)).ok).toBe(true);
    vi.stubEnv("APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED", "false");
    try {
      expect((await facturation.facturerApporteur(sans, maintenant)).ok).toBe(true);
      expect((await facturation.facturerApporteur(avec, maintenant)).ok).toBe(true);
      expect(await clic(sans)).toEqual({ ok: false, code: "indisponible" });
    } finally {
      vi.stubEnv("APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED", "true");
    }
    expect((await piecesDe(sans)).map((p) => p.origine)).toEqual(["emission"]);
    expect((await piecesDe(avec)).map((p) => p.origine)).toEqual(["accord_prime"]);
  });

  it("avoir d'une prime facturée sous accord : il cite l'accord, jamais l'annexe du contrat", async () => {
    const { retenir } = await import("@/features/apporteurs-reseau/manquement");
    const a = await personne();
    const id = await prime(a);
    await clic(a);
    await facturation.facturerApporteur(a, maintenant);
    const l = await ligne(id);
    const r = await retenir(
      {
        id,
        apporteurId: a,
        statut: "due",
        montantCents: l.montantCents,
        autofactureNumero: l.autofactureNumero,
        autofactureEmiseAt: l.autofactureEmiseAt,
        parrainage: false,
        presentationId: null,
        factureId: l.factureId,
      } as unknown as Parameters<typeof retenir>[0],
      "essai",
      maintenant,
    );
    expect(r.ok).toBe(true);
    expect(h.pieces.at(-1)!["mandatReference"]).toContain("pour la prime du challenge");
    // La ligne de l'avoir porte le même numéro : lue la première, elle ferait citer le contrat.
    await prisma.commissionApporteur.update({ where: { id }, data: { regleAppliquee: "essai" } });
    const { genererPdfAutofacture } = await import("@/features/apporteurs-reseau/commissions");
    const repriseId = (
      await prisma.commissionApporteur.findFirstOrThrow({
        where: { apporteurId: a, avoirNumero: r.numero! },
      })
    ).id;
    await genererPdfAutofacture({
      apporteurId: a,
      numero: r.numero!,
      periodeLibelle: "essai",
      commissionIds: [repriseId],
      totalCents: 7_000,
      maintenant,
      avoir: {
        factureInitiale: l.autofactureNumero!,
        dateFactureInitiale: null,
        imputation: "essai",
      },
    });
    expect(h.pieces.at(-1)!["mandatReference"]).toContain("pour la prime du challenge");
  });

  it("entreprise fermée entre l'accord et la facture : rien n'est émis ; accord retiré, la personne facture", async () => {
    const a = await personne();
    const id = await prime(a);
    await clic(a);
    h.active = false;
    facturation.oublierCacheRegistre();
    try {
      expect((await facturation.facturerApporteur(a, maintenant)).ok).toBe(false);
      expect((await accord.lireDemandesAccord(a, maintenant))[0]).toMatchObject({
        etat: "donne",
        attente: "ferme",
      });
      const retrait = {
        apporteurId: a,
        challengeId,
        motif: "activite_cessee",
        par: "adm",
      } as const;
      // Deux administrateurs : un seul retrait.
      const deux = await Promise.all([
        accord.retirerAccord(retrait),
        accord.retirerAccord(retrait),
      ]);
      expect(deux.map((r) => r.ok).sort()).toEqual([false, true]);
    } finally {
      h.active = true;
      facturation.oublierCacheRegistre();
    }
    expect((await ligne(id)).autofactureAttenteMotif).toBe(MOTIF);
    expect(await piecesDe(a)).toEqual([]);
  });
});
