// Simulations de BASE LOCALE pour les parcours e-mails (mêmes gardes que `apporteurs-ui/outillage/semer.ts`) :
//   rebond-dur '{"email":"…"}'   → une ligne de journal « rebond dur » : l'adresse est « en erreur » (rien ne part)
//   opposition '{"email":"…"}'   → une opposition enregistrée (lien de désinscription cliqué)
//   telephone '{"id":"…"}'     → pose un téléphone fictif sur un apporteur semé
//   lire-telephone '{"email":"…"}' → rend le téléphone enregistré (clair)
//   effacement '{"email":"…"}'   → une demande d'effacement (la personne est mise à l'écart)
// Aucun e-mail n'est envoyé ; aucune base non locale n'est acceptée.
import { prisma } from "@/lib/prisma";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1") throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(cible.hostname))
  throw new Error("base non locale : refus");
if (!/(e2e|test|bac)/i.test(cible.pathname))
  throw new Error("nom de base hors bac à sable : refus");

const [commande, brut] = [process.argv[2], process.argv[3] ?? "{}"];
const a = JSON.parse(brut) as Record<string, string>;
const email = String(a["email"] ?? "");

switch (commande) {
  case "rebond-dur":
    await prisma.emailLog.create({
      data: {
        template: "apporteur-lien-espace",
        recipient: email,
        status: "bounced",
        bounceType: "hard",
        bounceReason: "550 5.1.1 boîte inexistante (simulation de test)",
        bouncedAt: new Date(),
      },
    });
    break;
  case "opposition":
    await prisma.emailOpposition.create({
      data: { emailHash: hashEmailForLookup(email)!, template: "apporteur-lien-espace" },
    });
    break;
  case "effacement":
    await prisma.emailOpposition.create({
      data: {
        emailHash: hashEmailForLookup(email)!,
        source: "effacement",
        effacementDemandeLe: new Date(),
      },
    });
    break;
  case "telephone":
    // Un apporteur semé n'a pas de téléphone : la demande de changement de compte la refuse (« sans-telephone »).
    await prisma.apporteurReseau.update({
      where: { id: String(a["id"]) },
      data: { telephone: encryptPii("0612345678")! },
    });
    break;
  case "lire-telephone": {
    // Lecture seule : le téléphone EN CLAIR (base locale), pour vérifier ce que l'écran a réellement enregistré.
    const a = await prisma.apporteurReseau.findFirst({
      where: { emailHash: hashEmailForLookup(email)! },
      select: { telephone: true },
    });
    process.stdout.write(
      `${JSON.stringify({ ok: true, telephone: decryptPii(a?.telephone ?? null) })}\n`,
    );
    await prisma.$disconnect();
    process.exit(0);
    break;
  }
  default:
    throw new Error(`commande inconnue : ${commande}`);
}
process.stdout.write(`${JSON.stringify({ ok: true })}\n`);
await prisma.$disconnect();
process.exit(0);
