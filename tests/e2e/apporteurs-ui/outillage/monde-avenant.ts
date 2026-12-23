// Monde du parcours 29 (avenant n° 2, contrat 2.11), bac à sable LOCAL, données fictives.
// Pose la version de contrat signée d'un apporteur déjà semé (`semer`) et relit ses lignes d'avenant. Aucun
// interrupteur n'est touché ; les écrans sont toujours pilotés par le navigateur.
//
// Usage : tsx tests/e2e/apporteurs-ui/outillage/monde-avenant.ts <commande> '<json>'   (sortie : une ligne JSON)
// Garde : mêmes refus que `semer.ts` (APPORTEUR_BAC_A_SABLE=1, base locale, nom de base de test).
import { prisma } from "@/lib/prisma";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1") throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(cible.hostname))
  throw new Error("base non locale : refus");
if (!/(e2e|test|bac)/i.test(cible.pathname))
  throw new Error("nom de base hors bac à sable : refus");

const [commande, brut] = [process.argv[2], process.argv[3] ?? "{}"];
const a = JSON.parse(brut) as { apporteurId: string; version?: string };

async function version(): Promise<unknown> {
  const ap = await prisma.apporteurReseau.findUniqueOrThrow({
    where: { id: a.apporteurId },
    select: { signatureApporteur: true },
  });
  const signature = (ap.signatureApporteur ?? {}) as Record<string, unknown>;
  await prisma.apporteurReseau.update({
    where: { id: a.apporteurId },
    data: { signatureApporteur: { ...signature, version: a.version ?? "2.9" } },
  });
  return { ok: true };
}

/** Les lignes d'avenant de l'apporteur, de la plus récente à la plus ancienne (sans donnée personnelle). */
async function lire(): Promise<unknown> {
  const lignes = await prisma.apporteurAvenant.findMany({
    where: { apporteurId: a.apporteurId },
    orderBy: { numero: "desc" },
    select: {
      numero: true,
      statut: true,
      versionDepart: true,
      versionCible: true,
      preuve: true,
      accepteAt: true,
    },
  });
  return lignes.map((l) => ({ ...l, accepteAt: l.accepteAt?.toISOString() ?? null }));
}

const commandes: Record<string, () => Promise<unknown>> = { version, lire };
const f = commande ? commandes[commande] : undefined;
if (!f) throw new Error(`commande inconnue : ${commande ?? "(aucune)"}`);
process.stdout.write(`${JSON.stringify(await f())}\n`);
await prisma.$disconnect();
