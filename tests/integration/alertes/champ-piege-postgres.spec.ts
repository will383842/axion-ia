/**
 * Envois gardés par le champ piège, contre un VRAI Postgres : rien n'est perdu, rien n'entre dans
 * les tables métier, une demande d'effacement masque le contenu. Données FICTIVES, supprimées ici.
 *
 *   DATABASE_URL=… DIRECT_URL=… pnpm test:integration tests/integration/alertes/champ-piege-postgres
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const { connexion } = vi.hoisted(() => ({ connexion: { ip: null as string | null } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/client-ip", async (original) => ({
  ...(await original<typeof import("@/lib/client-ip-core")>()),
  getClientIp: async () => connexion.ip ?? "unknown",
}));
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

const EMAIL = "piege-integration@example.invalid";

describe.skipIf(!jetable)("champ piège — envois gardés (Postgres)", () => {
  type Prisma = typeof import("@/lib/prisma").prisma;
  let prisma: Prisma;

  async function nettoyer() {
    await prisma.activityLog.deleteMany({
      where: {
        OR: [
          { action: "securite.champ-piege.garde" },
          { action: "securite.honeypot.declenche" },
          { action: "gdpr.erase.requested" },
        ],
      },
    });
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    await prisma.emailOpposition.deleteMany({ where: { emailHash: hashEmailForLookup(EMAIL)! } });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    await nettoyer();
  });
  afterAll(nettoyer);

  it("garde, compte, ne crée aucune demande ni aucun e-mail, puis masque après effacement", async () => {
    const { retenirEnvoiPiege } = await import("@/server/securite/envois-pieges");
    const { lireEnvoisPieges } = await import("@/server/securite/envois-pieges-lecture");
    const avant = [await prisma.submission.count(), await prisma.emailLog.count()];

    const fd = new FormData();
    fd.set("email", EMAIL);
    fd.set("message", "Une vraie demande.");
    fd.set("ax_reserve", "exemple.invalid");
    expect(await retenirEnvoiPiege("contact", "exemple.invalid", fd)).toEqual({
      fichiersNonGardes: 0,
    });

    let lu = await lireEnvoisPieges();
    expect(lu.total).toBe(1);
    expect(lu.declenchements).toEqual([{ formulaire: "contact", forme: "domaine", nombre: 1 }]);
    expect(lu.envois[0]).toMatchObject({ formulaire: "contact", robot: false, efface: false });
    expect(lu.envois[0]?.contenu?.champs).toEqual({ email: EMAIL, message: "Une vraie demande." });
    expect([await prisma.submission.count(), await prisma.emailLog.count()]).toEqual(avant);

    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    await prisma.emailOpposition.create({
      data: { emailHash: hashEmailForLookup(EMAIL)!, effacementDemandeLe: new Date() },
    });
    lu = await lireEnvoisPieges();
    expect(lu.envois[0]).toMatchObject({ efface: true, contenu: null });

    // Elle réécrit APRÈS son effacement : ce nouvel envoi se lit (adresse rangée dans un JSON).
    const apres = new FormData();
    apres.set("payload", JSON.stringify({ identite: { email: EMAIL } }));
    expect(await retenirEnvoiPiege("candidature-commerciale", "x", apres)).toBeTruthy();
    lu = await lireEnvoisPieges();
    expect(lu.envois.map((e) => e.efface)).toEqual([false, true]);
  });

  it("110 robots ne sortent pas la personne de la première page ; export et retrait par code", async () => {
    await nettoyer();
    const { retenirEnvoiPiege, retirerEnvoisRetenus } =
      await import("@/server/securite/envois-pieges");
    const { lireEnvoisPieges, exporterEnvoisRetenusPour } =
      await import("@/server/securite/envois-pieges-lecture");
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");

    await retenirEnvoiPiege("contact", "x", { email: EMAIL, message: "Une personne." });
    const liens = Array.from({ length: 6 }, (_, i) => `https://r${i}.invalid`).join(" ");
    for (let i = 0; i < 110; i++) await retenirEnvoiPiege("contact", "x", { message: liens });

    let lu = await lireEnvoisPieges();
    expect(lu.pages).toBe(2);
    expect(lu.envois[0]).toMatchObject({ robot: false });
    expect(lu.envois[0]?.contenu?.champs["message"]).toBe("Une personne.");
    expect((await lireEnvoisPieges(2)).envois).toHaveLength(11);

    const exporte = await exporterEnvoisRetenusPour(hashEmailForLookup(EMAIL)!);
    expect(exporte).toHaveLength(1);
    expect(exporte[0]?.champs["message"]).toBe("Une personne.");

    await nettoyer();
    await retenirEnvoiPiege(
      "barometre-questionnaire",
      "x",
      { q1: "a" },
      { anonyme: true, codeRetraitHash: "c".repeat(64) },
    );
    await retirerEnvoisRetenus("d".repeat(64));
    expect((await lireEnvoisPieges()).envois).toHaveLength(1);
    await retirerEnvoisRetenus("c".repeat(64));
    lu = await lireEnvoisPieges();
    expect(lu.envois[0]).toMatchObject({ retire: true, contenu: null });
  }, 60_000);

  it("second effacement : ce qui a été écrit entre les deux est masqué aussi", async () => {
    await nettoyer();
    const { retenirEnvoiPiege } = await import("@/server/securite/envois-pieges");
    const { lireEnvoisPieges } = await import("@/server/securite/envois-pieges-lecture");
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    const emailHash = hashEmailForLookup(EMAIL)!;
    // La marque d'opposition garde la date de la PREMIÈRE demande ; la suivante n'est que journalisée.
    const demande = (marque: string) =>
      prisma.activityLog.create({
        data: { action: "gdpr.erase.requested", changes: { emailHash, marque } },
      });

    await prisma.emailOpposition.create({
      data: { emailHash, effacementDemandeLe: new Date(Date.now() - 60_000) },
    });
    await retenirEnvoiPiege("contact", "x", { email: EMAIL, message: "Entre les deux." });
    // Demande d'un tiers, adresse non prouvée : elle ne masque rien.
    await demande("non_posee");
    expect((await lireEnvoisPieges()).envois[0]).toMatchObject({ efface: false });
    await demande("ok");
    expect((await lireEnvoisPieges()).envois[0]).toMatchObject({ efface: true, contenu: null });
  });

  it("37 connexions de 3 envois chacune : la personne reste en première page", async () => {
    await nettoyer();
    const { retenirEnvoiPiege } = await import("@/server/securite/envois-pieges");
    const { lireEnvoisPieges } = await import("@/server/securite/envois-pieges-lecture");

    connexion.ip = "203.0.113.200";
    await retenirEnvoiPiege("contact", "x", { email: EMAIL, message: "Une personne." });
    for (let i = 0; i < 37; i++) {
      connexion.ip = `198.51.100.${i + 1}`;
      for (let j = 0; j < 3; j++) await retenirEnvoiPiege("contact", "x", { message: "Robot." });
    }
    connexion.ip = null;

    const lu = await lireEnvoisPieges();
    expect(lu.pages).toBe(2);
    expect(lu.envois.map((e) => e.contenu?.champs["message"])).toContain("Une personne.");
  }, 60_000);

  it("la seconde étape vidéo est liée à la première : lue, exportée et masquée avec elle", async () => {
    await nettoyer();
    const { retenirEnvoiPiege } = await import("@/server/securite/envois-pieges");
    const { lireEnvoisPieges, exporterEnvoisRetenusPour } =
      await import("@/server/securite/envois-pieges-lecture");
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    const suite = "11111111-2222-4333-8444-555555555555";

    await retenirEnvoiPiege(
      "lead-apporteur-vsl",
      "x",
      { email: EMAIL, prenom: "Camille" },
      { suiteId: suite },
    );
    await retenirEnvoiPiege(
      "lead-apporteur-vsl (étape 2)",
      undefined,
      { telephone: "+33 6 39 98 12 34" },
      { suiteDe: suite },
    );

    const exporte = await exporterEnvoisRetenusPour(hashEmailForLookup(EMAIL)!);
    expect(exporte.map((e) => e.champs["telephone"])).toContain("+33 6 39 98 12 34");
    expect(exporte).toHaveLength(2);
    const etape2 = (await lireEnvoisPieges()).envois.find((e) => e.formulaire.includes("étape 2"));
    expect(etape2?.contenu?.champs["etape1_email"]).toBe(EMAIL);

    await prisma.emailOpposition.create({
      data: { emailHash: hashEmailForLookup(EMAIL)!, effacementDemandeLe: new Date() },
    });
    expect((await lireEnvoisPieges()).envois.map((e) => e.efface)).toEqual([true, true]);
  });
});
