/**
 * Copie et effacement complets d'un apporteur, sur un vrai Postgres : chaque table reliée au dossier est lue dans
 * le schéma, jamais dans une liste écrite à la main.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/effacement-et-copie-complets-postgres.spec.ts
 *
 * Données inventées (adresses en `.test`). Sans base jetable, il se SAUTE. Les tables en ajout seul gardent leurs
 * lignes : la base est jetable.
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

const h = vi.hoisted(() => ({ session: null as null | { user: { id: string; role: string } } }));
vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("next-auth", () => ({
  default: () => ({ handlers: {}, auth: async () => null, signIn: vi.fn(), signOut: vi.fn() }),
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (adresse: string) => {
    throw new Error(adresse);
  },
}));
vi.mock("@/server/queue/queues", () => ({
  emailsQueue: null,
  enqueueEmail: async () => ({ enqueued: true }),
}));

const SIREN = "732829320";
const SIRET = "73282932000074";
const TVA = "FR44732829320";
const RAISON = "Recette Marqueur Conseil";
const REGLAGE = "APPORTEUR_EFFACEMENT_CONSOLE_ENABLED";

describe.skipIf(!jetable)("copie et effacement complets d'un apporteur (Postgres)", () => {
  let prisma: (typeof import("@/lib/prisma"))["prisma"];
  let pii: typeof import("@/lib/pii-crypto");
  let hash: (typeof import("@/lib/security/email-hash"))["hashEmailForLookup"];
  const avant = { auth: process.env["AUTH_SECRET"], pii: process.env["PII_ENCRYPTION_KEY"] };

  beforeAll(async () => {
    process.env["AUTH_SECRET"] ||= "ab".repeat(32);
    process.env["PII_ENCRYPTION_KEY"] ||= "ab".repeat(32);
    ({ prisma } = await import("@/lib/prisma"));
    pii = await import("@/lib/pii-crypto");
    ({ hashEmailForLookup: hash } = await import("@/lib/security/email-hash"));
  });
  afterAll(async () => {
    for (const [cle, v] of [
      ["AUTH_SECRET", avant.auth],
      ["PII_ENCRYPTION_KEY", avant.pii],
    ] as const) {
      if (v === undefined) delete process.env[cle];
      else process.env[cle] = v;
    }
    await prisma.$disconnect();
  });
  beforeEach(() => {
    delete process.env[REGLAGE];
    h.session = null;
  });

  async function dossier(contrat: boolean) {
    const email = `recette-${randomUUID()}@exemple.test`;
    const a = await prisma.apporteurReseau.create({
      data: {
        prenom: pii.encryptPii("Camille")!,
        nom: pii.encryptPii("Recette")!,
        email: pii.encryptPii(email)!,
        emailHash: hash(email)!,
        telephone: pii.encryptPii("0600000000")!,
        iban: pii.encryptPii("FR7630006000011234567890189")!,
        siren: SIREN,
        denomination: RAISON,
        numeroTva: TVA,
        codeNaf: "70.22Z",
        statutJuridique: "Entrepreneur individuel",
        regimeTva: "assujetti",
        declarations: { reponse: RAISON },
        dernierMessage: "Il manque une pièce.",
        statut: contrat ? "signe" : "dossier_en_cours",
        ...(contrat
          ? {
              signeParApporteurAt: new Date(),
              signeParSocieteAt: new Date(),
              contratSigneCle: "essai/contrat.pdf",
            }
          : {}),
      },
      select: { id: true },
    });
    const apporteurId = a.id;
    const quand = new Date("2026-12-01T10:00:00Z");
    await prisma.apporteurReseauSiret.create({ data: { apporteurId, siret: SIRET } });
    await prisma.apporteurRegimeTvaChangement.create({
      data: {
        apporteurId,
        regimeAvant: "assujetti",
        numeroTvaAvant: TVA,
        regimeTva: "assujetti",
        numeroTva: TVA,
        effetAu: quand,
      },
    });
    await prisma.apporteurReseauRetrait.create({
      data: { apporteurId, motif: `Motif ${RAISON}`, remisLe: quand },
    });
    await prisma.apporteurIbanHistorique.create({
      data: {
        apporteurId,
        iban: pii.encryptPii("FR7630006000011234567890189", { aad: "essai", cleExigee: true })!,
        ibanEmpreinte: "ab".repeat(32),
        ibanFin4: "0189",
        origine: "dossier_initial",
      },
    });
    await prisma.pieceApporteur.create({
      data: {
        apporteurId,
        type: "identite",
        nomFichier: `${RAISON}.pdf`,
        libelle: `Pièce ${RAISON}`,
        typeMime: "application/pdf",
        taille: 1,
        sha256: "ab".repeat(32),
      },
    });
    return { id: apporteurId, email };
  }

  /** Toutes les lignes reliées au dossier, par la colonne `apporteur_id`, plus la fiche. */
  async function toutCeQuiReste(id: string): Promise<Record<string, string>> {
    const tables = await prisma.$queryRaw<Array<{ t: string }>>`
      SELECT table_name AS t FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'apporteur_id' ORDER BY 1`;
    const reste: Record<string, string> = {};
    for (const { t } of [...tables, { t: "apporteurs_reseau" }]) {
      const colonne = t === "apporteurs_reseau" ? "id" : "apporteur_id";
      const l = await prisma.$queryRawUnsafe<Array<{ j: string }>>(
        `SELECT to_jsonb(x)::text AS j FROM "${t}" x WHERE "${colonne}" = $1::uuid`,
        id,
      );
      if (l.length > 0) reste[t] = l.map((x) => x.j).join("\n");
    }
    return reste;
  }
  const portent = (reste: Record<string, string>, valeur: string) =>
    Object.keys(reste).filter((t) => reste[t]!.includes(valeur));

  const effacer = async (email: string) =>
    (await import("@/features/apporteurs-reseau/effacement-manuel")).effacerApporteurALaMain(email);

  it("sans contrat : ni SIREN, ni raison sociale, ni numéro de TVA ne restent, dans aucune table", async () => {
    const a = await dossier(false);
    const voisin = await dossier(false);
    expect((await effacer(a.email)).apporteur).toBe("efface");
    const reste = await toutCeQuiReste(a.id);
    for (const valeur of [SIREN, SIRET, TVA, RAISON, "Entrepreneur individuel", "enc:v2:"])
      expect(portent(reste, valeur), valeur).toEqual([]);
    const fiche = await prisma.apporteurReseau.findUniqueOrThrow({ where: { id: a.id } });
    expect(fiche).toMatchObject({ declarations: null, regimeTva: null, codeNaf: null });
    expect(fiche.effaceLe).not.toBeNull();
    // Le dossier voisin, au même SIREN, n'a pas bougé.
    expect(portent(await toutCeQuiReste(voisin.id), SIREN)).toContain("apporteurs_reseau");
  });

  it("avec un contrat : l'identité de facturation reste, la fiche n'est pas dite effacée", async () => {
    const a = await dossier(true);
    expect((await effacer(a.email)).apporteur).toBe("conserve_obligation_legale");
    const f = await prisma.apporteurReseau.findUniqueOrThrow({ where: { id: a.id } });
    expect(f).toMatchObject({
      siren: SIREN,
      denomination: RAISON,
      numeroTva: TVA,
      statutJuridique: "Entrepreneur individuel",
      telephone: null,
      effaceLe: null,
    });
    expect(await prisma.apporteurReseauSiret.count({ where: { apporteurId: a.id } })).toBe(1);
    const iban = await prisma.apporteurIbanHistorique.findFirstOrThrow({
      where: { apporteurId: a.id },
    });
    expect(iban.iban).toMatch(/^enc:v2:/);
  });

  it("copie : chaque table reliée au dossier est rendue ou déclarée", async () => {
    const { TABLES_DU_DOSSIER } = await import("@/lib/rgpd-apporteur-tables");
    const tables = await prisma.$queryRaw<Array<{ t: string }>>`
      SELECT DISTINCT table_name AS t FROM information_schema.columns
      WHERE table_schema = 'public'
        AND column_name IN ('apporteur_id', 'apporteur_reseau_id', 'presentateur_id') ORDER BY 1`;
    expect(tables.map((x) => x.t).filter((t) => !(t in TABLES_DU_DOSSIER))).toEqual([]);
  });

  it("copie : les données de la fiche et les rubriques ajoutées sortent, celles du voisin jamais", async () => {
    const a = await dossier(false);
    await dossier(false);
    const { exporterReseauApporteurPour } = await import("@/lib/rgpd-reseau-apporteur");
    const c = (await exporterReseauApporteurPour(a.email)).apporteur!;
    expect(c).toMatchObject({
      numeroTva: TVA,
      codeNaf: "70.22Z",
      statutJuridique: "Entrepreneur individuel",
      declarations: { reponse: RAISON },
      dernierMessage: "Il manque une pièce.",
    });
    expect(c.autresRubriques).toMatchObject({
      illisibles: [],
      changementsRegimeTva: [{ numeroTva: TVA }],
      historiqueComptes: [{ finDuCompte: "0189" }],
      classement: { motif: expect.stringContaining("sur demande") },
    });
    expect(c.autresRubriques.changementsRegimeTva).toHaveLength(1);
    expect(JSON.stringify(c.autresRubriques)).not.toContain("enc:v2:");
  });

  // ── Le geste de la console ────────────────────────────────────────────────────────────────────

  let admin = "";
  const connecter = async (role: "super_admin" | "admin") => {
    admin = (
      await prisma.adminUser.create({
        data: { email: `${randomUUID()}@exemple.test`, name: "Recette", passwordHash: "x", role },
        select: { id: true },
      })
    ).id;
    h.session = { user: { id: admin, role } };
    process.env[REGLAGE] = "true";
  };
  const apercu = async (id: string) =>
    (await (await import("@/features/apporteurs-reseau/effacement-apercu")).apercuEffacement(id))!;
  const cliquer = async (id: string, version: number, plus: Record<string, string | null> = {}) => {
    const { effacerApporteurFormAction } =
      await import("@/features/apporteurs-reseau/actions-effacement");
    const fd = new FormData();
    const champs = {
      apporteurId: id,
      version: String(version),
      lu: "oui",
      compris: "oui",
      nomTape: "camille RECETTE",
      ...plus,
    };
    for (const [k, v] of Object.entries(champs)) if (v !== null) fd.set(k, v);
    const adresse = await effacerApporteurFormAction(fd).then(
      () => "",
      (e: Error) => e.message,
    );
    const q = new URL(adresse, "https://exemple.test").searchParams;
    return { ok: q.get("retour"), refus: q.get("erreur") };
  };
  const traces = async (id: string) =>
    (
      await prisma.activityLog.findMany({ where: { targetId: id }, orderBy: { createdAt: "asc" } })
    ).map((l) => l.action);

  it("geste : réglage éteint, mauvais rôle, case oubliée, mauvais nom ou aperçu périmé : rien n'est effacé", async () => {
    const a = await dossier(false);
    const { version } = await apercu(a.id);
    const avantGeste = await toutCeQuiReste(a.id);
    await connecter("admin");
    expect((await cliquer(a.id, version)).refus).toContain("super administrateur");
    await connecter("super_admin");
    delete process.env[REGLAGE];
    expect((await cliquer(a.id, version)).refus).toContain("éteint");
    process.env[REGLAGE] = "true";
    expect((await cliquer(a.id, version, { lu: null })).refus).toContain("Cochez");
    expect((await cliquer(a.id, version, { compris: null })).refus).toContain("Cochez");
    expect((await cliquer(a.id, version, { nomTape: "Autre Nom" })).refus).toContain("nom tapé");
    expect((await cliquer(a.id, version + 1)).refus).toContain("a changé");
    expect(await toutCeQuiReste(a.id)).toEqual(avantGeste);
    expect(await traces(a.id)).toEqual([]);
  });

  it("geste : efface une seule fois malgré un double clic, et écrit la trace sans donnée de la personne", async () => {
    const a = await dossier(false);
    await connecter("super_admin");
    const avantGeste = await apercu(a.id);
    expect(avantGeste.issue).toBe("efface");
    expect(avantGeste.vide.map((l) => l.libelle)).toEqual(
      expect.arrayContaining(["SIREN et SIRET", "Numéro de TVA", "Anciens comptes bancaires"]),
    );
    const clics = await Promise.all([
      cliquer(a.id, avantGeste.version),
      cliquer(a.id, avantGeste.version),
    ]);
    expect(clics.filter((c) => c.ok)).toHaveLength(1);
    expect(clics.find((c) => c.refus)!.refus).toMatch(/a changé|déjà effacé/);
    expect(await traces(a.id)).toEqual([
      "apporteur.effacement_demande",
      "apporteur.effacement_fait",
    ]);
    const journal = JSON.stringify(
      await prisma.activityLog.findMany({ where: { targetId: a.id } }),
    );
    for (const v of [a.email, "Camille", RAISON, SIREN]) expect(journal).not.toContain(v);
    expect((await apercu(a.id)).dejaEffaceLe).not.toBeNull();
    expect((await cliquer(a.id, avantGeste.version + 2)).refus).toContain("déjà effacé");
  });

  it("geste : avec un contrat, l'aperçu dit ce qui est gardé et tient parole", async () => {
    const { LISTE_ET_CARNET } = await import("@/features/apporteurs-reseau/effacement-apercu");
    const a = await dossier(true);
    await connecter("super_admin");
    const p = await apercu(a.id);
    expect(p.issue).toBe("conserve");
    expect(p.garde.map((l) => l.libelle)).toContain("SIREN et SIRET");
    expect(p.vide.map((l) => l.libelle)).toEqual(["Téléphone", LISTE_ET_CARNET]);
    expect(p.avertissements.join(" ")).toContain("contrat est en cours");
    expect((await cliquer(a.id, p.version)).ok).toContain("gardés");
    const apres = await apercu(a.id);
    expect(apres.vide.map((l) => l.libelle)).toEqual([LISTE_ET_CARNET]);
    expect(apres.garde).toEqual(p.garde);
  });

  it("numéros vérifiés : proposés au-delà de cinq ans, retirés au clic seulement, les récents intacts", async () => {
    const a = await dossier(false);
    const jour = 86_400_000;
    const { limiteDesNumeros, lireNumerosAnciens } =
      await import("@/features/apporteurs-reseau/numeros-anciens");
    const limite = limiteDesNumeros(new Date());
    const deja = (await lireNumerosAnciens(limite)).nombre;
    const ligne = (verifieeAt: Date) => ({
      apporteurId: a.id,
      origine: "verifier",
      siren: SIREN,
      siret: SIRET,
      reponse: "disponible",
      verifieeAt,
    });
    await prisma.apporteurVerification.createMany({
      data: [ligne(new Date(limite.getTime() - jour)), ligne(new Date(limite.getTime() + jour))],
    });
    expect(await lireNumerosAnciens(limite)).toMatchObject({ nombre: deja + 1 });

    const { retirerNumerosAnciensFormAction } =
      await import("@/features/apporteurs-reseau/actions-effacement");
    const retirer = (l: Date) => {
      const fd = new FormData();
      fd.set("limite", l.toISOString());
      fd.set("lu", "oui");
      fd.set("compris", "oui");
      return retirerNumerosAnciensFormAction(fd).catch((e: Error) => decodeURIComponent(e.message));
    };
    const restants = () =>
      prisma.apporteurVerification.count({ where: { apporteurId: a.id, siren: SIREN } });
    await connecter("admin");
    expect(await retirer(limite)).toContain("super administrateur");
    await connecter("super_admin");
    expect(await retirer(new Date())).toContain("Date refusée");
    expect(await restants()).toBe(2);
    expect(await retirer(limite)).toContain(`Numéros retirés : ${deja + 1}.`);
    expect(await restants()).toBe(1);
    expect(await prisma.apporteurVerification.count({ where: { apporteurId: a.id } })).toBe(2);
    expect((await lireNumerosAnciens(limite)).nombre).toBe(0);
  });
});
