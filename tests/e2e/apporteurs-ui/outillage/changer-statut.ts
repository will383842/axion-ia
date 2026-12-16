// Change le statut d'un apporteur FICTIF déjà semé (par `monde.ts apporteur`), pour que la campagne
// de tests voie une fiche dans CHACUN des cinq états : dossier en cours, à vérifier, signé, terminé,
// retiré du réseau. Données fictives en base LOCALE seulement : mêmes refus que `semer.ts`.
//
// Usage : tsx tests/e2e/apporteurs-ui/outillage/changer-statut.ts <id> <a_verifier|resilie|retire>
//   - a_verifier : statut « à vérifier » (dossier signé par l'apporteur, pas encore contresigné) ;
//   - resilie    : statut « terminé » ;
//   - retire     : une ligne de retrait du réseau, statut inchangé.
import { prisma } from "@/lib/prisma";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1") throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(cible.hostname))
  throw new Error("base non locale : refus");
if (!/(e2e|test|bac)/i.test(cible.pathname))
  throw new Error("nom de base hors bac à sable : refus");

const [id, etat] = [process.argv[2], process.argv[3]];
if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new Error("identifiant d'apporteur attendu");

if (etat === "a_verifier") {
  await prisma.apporteurReseau.update({
    where: { id },
    data: { statut: "a_verifier", signeParSocieteAt: null },
  });
} else if (etat === "resilie") {
  await prisma.apporteurReseau.update({ where: { id }, data: { statut: "resilie" } });
} else if (etat === "retire") {
  await prisma.apporteurReseauRetrait.upsert({
    where: { apporteurId: id },
    create: { apporteurId: id, motif: "Classement de test (bac à sable)" },
    update: { remisLe: null },
  });
} else {
  throw new Error("état attendu : a_verifier | resilie | retire");
}
process.stdout.write(`${JSON.stringify({ id, etat })}\n`);
await prisma.$disconnect();
