/**
 * Alerte « fiche client incomplète » et fermeture à la main, contre un VRAI Postgres.
 *
 *   DATABASE_URL=… DIRECT_URL=… pnpm test:integration tests/integration/alertes
 *
 * Données FICTIVES, semées puis supprimées par ce fichier. Sans base jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// La chaîne d’import atteint l’authentification de la console, inutile ici.
vi.mock("next-auth", () => ({ default: () => ({ auth: async () => null, handlers: {} }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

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

describe.skipIf(!jetable)("alertes : essais écartés, vraies alertes gardées", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  const marque = `ALERTE-${randomUUID().slice(0, 8)}`;
  const clients = { essaiSeul: "", reelSeul: "", mixte: "" };
  const sessions: string[] = [];
  const alertes: string[] = [];
  let offreId = "";
  let formationId = "";
  const maintenant = new Date();
  const dans = (jours: number) => new Date(maintenant.getTime() + jours * 86_400_000);

  async function session(clientId: string, numero: string, essai: boolean): Promise<void> {
    const s = await prisma.trainingSession.create({
      data: {
        numero,
        titreSession: "Session fictive",
        formationId,
        dateDebut: dans(30),
        dateFin: dans(31),
        modalite: "presentiel",
        montantHtCents: 100_000,
        nbParticipantsPrevus: 2,
        clientId,
        financementType: "opco",
        estTestInterne: essai,
      },
      select: { id: true },
    });
    sessions.push(s.id);
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    offreId = (
      await prisma.offreSite.create({
        data: {
          code: marque,
          titreFr: "Offre fictive",
          slug: marque.toLowerCase(),
          formatPedagogique: "collectif_1jour",
          publicViseFr: "Public",
          dureeHeuresMin: 7,
          dureeHeuresMax: 7,
          tarifType: "fixe",
          promessePrincipaleFr: "Promesse",
          anglePedagogiqueFr: "Angle",
        },
        select: { id: true },
      })
    ).id;
    formationId = (
      await prisma.formation.create({
        data: {
          numero: marque,
          titre: "Formation fictive",
          slug: marque.toLowerCase(),
          offreSiteId: offreId,
          dureeHeures: 7,
        },
        select: { id: true },
      })
    ).id;
    for (const cle of ["essaiSeul", "reelSeul", "mixte"] as const) {
      clients[cle] = (
        await prisma.client.create({
          data: { numero: `${marque}-${cle}`, raisonSociale: `Entreprise fictive ${cle}` },
          select: { id: true },
        })
      ).id;
    }
    await session(clients.essaiSeul, `${marque}-E1`, true);
    await session(clients.reelSeul, `${marque}-R1`, false);
    await session(clients.mixte, `${marque}-R2`, false);
    await session(clients.mixte, `${marque}-E2`, true);
  });

  afterAll(async () => {
    await prisma.alerteSysteme.deleteMany({ where: { id: { in: alertes } } });
    await prisma.trainingSession.deleteMany({ where: { id: { in: sessions } } });
    await prisma.client.deleteMany({ where: { id: { in: Object.values(clients) } } });
    await prisma.formation.deleteMany({ where: { id: formationId } });
    await prisma.offreSite.deleteMany({ where: { id: offreId } });
  });

  it("aucune alerte pour un essai ; les vraies restent, avec leurs seules sessions réelles", async () => {
    const regle = await import("@/server/qualiopi/alertes/regle-donnees-opco-incompletes");
    const lecture = await import("@/server/qualiopi/alertes/sessions-opco-a-venir");
    const nos = Object.values(clients);

    const avant = regle
      .candidatsDonneesOpcoIncompletes(
        await lecture.sessionsOpcoAVenir(maintenant, regle.HORIZON_DONNEES_OPCO_JOURS),
      )
      .filter((a) => nos.includes(a.cibleId ?? ""));
    const apres = (await regle.regleDonneesOpcoIncompletes(maintenant)).filter((a) =>
      nos.includes(a.cibleId ?? ""),
    );

    // Avant le filtre : le client qui n'a qu'un essai levait une alerte.
    expect(avant.map((a) => a.cibleId).sort()).toEqual([...nos].sort());
    // Après : lui seul disparaît.
    expect(apres.map((a) => a.cibleId).sort()).toEqual([clients.reelSeul, clients.mixte].sort());
    const mixte = apres.find((a) => a.cibleId === clients.mixte);
    expect(mixte?.message).toContain(`la session ${marque}-R2`);
    expect(mixte?.message).not.toContain(`${marque}-E2`);
  });

  it("la fermeture à la main enregistre son motif et garde les métadonnées", async () => {
    const { resoudreAlerte } = await import("@/server/qualiopi/alertes/alertes-service");
    const { motifFermeture } = await import("@/lib/alertes/motif-fermeture");
    const a = await prisma.alerteSysteme.create({
      data: {
        code: "donnees_opco_incompletes",
        niveau: "important",
        titre: "Fictive",
        message: "Fictive",
        cibleType: "Client",
        cibleId: clients.reelSeul,
        metadata: { garde: "oui" },
      },
    });
    alertes.push(a.id);

    const fermee = await resoudreAlerte(a.id);
    expect(fermee?.resolue).toBe(true);
    expect(fermee?.metadata).toMatchObject({ garde: "oui" });
    expect(motifFermeture(fermee!)).toBe("Fermée à la main.");

    // Un second clic (autre onglet) ne change ni la date ni le motif.
    const encore = await resoudreAlerte(a.id);
    expect(encore?.resolueAt).toEqual(fermee?.resolueAt);
  });
});
