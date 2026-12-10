// « Monde » de la photo pour le retrait console (DS-25) : pose directement en base LOCALE et sur le disque de test l'état dont un parcours a
// besoin (photo en place, photo masquée par la console, 3 changements du jour, interrupteur du circuit). Données 100 %
// fictives : l'image est un aplat fabriqué ici. Usage : tsx tests/e2e/apporteurs-ui/outillage/photo-console.ts <commande> '<json>'.
// Mêmes refus que `monde.ts` (APPORTEUR_BAC_A_SABLE=1, base locale, nom de base de test). Aucun nom ni e-mail en sortie.
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";

import { prisma } from "@/lib/prisma";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1") throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(cible.hostname))
  throw new Error("base non locale : refus");
if (!/(e2e|test|bac)/i.test(cible.pathname))
  throw new Error("nom de base hors bac à sable : refus");

const [commande, brut] = [process.argv[2], process.argv[3] ?? "{}"];
const a = JSON.parse(brut) as Record<string, unknown>;
const racine = resolve(process.env["TEAM_PHOTO_PUBLIC_PATH"] ?? "/tmp/e2e-equipe-photos/public");
const prive = resolve(process.env["TEAM_PHOTO_PRIVATE_PATH"] ?? "/tmp/e2e-equipe-photos/prive");

async function fiche(apporteurId: string) {
  const f = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: apporteurId },
    select: { id: true, slug: true },
  });
  if (!f) throw new Error("fiche absente (créer l'apporteur avec pagePubliee)");
  return f;
}

async function ecrireImage(jeton: string, couleur: string): Promise<void> {
  mkdirSync(racine, { recursive: true });
  for (const [taille, nom] of [
    [256, `${jeton}-256.webp`],
    [1024, `${jeton}-1024.webp`],
  ] as const) {
    const octets = await sharp({
      create: { width: taille, height: taille, channels: 3, background: couleur },
    })
      .webp()
      .toBuffer();
    writeFileSync(join(racine, nom), octets);
  }
}

async function main(): Promise<void> {
  let sortie: unknown = { ok: true };
  switch (commande) {
    case "poser": {
      // Photo EN PLACE (validée, publiée) ; `precedente: true` ajoute une photo plus ancienne, gardée.
      const f = await fiche(String(a["apporteurId"]));
      const jeton = randomBytes(16).toString("hex");
      await ecrireImage(jeton, "#b23f16");
      const maintenant = new Date();
      if (a["precedente"] === true) {
        const jetonP = randomBytes(16).toString("hex");
        await ecrireImage(jetonP, "#2a2520");
        // Comme la vraie : une photo remplacée garde son ORIGINAL privé (la remise régénère les variantes depuis lui).
        const dossierPrive = join(prive, jetonP);
        mkdirSync(dossierPrive, { recursive: true });
        const original = join(dossierPrive, "original.jpg");
        writeFileSync(
          original,
          await sharp({
            create: {
              width: 800,
              height: 800,
              channels: 3,
              background: "#2a2520",
              noise: { type: "gaussian", mean: 128, sigma: 60 },
            },
          })
            .jpeg({ quality: 92 })
            .toBuffer(),
        );
        await prisma.teamMemberPhoto.create({
          data: {
            memberId: f.id,
            apporteurId: String(a["apporteurId"]),
            etat: "precedente",
            origine: "espace",
            jeton: jetonP,
            originalPath: original,
            examenVerdict: "ok",
            publieeAt: new Date(maintenant.getTime() - 7_200_000),
            remplaceeAt: new Date(maintenant.getTime() - 3_600_000),
            creeAt: new Date(maintenant.getTime() - 7_200_000),
          },
        });
      }
      await prisma.teamMemberPhoto.create({
        data: {
          memberId: f.id,
          apporteurId: String(a["apporteurId"]),
          etat: "publiee",
          origine: "espace",
          jeton,
          examenVerdict: "ok",
          publieeAt: maintenant,
          creeAt: maintenant,
        },
      });
      await prisma.teamMember.update({
        where: { id: f.id },
        data: {
          photoKind: "reelle",
          photoUrl256: `/api/equipe/photo/${jeton}/256`,
          photoUrl1024: `/api/equipe/photo/${jeton}/1024`,
          photoEtat: "validee",
          photoValideeAt: maintenant,
          photoConsentAt: maintenant,
          photoAlt: "Photo de Camille",
        },
      });
      sortie = { ok: true, jeton, slug: f.slug };
      break;
    }
    case "etat": {
      const f = await fiche(String(a["apporteurId"]));
      const m = await prisma.teamMember.findUnique({
        where: { id: f.id },
        select: { photoKind: true, photoEtat: true, photoUrl256: true },
      });
      const lignes = await prisma.teamMemberPhoto.findMany({
        where: { memberId: f.id },
        orderBy: { creeAt: "asc" },
        select: { id: true, etat: true, retraitOrigine: true, retraitMotif: true, jeton: true },
      });
      sortie = { slug: f.slug, ...m, lignes };
      break;
    }
    default:
      throw new Error(`commande inconnue : ${commande}`);
  }
  process.stdout.write(`${JSON.stringify(sortie)}\n`);
  await prisma.$disconnect();
}
await main();
process.exit(0);
