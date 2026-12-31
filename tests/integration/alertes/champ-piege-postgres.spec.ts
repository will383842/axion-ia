/**
 * Envois gardés par le champ piège, contre un VRAI Postgres : rien n'est perdu, rien n'entre dans
 * les tables métier, une demande d'effacement masque le contenu. Données FICTIVES, supprimées ici.
 *
 *   DATABASE_URL=… DIRECT_URL=… pnpm test:integration tests/integration/alertes/champ-piege-postgres
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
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
        OR: [{ action: "securite.champ-piege.garde" }, { action: "securite.honeypot.declenche" }],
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
});
