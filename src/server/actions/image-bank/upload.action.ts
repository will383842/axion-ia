"use server";

// Template : src/server/actions/image-bank/upload.action.ts
//
// Server Action — upload image admin (multipart FormData) + Sharp pipeline + DB insert
// + enqueue enrich worker BullMQ.
//
// Doctrine Axion-IA :
//   - "use server" en tête (Server Action)
//   - Zod aux frontières (FormData → typed input)
//   - Role check via `auth()` NextAuth v5 + redirect 403 si non-admin
//   - `prisma` depuis `@/lib/prisma`
//   - Returns serializable `{ success, error? }` pour client useFormState
//   - revalidateTag pour invalidation cache Next 16

import { redirect } from "next/navigation";
import { revalidateTag } from "next/cache";
import { z } from "zod";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { imageImportService } from "@/server/image-bank/services/image-import.service";
import { imageBankService } from "@/server/image-bank/services/image-bank.service";
import { enqueueImageBankEnrich } from "@/server/queue/queues";
import { slugify } from "@/lib/slug";
import { messageZod } from "@/lib/formulaire/message-zod";
import { SITE_URL } from "@/lib/site-url";
import { DEFAULT_LICENSE_URL } from "@/server/image-bank/constants";
import {
  resolveCreditHolder,
  resolveCreditLine,
} from "@/server/image-bank/services/image-seo.service";
import { pageUrlFor } from "@/server/image-bank/utils/paths";
import { copyrightNoticeBanque, xmpBanque, xmpSansLicence } from "@/server/image-bank/xmp-banque";
import {
  champsLicenceImport,
  LICENCE_TOUS_DROITS_RESERVES,
  estSansLicenceAnnoncee,
  estSousDroitsReserves,
  libelleDroitsReserves,
  licenceAffichee,
  mentionDroitsReserves,
} from "@/server/image-bank/droits-reserves";
import { photoDuFondateurAuDepot } from "@/content/galerie/photos-fondateur";

// Dossiers sources Axion-IA → module DB auto-détecté
const SOURCE_FOLDERS = [
  "Audit",
  "Formations & Interventions",
  "Automatisations et implémentations",
  "Dirigeant 1 TO 1",
  "Membre d'équipe 1 TO 1",
  "Logos",
  "Graphiques et courbes",
  "Tous types de propositions",
  "Villes",
] as const;

type SourceFolder = (typeof SOURCE_FOLDERS)[number];

const FOLDER_MODULE_MAP: Record<SourceFolder, string> = {
  Audit: "audit",
  "Formations & Interventions": "interventions_formations",
  "Automatisations et implémentations": "implementations",
  "Dirigeant 1 TO 1": "un-a-un",
  "Membre d'équipe 1 TO 1": "un-a-un",
  Logos: "logo",
  "Graphiques et courbes": "graphique",
  "Tous types de propositions": "proposition",
  Villes: "ville",
};

const UploadSchema = z.object({
  file: z.instanceof(File, { message: "Fichier requis" }),
  categoryId: z.string().uuid().optional(),
  title: z.string().min(3).max(255),
  alt: z.string().min(30).max(125).optional(),
  caption: z.string().max(500).optional(),
  description: z.string().max(2000).optional(),
  keywordsPrimary: z.string().max(255).optional(),
  source_folder: z.enum(SOURCE_FOLDERS).optional(),
  target_city: z.string().max(80).optional(),
  sourceType: z.enum(["local", "upload", "ai_generated"]).default("upload"),
  // Facultatifs : sans eux, l'import reste CC BY 4.0, crédité « Axion IA SAS » (inchangé).
  licenseType: z.enum(["cc-by-4.0", LICENCE_TOUS_DROITS_RESERVES]).optional(),
  copyrightHolder: z.string().max(255).optional(),
  photographerName: z.string().max(255).optional(),
});

/** Libellés du formulaire de dépôt (ceux de l'écran). */
const LIBELLES = {
  file: "Fichier",
  title: "Titre",
  alt: "Texte alternatif",
  caption: "Légende",
  description: "Description",
  source_folder: "Dossier source",
  target_city: "Ville cible",
  licenseType: "Licence",
  photographerName: "Crédit : auteur",
};

function refusParChamp(error: z.ZodError, saisie: Record<string, unknown>) {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const champ = String(issue.path[0]);
    // Laissé vide : on dit « obligatoire », pas seulement la longueur.
    fieldErrors[champ] ??= [
      champ === "file" && saisie.file === undefined
        ? "Fichier requis."
        : champ === "alt" && saisie.alt === ""
          ? "Texte alternatif : ce champ est obligatoire (30 à 125 caractères)."
          : messageZod(new z.ZodError([issue]), LIBELLES),
    ];
  }
  return fieldErrors;
}

export type UploadActionResult =
  | { success: true; imageId: string; seoScore: number }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> };

export async function uploadImageAction(formData: FormData): Promise<UploadActionResult> {
  // 1) Role check
  const session = await auth();
  if (
    !session?.user?.role ||
    (session.user.role !== "admin" && session.user.role !== "super_admin")
  ) {
    redirect("/api/auth/signin?error=Unauthorized");
  }

  // 2) Validate Zod
  const raw = Object.fromEntries(formData.entries());
  // Un formulaire sans fichier envoie un fichier vide et sans nom : c'est un fichier absent.
  if (raw.file instanceof File && !raw.file.name && raw.file.size === 0) delete raw.file;
  const parsed = UploadSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: "Image non enregistrée. Corrigez le champ indiqué.",
      fieldErrors: refusParChamp(parsed.error, raw),
    };
  }

  const { file, ...meta } = parsed.data;

  // Résolution module depuis le dossier source
  const resolvedModule = meta.source_folder ? FOLDER_MODULE_MAP[meta.source_folder] : undefined;

  try {
    // 3) Sharp pipeline (variants + LQIP)
    const buffer = Buffer.from(await file.arrayBuffer());
    // L7 — crédit et licence écrits DANS chaque variante servie, une seule fois, à l'import.
    // Mêmes valeurs que le JSON-LD de la fiche (`creditText`, `copyrightNotice`, `license`) ;
    // l'année est celle de la création, donc celle de `copyrightYear` (publishedAt ?? createdAt).
    const slugFiche = slugifyAscii(meta.title);
    // Une photo du fondateur (nom du titre) n'est jamais CC BY, quel que soit le choix : le
    // formulaire propose « CC BY 4.0 » par défaut.
    const licenceChoisie = photoDuFondateurAuDepot(slugFiche)
      ? LICENCE_TOUS_DROITS_RESERVES
      : meta.licenseType;
    // Un logo (dossier « Logos ») est toujours réservé, même sans choix de licence.
    const licence = photoDuFondateurAuDepot(slugFiche)
      ? LICENCE_TOUS_DROITS_RESERVES
      : licenceAffichee({
          slug: slugFiche,
          module: resolvedModule ?? null,
          licenseType: licenceChoisie ?? null,
        });
    const droitsReserves = estSousDroitsReserves({ licenseType: licence });
    const titulaire = resolveCreditHolder(meta.copyrightHolder);
    const imported = await imageImportService.importImage({
      buffer,
      mimetype: file.type,
      originalFilename: file.name,
      // Image faite par IA : aucune licence dans le fichier.
      xmp: estSansLicenceAnnoncee({ licenseType: licence })
        ? xmpSansLicence({
            creditText: resolveCreditLine(meta.copyrightHolder),
            ficheUrl: pageUrlFor(SITE_URL, "fr", slugFiche),
            createur: meta.photographerName ?? titulaire,
          })
        : xmpBanque({
            creditText: resolveCreditLine(meta.copyrightHolder),
            titulaire,
            copyrightNotice: droitsReserves
              ? mentionDroitsReserves(titulaire, new Date().getFullYear(), "fr", licence)
              : copyrightNoticeBanque(titulaire, new Date().getFullYear()),
            ...(droitsReserves
              ? { droitsReserves: true, conditions: libelleDroitsReserves(licence, "fr") }
              : { licenseUrl: DEFAULT_LICENSE_URL }),
            ficheUrl: pageUrlFor(SITE_URL, "fr", slugFiche),
            createur: meta.photographerName ?? titulaire,
          }),
    });

    // 4) Dedup check via fileHash
    const existing = await prisma.imageAsset.findFirst({
      where: { fileHash: imported.fileHash, deletedAt: null },
      include: { translations: true },
    });
    if (existing) {
      return { success: true, imageId: existing.id, seoScore: existing.seoScore };
    }

    // 5) DB insert (transaction)
    const isLogo = resolvedModule === "logo";
    const created = await imageBankService.create(
      {
        // 🔴 GEO-094 — l'id de la ligne DOIT être le nom du dossier de stockage.
        // Le pipeline a écrit dans `<base>/<imported.uuid>/`, et tous les
        // consommateurs publics reconstruisent `{CDN}/image-bank/{image.id}/…`.
        // Sans cette ligne, Prisma générait un id sans rapport et la fiche
        // pointait un dossier inexistant : les images téléversées depuis la
        // console ne s'affichaient ni ne se téléchargeaient en production.
        id: imported.uuid,
        filePath: imported.filePath,
        thumbnailPath: imported.thumbnailPath,
        ...(imported.avifPath ? { avifPath: imported.avifPath } : {}),
        lqipDataUri: imported.lqipDataUri,
        fileFormat: imported.fileFormat,
        fileSize: imported.fileSize,
        width: imported.width,
        height: imported.height,
        orientation: imported.orientation,
        aspectRatio: imported.aspectRatio,
        srcset: imported.srcset,
        fileHash: imported.fileHash,
        slug: slugifyAscii(meta.title),
        ...(meta.keywordsPrimary ? { keywordsPrimary: meta.keywordsPrimary } : {}),
        ...champsLicenceImport({ ...meta, licenseType: licenceChoisie }),
        sourceType: isLogo ? "local" : meta.sourceType,
        isAiGenerated: meta.sourceType === "ai_generated",
        ...(meta.categoryId ? { categoryId: meta.categoryId } : {}),
        ...(resolvedModule ? { module: resolvedModule } : {}),
        ...(meta.source_folder === "Dirigeant 1 TO 1" ? { targetPersona: "dirigeant" } : {}),
        ...(meta.source_folder === "Membre d'équipe 1 TO 1" ? { targetPersona: "equipe" } : {}),
        ...(meta.target_city
          ? { targetCity: meta.target_city, geoPlacename: meta.target_city, geoRegion: "FR" }
          : {}),
      },
      {
        languageCode: "fr",
        title: meta.title,
        slug: slugifyAscii(meta.title),
        // alt vide si non fourni — Claude Vision le génère via enrich worker
        alt: meta.alt ?? "",
        ...(meta.caption ? { caption: meta.caption } : {}),
        ...(meta.description ? { description: meta.description } : {}),
      },
    );

    // 6) Enqueue enrich worker FR uniquement (marché francophone)
    await enqueueImageBankEnrich({ imageId: created.id });

    revalidateTag("image-bank", "default");
    revalidateTag("image-bank:fr", "default");

    return { success: true, imageId: created.id, seoScore: 0 };
  } catch (err) {
    console.error("[uploadImageAction]", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Upload failed",
    };
  }
}

function slugifyAscii(input: string): string {
  return slugify(input, { maxLen: 100, fallback: "image" });
}
