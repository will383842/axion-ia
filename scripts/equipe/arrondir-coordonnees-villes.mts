/**
 * Rattrapage G7 : ramène les coordonnées des fiches d'apporteurs déjà enregistrées à la règle
 * « ville seulement » (centre de la commune si « Afficher ma ville », sinon centre du département),
 * arrondi à 2 décimales. Ne touche ni photo ni texte : seules `latitude` et `longitude` sont écrites.
 *
 *   pnpm tsx scripts/equipe/arrondir-coordonnees-villes.mts              # essai à blanc (défaut)
 *   pnpm tsx scripts/equipe/arrondir-coordonnees-villes.mts --appliquer  # écrit en base
 *
 * Idempotent. Le compte-rendu ne porte aucune donnée personnelle (que des nombres).
 * Env requis : DATABASE_URL.
 */
import { PrismaClient } from "../../prisma/generated/client";
import { arrondirCoordonnees } from "../../src/lib/equipe/arrondir-coordonnees";

const appliquer = process.argv.includes("--appliquer");
const prisma = new PrismaClient();

async function main(): Promise<void> {
  const fiches = await prisma.teamMember.findMany({
    where: { category: "apporteur", citySlug: { not: null }, erasureRequestedAt: null },
    select: { id: true, citySlug: true, afficherVille: true, latitude: true, longitude: true },
  });
  const villes = await prisma.city.findMany({
    where: { slug: { in: [...new Set(fiches.map((f) => f.citySlug!))] } },
    select: { slug: true, departmentCode: true, latitude: true, longitude: true },
  });
  const parSlug = new Map(villes.map((v) => [v.slug, v]));
  const codes = [...new Set(villes.map((v) => v.departmentCode))];
  const villesDep = await prisma.city.findMany({
    where: { departmentCode: { in: codes } },
    select: { departmentCode: true, latitude: true, longitude: true },
  });
  const centres = new Map<string, { latitude: number; longitude: number }>();
  for (const code of codes) {
    const l = villesDep.filter((v) => v.departmentCode === code);
    if (l.length === 0) continue;
    centres.set(code, {
      latitude: l.reduce((s, v) => s + v.latitude, 0) / l.length,
      longitude: l.reduce((s, v) => s + v.longitude, 0) / l.length,
    });
  }

  let aChanger = 0;
  let inconnues = 0;
  let dejaBon = 0;
  for (const f of fiches) {
    const ville = parSlug.get(f.citySlug!) ?? null;
    if (!ville) {
      inconnues += 1;
      continue;
    }
    const r = arrondirCoordonnees({
      actuel: { latitude: f.latitude, longitude: f.longitude },
      afficherVille: f.afficherVille,
      ville,
      departement: centres.get(ville.departmentCode) ?? null,
    });
    if (!r.changer) {
      dejaBon += 1;
      continue;
    }
    aChanger += 1;
    if (appliquer) {
      await prisma.teamMember.update({
        where: { id: f.id },
        data: { latitude: r.latitude, longitude: r.longitude },
      });
    }
  }
  console.log(
    `[arrondir-coordonnees] ${appliquer ? "APPLIQUÉ" : "ESSAI À BLANC (rien modifié)"} : ` +
      `${fiches.length} fiche(s) avec ville, ${aChanger} ${appliquer ? "modifiée(s)" : "à modifier"}, ` +
      `${dejaBon} déjà arrondie(s), ${inconnues} ville(s) inconnue(s) laissée(s) inchangée(s).`,
  );
  if (!appliquer && aChanger > 0) console.log("Relancer avec --appliquer pour écrire.");
}

main()
  .catch((e) => {
    console.error("[arrondir-coordonnees] échec :", e instanceof Error ? e.message : "erreur");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
