/**
 * Rattrapage : écrit les variantes manquantes des photos déjà en ligne, sous le MÊME jeton.
 * N'écrit rien en base. Essai à blanc par défaut (liste seulement) ; `--appliquer` pour écrire.
 *
 *   NODE_OPTIONS=--conditions=react-server pnpm tsx scripts/equipe/regenerer-variantes-photo.ts
 *   NODE_OPTIONS=--conditions=react-server pnpm tsx scripts/equipe/regenerer-variantes-photo.ts --appliquer
 *
 * (`photo-collaborateur` porte `server-only` : la condition `react-server` le laisse passer hors Next.)
 */
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { prisma } from "@/lib/prisma";
import { racinePublique, traiterPhoto } from "@/server/equipe/photo-collaborateur";
import { jetonDeUrl } from "@/server/equipe/photo-variantes";

async function existe(chemin: string): Promise<boolean> {
  try {
    await access(chemin);
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const appliquer = process.argv.includes("--appliquer");
  const pub = racinePublique();
  const membres = await prisma.teamMember.findMany({
    where: { photoKind: "reelle", photoStoragePath: { not: null } },
    select: { id: true, photoStoragePath: true, photoUrl256: true, photoUrl1024: true },
  });
  let aFaire = 0;
  let ecrits = 0;
  for (const m of membres) {
    const jeton = jetonDeUrl(m.photoUrl256) ?? jetonDeUrl(m.photoUrl1024);
    if (!jeton || !m.photoStoragePath) continue;
    let octets: Buffer;
    try {
      octets = await readFile(m.photoStoragePath);
    } catch {
      console.error(`[variantes] original illisible pour la fiche ${m.id}`);
      continue;
    }
    const t = await traiterPhoto(octets);
    if (!t.ok) {
      console.error(`[variantes] fiche ${m.id} : ${t.erreur}`);
      continue;
    }
    const manquantes: Array<{ chemin: string; octets: Buffer }> = [];
    for (const v of t.variantes) {
      const chemin = join(pub, v.nom(jeton));
      if (!(await existe(chemin))) manquantes.push({ chemin, octets: v.octets });
    }
    if (manquantes.length === 0) continue;
    aFaire += manquantes.length;
    console.log(`[variantes] fiche ${m.id} : ${manquantes.length} fichier(s) manquant(s)`);
    if (!appliquer) continue;
    await mkdir(pub, { recursive: true });
    for (const f of manquantes) {
      await writeFile(f.chemin, f.octets);
      ecrits++;
    }
  }
  console.log(
    appliquer
      ? `[variantes] ${ecrits} fichier(s) écrit(s).`
      : `[variantes] essai à blanc : ${aFaire} fichier(s) à écrire. Relancer avec --appliquer.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
