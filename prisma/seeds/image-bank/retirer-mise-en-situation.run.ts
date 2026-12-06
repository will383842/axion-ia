/**
 * Retire le préfixe « Mise en situation : » de la légende des 7 fiches historiques.
 *
 * Essai à blanc par défaut (aucune écriture). `--ecrire` applique. Idempotent.
 * Usage : `pnpm galerie:retirer-mise-en-situation [--ecrire]`
 *
 * Ne touche qu'aux 7 slugs listés dans la logique, et qu'au champ `caption` ; passe par
 * `imageBankService.upsertTranslation` (cache de la page purgé comme pour une édition normale).
 */
import {
  SLUGS_CONCERNES,
  analyserArguments,
  nettoyerErreur,
  retirerPrefixe,
  tronquer,
} from "./retirer-mise-en-situation.logic";

async function main(): Promise<number> {
  const opts = analyserArguments(process.argv.slice(2));
  const { prisma } = await import("../../../src/lib/prisma");
  const { imageBankService } =
    await import("../../../src/server/image-bank/services/image-bank.service");
  console.log(
    opts.ecrire
      ? "[mise-en-situation] MODE ÉCRITURE"
      : "[mise-en-situation] ESSAI À BLANC : rien n'est écrit (ajouter --ecrire pour appliquer)",
  );

  let echecs = 0;
  try {
    for (const slug of SLUGS_CONCERNES) {
      try {
        const lignes = await prisma.imageAsset.findMany({
          where: { slug },
          select: {
            id: true,
            translations: {
              select: { languageCode: true, title: true, slug: true, alt: true, caption: true },
            },
          },
        });
        const image = lignes[0];
        if (lignes.length !== 1 || !image) {
          console.log(`${slug} trouvée:non (${lignes.length} résultat) → signalée`);
          echecs++;
          continue;
        }
        for (const tr of image.translations) {
          const lang = tr.languageCode;
          const r = retirerPrefixe(tr.caption ?? "");
          if (r.etat === "inchangee") {
            console.log(`${slug} [${lang}] déjà sans préfixe : "${tronquer(tr.caption, 60)}"`);
            continue;
          }
          if (r.etat === "vide") {
            console.log(`${slug} [${lang}] légende vide après retrait → rien écrit, signalée`);
            echecs++;
            continue;
          }
          console.log(
            `${slug} [${lang}] avant="${tronquer(tr.caption, 60)}" après="${tronquer(r.legende, 60)}"`,
          );
          if (!opts.ecrire) continue;
          await imageBankService.upsertTranslation({
            imageId: image.id,
            languageCode: lang as "fr" | "en",
            title: tr.title,
            slug: tr.slug,
            alt: tr.alt ?? "",
            caption: r.legende,
          });
          const relue = await prisma.imageAssetTranslation.findUnique({
            where: { imageId_languageCode: { imageId: image.id, languageCode: lang } },
            select: { caption: true },
          });
          const ok = relue?.caption === r.legende;
          console.log(`   relu : "${tronquer(relue?.caption, 60)}" ${ok ? "OK" : "ÉCART"}`);
          if (!ok) echecs++;
        }
      } catch (err) {
        console.error(`${slug} ÉCHEC : ${nettoyerErreur(err)}`);
        echecs++;
      }
    }
  } finally {
    await prisma.$disconnect().catch(() => undefined);
  }
  console.log(`[mise-en-situation] terminé, ${echecs} échec(s)/signalement(s).`);
  return echecs > 0 ? 1 : 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`[mise-en-situation] FATAL ${nettoyerErreur(err)}`);
    process.exit(1);
  });
