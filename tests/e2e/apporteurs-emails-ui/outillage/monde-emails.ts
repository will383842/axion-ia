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
  case "reculer-avenant": {
    // Horloge simulée : l'avenant a été proposé il y a `jours` jours (la relance n'est possible qu'à J+14).
    const jours = Number(a["jours"] ?? 15);
    const ap = await prisma.apporteurReseau.findFirstOrThrow({
      where: { emailHash: hashEmailForLookup(email)! },
      select: { id: true },
    });
    const av = await prisma.apporteurAvenant.findFirstOrThrow({
      where: { apporteurId: ap.id },
      orderBy: { proposeAt: "desc" },
    });
    await prisma.apporteurAvenant.update({
      where: { id: av.id },
      data: { proposeAt: new Date(av.proposeAt.getTime() - jours * 86_400_000) },
    });
    process.stdout.write(`${JSON.stringify({ ok: true })}\n`);
    await prisma.$disconnect();
    process.exit(0);
    break;
  }
  case "marqueur-registre": {
    // Le registre a été muet quand l'apporteur a saisi son SIREN : le marqueur est posé comme le fait l'étape 2.
    const ap = await prisma.apporteurReseau.findFirstOrThrow({
      where: { emailHash: hashEmailForLookup(email)! },
      select: { id: true, declarations: true },
    });
    const d = { ...((ap.declarations as Record<string, string> | null) ?? {}) };
    d["_registre_indisponible"] = new Date().toISOString();
    d["_registre_raison"] = "indisponible";
    await prisma.apporteurReseau.update({ where: { id: ap.id }, data: { declarations: d } });
    process.stdout.write(`${JSON.stringify({ ok: true })}\n`);
    await prisma.$disconnect();
    process.exit(0);
    break;
  }
  case "vigilance-demande": {
    const ap = await prisma.apporteurReseau.findFirstOrThrow({
      where: { emailHash: hashEmailForLookup(email)! },
      select: { id: true },
    });
    const { demanderVigilance } = await import("@/features/apporteurs-reseau/commissions");
    const r = await demanderVigilance(ap.id, "premiere");
    process.stdout.write(`${JSON.stringify({ ok: true, r })}\n`);
    await prisma.$disconnect();
    process.exit(0);
    break;
  }
  case "vieillir-emails": {
    // Horloge simulée : tous les e-mails journalisés de cet apporteur datent d'il y a `jours` jours.
    const jours = Number(a["jours"] ?? 16);
    const ap = await prisma.apporteurReseau.findFirstOrThrow({
      where: { emailHash: hashEmailForLookup(email)! },
      select: { id: true },
    });
    const logs = await prisma.emailLog.findMany({
      where: { entityId: ap.id },
      select: { id: true, createdAt: true, sentAt: true },
    });
    for (const l of logs)
      await prisma.emailLog.update({
        where: { id: l.id },
        data: {
          createdAt: new Date(l.createdAt.getTime() - jours * 86_400_000),
          ...(l.sentAt ? { sentAt: new Date(l.sentAt.getTime() - jours * 86_400_000) } : {}),
        },
      });
    process.stdout.write(`${JSON.stringify({ ok: true, n: logs.length })}\n`);
    await prisma.$disconnect();
    process.exit(0);
    break;
  }
  case "commission-en-attente": {
    // État simulé : la commission (≥ 5 000 €) attend les pièces de vigilance (les montants de grille réels ne
    // dépassent pas le seuil avec une seule commande).
    const ap = await prisma.apporteurReseau.findFirstOrThrow({
      where: { emailHash: hashEmailForLookup(email)! },
      select: { id: true },
    });
    const n = await prisma.commissionApporteur.updateMany({
      where: { apporteurId: ap.id },
      data: {
        statut: "en_attente_vigilance",
        montantCents: 600_000,
        autofactureNumero: null,
        autofactureEmiseAt: null,
      },
    });
    process.stdout.write(`${JSON.stringify({ ok: true, n })}\n`);
    await prisma.$disconnect();
    process.exit(0);
    break;
  }
  case "kbis-passage": {
    const { passerKbisAuto } = await import("@/features/apporteurs-reseau/kbis-auto");
    const bilan = await passerKbisAuto(new Date(Date.now() + Number(a["jours"] ?? 0) * 86_400_000));
    process.stdout.write(`${JSON.stringify({ ok: true, bilan })}\n`);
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
