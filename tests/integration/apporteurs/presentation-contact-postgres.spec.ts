/**
 * « Présenté par » (lot 5-F1) contre un VRAI Postgres : deux candidatures de la même personne, deux apporteurs.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/presentation-contact-postgres.spec.ts
 *
 * Prouve : une seule présentation, jamais perdue, dans les deux ordres et en même temps ; le lien revient à la
 * candidature la plus ancienne. Données inventées, retirées à la fin. Sans base jetable, le test se SAUTE.
 */
// @vitest-environment node

import { randomBytes, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// La limite de débit (Redis) est prouvée par le test unitaire.
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));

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

const alphabet = "abcdefghjkmnpqrstvwxyz23456789";
const code = () => Array.from(randomBytes(10), (o) => alphabet[o % alphabet.length]).join("");

describe.skipIf(!jetable)("présenter un contact sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let lien: typeof import("@/features/apporteurs-reseau/presentation-lien");
  let hash: typeof import("@/lib/security/email-hash").hashEmailForLookup;
  const apporteurs: string[] = [];
  const candidatures: string[] = [];
  const A = { id: randomUUID(), code: code() };
  const B = { id: randomUUID(), code: code() };

  beforeAll(async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
    ({ prisma } = await import("@/lib/prisma"));
    ({ hashEmailForLookup: hash } = await import("@/lib/security/email-hash"));
    lien = await import("@/features/apporteurs-reseau/presentation-lien");
    for (const a of [A, B]) {
      const email = `${a.id}@exemple.invalid`;
      apporteurs.push(a.id);
      await prisma.apporteurReseau.create({
        data: {
          id: a.id,
          statut: "signe",
          prenom: "Alix",
          nom: "Exemple",
          email,
          emailHash: hash(email)!,
        },
      });
      await prisma.apporteurCarteCode.create({ data: { code: a.code, apporteurId: a.id } });
    }
  });

  afterAll(async () => {
    await prisma.presentationContact.deleteMany({ where: { presentateurId: { in: apporteurs } } });
    await prisma.submission.deleteMany({ where: { id: { in: candidatures } } });
    await prisma.apporteurCarteCode.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  async function candidature(email: string, submittedAt: Date): Promise<string> {
    const s = await prisma.submission.create({
      data: {
        type: "contact",
        locale: "fr",
        companyName: "—",
        contactName: "Camille Exemple",
        contactEmail: email,
        contactEmailHash: hash(email),
        submittedAt,
        details: { unifiedType: "recrutement", subType: "candidature-commerciale" },
      },
      select: { id: true },
    });
    candidatures.push(s.id);
    return s.id;
  }

  const envoyer = (submissionId: string, email: string, codeDuLien: string) =>
    lien.enregistrerPresentation({
      submissionId,
      codeDuLien,
      candidat: { email, telephone: null },
      entetes: { get: () => null },
    });

  async function personne(memeDate = false) {
    const email = `${randomUUID()}@exemple.invalid`;
    const t = new Date("2027-03-02T10:00:00Z");
    const premiere = await candidature(email, t);
    const seconde = await candidature(email, memeDate ? t : new Date(t.getTime() + 60_000));
    return { email, premiere, seconde };
  }

  const liensDe = (p: { premiere: string; seconde: string }) =>
    prisma.presentationContact.findMany({
      where: { submissionId: { in: [p.premiere, p.seconde] } },
      select: { submissionId: true, presentateurId: true },
    });

  it.each([
    ["la plus ancienne puis la seconde", false],
    ["la seconde puis la plus ancienne", true],
  ])("l'une après l'autre (%s) : la présentation de la première reste", async (_n, inverse) => {
    const p = await personne();
    const envois = [
      () => envoyer(p.premiere, p.email, A.code),
      () => envoyer(p.seconde, p.email, B.code),
    ];
    for (const f of inverse ? [...envois].reverse() : envois) await f();
    expect(await liensDe(p)).toEqual([{ submissionId: p.premiere, presentateurId: A.id }]);
  });

  it("une candidature plus ancienne visible après coup : jamais un second lien", async () => {
    const email = `${randomUUID()}@exemple.invalid`;
    const t = new Date("2027-03-02T10:00:00Z");
    const seconde = await candidature(email, new Date(t.getTime() + 60_000));
    await envoyer(seconde, email, B.code);
    const premiere = await candidature(email, t);
    await envoyer(premiere, email, A.code);
    expect(await liensDe({ premiere, seconde })).toEqual([
      { submissionId: seconde, presentateurId: B.id },
    ]);
  });

  it("le verrou par personne est pris : l'envoi attend qu'il soit rendu", async () => {
    const p = await personne();
    let envoi: Promise<void> | undefined;
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`presentation:${hash(p.email)}`}, 0))`;
        envoi = envoyer(p.premiere, p.email, A.code);
        await new Promise((r) => setTimeout(r, 500));
        expect(await liensDe(p)).toEqual([]);
      },
      { timeout: 10_000 },
    );
    await envoi;
    expect(await liensDe(p)).toHaveLength(1);
  });

  it.each([false, true])(
    "en même temps, dans les deux ordres : une seule, à chaque essai (même date : %s)",
    async (memeDate) => {
      for (let i = 0; i < 10; i++) {
        const p = await personne(memeDate);
        const envois = [
          () => envoyer(p.premiere, p.email, A.code),
          () => envoyer(p.seconde, p.email, B.code),
        ];
        await Promise.all((i % 2 ? [...envois].reverse() : envois).map((f) => f()));
        expect(await liensDe(p)).toHaveLength(1);
      }
    },
  );

  it("deux fiches en même temps : la première reliée reste", async () => {
    const p = await personne();
    await envoyer(p.premiere, p.email, A.code);
    const [une, deux] = [randomUUID(), randomUUID()];
    apporteurs.push(une, deux);
    // La première fiche est retrouvée par la candidature, la seconde par l'adresse.
    for (const [id, email, submissionId] of [
      [une, `${une}@exemple.invalid`, p.premiere],
      [deux, p.email, null],
    ] as const)
      await prisma.apporteurReseau.create({
        data: { id, prenom: "C", nom: "Exemple", email, emailHash: hash(email)!, submissionId },
      });
    const attendre = () => new Promise((r) => setTimeout(r, 300));
    const faits: Promise<void>[] = [];
    await prisma.$transaction(
      async (tx) => {
        // Ligne verrouillée : les deux lisent « personne de relié », puis attendent pour écrire, dans cet ordre.
        await tx.$executeRaw`SELECT id FROM presentations_contact WHERE submission_id = ${p.premiere}::uuid FOR UPDATE`;
        for (const id of [une, deux]) {
          faits.push(lien.rattacherPresentation(id));
          await attendre();
        }
      },
      { timeout: 10_000 },
    );
    await Promise.all(faits);
    expect(
      await prisma.presentationContact.findUniqueOrThrow({ where: { submissionId: p.premiere } }),
    ).toMatchObject({ presenteId: une });
  });

  it("présentateur relié à lui-même : la base accepte la coupure", async () => {
    const email = `${randomUUID()}@exemple.invalid`;
    const submissionId = await candidature(email, new Date("2027-03-02T10:00:00Z"));
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: { id, prenom: "D", nom: "Exemple", email, emailHash: hash(email)! },
    });
    await prisma.presentationContact.create({
      data: { presentateurId: id, submissionId, source: "console" },
    });
    await lien.rattacherPresentation(id);
    const l = await prisma.presentationContact.findUniqueOrThrow({ where: { submissionId } });
    expect(l).toMatchObject({ presenteId: null, coupeMotif: "auto-présentation" });
    expect(l.coupeLe).toBeInstanceOf(Date);
  });

  it("contrat ancien, coordonnée devenue commune : le rattrapage ne coupe plus le lien", async () => {
    const { passerPresentations } =
      await import("@/features/apporteurs-reseau/etape-presentations");
    const P = { id: randomUUID(), code: code() };
    const F = randomUUID();
    apporteurs.push(P.id, F);
    const emailP = `${P.id}@exemple.invalid`;
    await prisma.apporteurReseau.create({
      data: {
        id: P.id,
        statut: "signe",
        prenom: "E",
        nom: "Exemple",
        email: emailP,
        emailHash: hash(emailP)!,
        siren: "111111111",
      },
    });
    const email = `${F}@exemple.invalid`;
    const submissionId = await candidature(email, new Date("2027-03-02T10:00:00Z"));
    const signe = new Date("2027-03-03T10:00:00Z");
    await prisma.apporteurReseau.create({
      data: {
        id: F,
        statut: "signe",
        prenom: "F",
        nom: "Exemple",
        email,
        emailHash: hash(email)!,
        siren: "111111111",
        signeParApporteurAt: signe,
        signeParSocieteAt: signe,
        contratSigneCle: `essai/${F}.pdf`,
      },
    });
    await prisma.presentationContact.create({
      data: { presentateurId: P.id, presenteId: F, submissionId, source: "console" },
    });
    const lu = () => prisma.presentationContact.findUniqueOrThrow({ where: { submissionId } });
    await passerPresentations(new Date("2027-06-03T10:00:00Z"));
    expect((await lu()).coupeLe).toBeNull();
    // Contrôle repris pendant les sept jours qui suivent la contresignature.
    await passerPresentations(new Date("2027-03-05T10:00:00Z"));
    expect((await lu()).coupeMotif).toBe("auto-présentation");
  });
});
