/**
 * Pose les textes du manifeste, publie (FR) et vérifie les 7 photos du fondateur.
 *
 * Essai à blanc par défaut (aucune écriture). `--ecrire` applique.
 * Usage : `pnpm photos-fondateur:publier [--ecrire] [--verifier-http <urlBase>]`
 *         ou `node_modules/.bin/tsx prisma/seeds/image-bank/publier-photos-fondateur.run.ts …`
 *
 * La barrière `seoScore ≥ 80` est dans l'action console, pas dans le service : elle est ici
 * contournée volontairement. Ne touche à aucune page ni à aucune autre image.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  LICENCE_ATTENDUE,
  analyserArguments,
  analyserPage,
  nettoyerErreur,
  slugCanonique,
  tronquer,
  validerManifeste,
  type PhotoManifeste,
} from "./publier-photos-fondateur.logic";

async function main(): Promise<number> {
  const opts = analyserArguments(process.argv.slice(2));
  const manifeste = JSON.parse(
    readFileSync(join(__dirname, "manifeste-photos-fondateur.json"), "utf8"),
  ) as {
    photos: PhotoManifeste[];
  };
  const problemes = validerManifeste(manifeste);
  if (problemes.length > 0) {
    for (const p of problemes) console.error(`[photos-fondateur] manifeste refusé : ${p}`);
    return 1;
  }

  const { prisma } = await import("../../../src/lib/prisma");
  const { imageBankService } =
    await import("../../../src/server/image-bank/services/image-bank.service");
  console.log(
    opts.ecrire
      ? "[photos-fondateur] MODE ÉCRITURE (la barrière seoScore ≥ 80 de l'action console est contournée volontairement)"
      : "[photos-fondateur] ESSAI À BLANC : rien n'est écrit (ajouter --ecrire pour appliquer)",
  );

  let echecs = 0;
  const publiees: string[] = [];
  try {
    for (const photo of manifeste.photos) {
      const slug = slugCanonique(photo.titre);
      try {
        const lignes = await prisma.imageAsset.findMany({
          where: { slug },
          select: {
            id: true,
            licenseType: true,
            translations: {
              select: {
                languageCode: true,
                title: true,
                slug: true,
                alt: true,
                caption: true,
                isPublished: true,
              },
            },
          },
        });
        const image = lignes[0];
        if (lignes.length !== 1 || !image) {
          console.log(
            `#${photo.numero} ${slug} trouvée:non (${lignes.length} résultat) → signalée, rien créé`,
          );
          echecs++;
          continue;
        }
        const fr = image.translations.find((t) => t.languageCode === "fr");
        const en = image.translations.find((t) => t.languageCode === "en");
        const dejaPubliee = fr?.isPublished === true;
        const conforme = image.licenseType === LICENCE_ATTENDUE;
        const action = !conforme
          ? "REFUS (licence)"
          : `textes FR${photo.alt_en && en ? "+EN" : ""}${dejaPubliee ? "" : " + publier"}`;
        console.log(
          `#${photo.numero} ${slug} trouvée:oui licence:${image.licenseType} publiée:${dejaPubliee ? "oui" : "non"}` +
            ` | actuel alt="${tronquer(fr?.alt)}" lég="${tronquer(fr?.caption)}" titre="${tronquer(fr?.title)}"` +
            ` | manifeste alt="${tronquer(photo.alt_fr)}" lég="${tronquer(photo.legende_fr)}" | ${action}`,
        );
        if (!conforme) {
          echecs++;
          continue;
        }
        if (!opts.ecrire) continue;

        // 7. textes du manifeste (FR ; EN seulement si une ligne EN existe déjà : jamais créée ici)
        await imageBankService.upsertTranslation({
          imageId: image.id,
          languageCode: "fr",
          title: photo.titre,
          slug: fr?.slug ?? slug,
          alt: photo.alt_fr,
          caption: photo.legende_fr,
        });
        if (photo.alt_en && en) {
          await imageBankService.upsertTranslation({
            imageId: image.id,
            languageCode: "en",
            title: en.title,
            slug: en.slug,
            alt: photo.alt_en,
            ...(photo.legende_en ? { caption: photo.legende_en } : {}),
          });
        }
        // 8. publication FR si pas déjà faite
        if (!dejaPubliee) await imageBankService.publish(image.id, "fr");
        // 9. relecture
        const apres = await prisma.imageAsset.findUnique({
          where: { id: image.id },
          select: {
            slug: true,
            licenseType: true,
            translations: {
              where: { languageCode: "fr" },
              select: { isPublished: true, alt: true, slug: true },
            },
          },
        });
        const t = apres?.translations[0];
        const ok = t?.isPublished === true && t.alt === photo.alt_fr;
        console.log(
          `   relu : slug=${apres?.slug} publiée=${t?.isPublished ? "oui" : "non"} licence=${apres?.licenseType} alt="${tronquer(t?.alt, 60)}" ${ok ? "OK" : "ÉCART"}`,
        );
        if (!ok) echecs++;
        else publiees.push(t.slug);
      } catch (err) {
        console.error(`#${photo.numero} ${slug} ÉCHEC : ${nettoyerErreur(err)}`);
        echecs++;
      }
    }

    if (opts.verifierHttp) {
      for (const photo of manifeste.photos) {
        const slug = slugCanonique(photo.titre);
        try {
          const rep = await fetch(`${opts.verifierHttp}/fr/galerie/${slug}`);
          const r = analyserPage(rep.status, await rep.text());
          console.log(`http #${photo.numero} ${slug} ${r.ok ? "oui" : "non"} (${r.detail})`);
          if (!r.ok) echecs++;
        } catch (err) {
          console.error(`http #${photo.numero} ÉCHEC : ${nettoyerErreur(err)}`);
          echecs++;
        }
      }
    }
  } finally {
    await prisma.$disconnect().catch(() => undefined);
  }
  console.log(`[photos-fondateur] terminé, ${echecs} échec(s)/signalement(s).`);
  return echecs > 0 ? 1 : 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`[photos-fondateur] FATAL ${nettoyerErreur(err)}`);
    process.exit(1);
  });
