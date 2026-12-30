/**
 * Photo d'un collaborateur : dépôt, remplacement, retrait. FONCTIONS SERVEUR RÉUTILISABLES,
 * séparées de tout écran (la console les appelle aujourd'hui ; le questionnaire les appellera).
 *
 * Garanties :
 *  - le type est lu dans les OCTETS (signature JPEG / PNG / WebP), jamais dans le nom ni le MIME ;
 *  - 8 Mo maximum, 400 px minimum de côté, 40 millions de pixels maximum (bombe de décompression) ;
 *  - ré-encodage WebP carré (256 et 1024 px), orientation appliquée puis TOUTES les métadonnées
 *    retirées (EXIF, GPS, profil ICC) : Sharp n'en réécrit aucune sans `withMetadata` ;
 *  - l'original (octets reçus) est gardé dans un dossier PRIVÉ, hors web-root, sous un nom
 *    aléatoire, et n'est jamais servi ; les variantes ont un jeton aléatoire de 128 bits ;
 *  - aucun chemin ne vient de l'utilisateur ; toute suppression vérifie que le chemin est sous
 *    la racine attendue (une valeur falsifiée en base ne peut rien effacer ailleurs) ;
 *  - l'appelant a DÉJÀ vérifié le rôle administrateur : ce module ne lit aucune session.
 */
import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, rmdir, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { revalidatePath } from "next/cache";
import sharp from "sharp";

import { prisma } from "@/lib/prisma";
import { TEAM_CONSENT_VERSION_COURANTE } from "@/lib/equipe/donnees";
import { NOTE_PREUVE_MIN, idSchema } from "@/lib/equipe/console/schemas";
import { textesLibresContiennentFamille } from "@/lib/equipe/regles";
import { lirePii } from "@/lib/pii-lisible";
import { getCvStorageBasePath } from "@/server/careers/cv-storage";
import { getReviewMediaBasePath } from "@/server/reviews/photo-storage";
import { controlerFichierRecu } from "@/server/careers/cv-storage";
import {
  DIMENSIONS_PHOTO,
  FORMATS_PHOTO,
  LARGEURS_PHOTO,
  composerLogo,
  jetonDeUrl,
  nomDisque,
  purgerVariantesDuJeton,
  xmpPhotoEquipe,
} from "./photo-variantes";

export const PHOTO_MAX_OCTETS = 8 * 1024 * 1024;
export const PHOTO_COTE_MIN = 400;
/** Sous ce côté (en px), la photo est acceptée mais signalée « petite ». */
export const PHOTO_COTE_CONSEILLE = 800;
/** Variance du laplacien (gris, 512 px de large) sous laquelle la photo est signalée « floue ». */
export const SEUIL_NETTETE = 80;
const PIXELS_MAX = 40_000_000;
const COTE_GRANDE = 1024;
const COTE_PETITE = 256;

export type ResultatPhoto<T extends object = object> =
  ({ ok: true } & T) | { ok: false; erreur: string };

/** Dossier PRIVÉ des originaux (volume des CV en production, donc déjà sauvegardé). */
export function racinePrivee(): string {
  return resolve(
    process.env["TEAM_PHOTO_PRIVATE_PATH"] ?? join(getCvStorageBasePath(), "equipe-photos"),
  );
}

/** Dossier des variantes publiques (volume des médias d'avis, servi uniquement par la route). */
export function racinePublique(): string {
  return resolve(process.env["TEAM_PHOTO_PUBLIC_PATH"] ?? join(getReviewMediaBasePath(), "equipe"));
}

function sousRacine(racine: string, chemin: string): boolean {
  const r = resolve(chemin);
  return r.startsWith(racine + sep);
}

type Format = "jpeg" | "png" | "webp";

function formatParSignature(o: Buffer): Format | null {
  if (o.length > 12) {
    if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return "jpeg";
    if (o.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
      return "png";
    if (
      o.subarray(0, 4).toString("latin1") === "RIFF" &&
      o.subarray(8, 12).toString("latin1") === "WEBP"
    )
      return "webp";
  }
  return null;
}

export type AvertissementPhoto = "petite" | "floue";

/** Textes d'avertissement : informatifs, jamais bloquants. */
export const TEXTES_AVERTISSEMENT_PHOTO: Record<AvertissementPhoto, string> = {
  petite:
    "Votre photo mesure moins de 800 px de côté : elle risque de paraître floue sur la page. Une photo plus grande donnera un meilleur rendu. Vous pouvez aussi la garder.",
  floue:
    "Votre photo semble un peu floue. Vous pouvez l'envoyer telle quelle ou en choisir une plus nette.",
};

export type PhotoTraitee = {
  ok: true;
  format: Format;
  v256: Buffer;
  v1024: Buffer;
  variantes: Array<{ nom: (jeton: string) => string; octets: Buffer }>;
  avertissements: AvertissementPhoto[];
};

/**
 * Netteté : variance du laplacien de l'image en gris réduite à 512 px de large. Calcul en mémoire,
 * rien n'est écrit sur disque. Plus la valeur est basse, plus l'image est floue.
 */
export async function mesurerNettete(octets: Buffer): Promise<number> {
  const donnees = await sharp(octets, { limitInputPixels: PIXELS_MAX, failOn: "error" })
    .rotate()
    .greyscale()
    .resize({ width: 512 })
    .convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0] })
    .raw()
    .toBuffer();
  if (donnees.length === 0) return 0;
  let somme = 0;
  for (const v of donnees) somme += v;
  const moyenne = somme / donnees.length;
  let variance = 0;
  for (const v of donnees) variance += (v - moyenne) ** 2;
  return variance / donnees.length;
}

/** Valide les octets et produit les deux variantes WebP. Aucun accès disque ni base. */
export async function traiterPhoto(
  octets: Buffer,
): Promise<PhotoTraitee | { ok: false; erreur: string }> {
  if (octets.length > PHOTO_MAX_OCTETS) {
    return { ok: false, erreur: "La photo dépasse 8 Mo." };
  }
  const format = formatParSignature(octets);
  if (!format) return { ok: false, erreur: "Format refusé : JPEG, PNG ou WebP seulement." };
  try {
    const source = sharp(octets, { limitInputPixels: PIXELS_MAX, failOn: "error" });
    const meta = await source.metadata();
    if (meta.format !== format || !meta.width || !meta.height) {
      return { ok: false, erreur: "Format refusé : JPEG, PNG ou WebP seulement." };
    }
    const tourne = (meta.orientation ?? 1) >= 5;
    const largeur = tourne ? meta.height : meta.width;
    const hauteur = tourne ? meta.width : meta.height;
    if (Math.min(largeur, hauteur) < PHOTO_COTE_MIN) {
      return { ok: false, erreur: `La photo doit mesurer au moins ${PHOTO_COTE_MIN} px de côté.` };
    }
    const grande = Math.min(COTE_GRANDE, largeur, hauteur);
    const variante = (cote: number) =>
      sharp(octets, { limitInputPixels: PIXELS_MAX, failOn: "error" })
        .rotate()
        .resize(cote, cote, { fit: "cover", position: "attention" })
        .webp({ quality: 82 })
        .toBuffer();
    const [v1024, v256] = await Promise.all([variante(grande), variante(COTE_PETITE)]);
    const variantes: PhotoTraitee["variantes"] = [];
    for (const l of LARGEURS_PHOTO) {
      const { largeur: L, hauteur: H } = DIMENSIONS_PHOTO[l];
      // Base sans perte : le logo se pose avant toute compression.
      const base = await sharp(octets, { limitInputPixels: PIXELS_MAX, failOn: "error" })
        .rotate()
        .resize(L, H, { fit: "cover", position: "attention", withoutEnlargement: false })
        .png()
        .toBuffer();
      let avecLogo: Buffer | null = null;
      try {
        avecLogo = await composerLogo(base, L, H);
      } catch (e) {
        console.error("[equipe-photo] logo indisponible", (e as { code?: string }).code);
      }
      for (const [source, logo] of [
        [base, false],
        [avecLogo, true],
      ] as const) {
        if (!source) continue;
        for (const f of FORMATS_PHOTO) {
          const img = sharp(source).withXmp(xmpPhotoEquipe());
          const octetsF = await (
            f === "webp" ? img.webp({ quality: 80 }) : img.avif({ quality: 55, effort: 2 })
          ).toBuffer();
          variantes.push({ nom: (jeton) => nomDisque(jeton, l, f, logo), octets: octetsF });
        }
      }
    }
    const avertissements: AvertissementPhoto[] = [];
    if (Math.min(largeur, hauteur) < PHOTO_COTE_CONSEILLE) avertissements.push("petite");
    if ((await mesurerNettete(octets)) < SEUIL_NETTETE) avertissements.push("floue");
    return { ok: true, format, v256, v1024, variantes, avertissements };
  } catch {
    return { ok: false, erreur: "Image illisible ou trop lourde à décoder." };
  }
}

/**
 * B2 : ré-encode une photo déjà validée par `traiterPhoto`, dans son format d'origine, SANS métadonnées (EXIF,
 * GPS, miniature, profil du téléphone) : Sharp n'en recopie aucune par défaut, et l'orientation est appliquée
 * avant d'être perdue. Sert au brouillon « Ma page », qui ne garde jamais l'original brut.
 * `null` si les octets sont illisibles.
 */
export async function reencoderSansMetadonnees(
  octets: Buffer,
  format: "jpeg" | "png" | "webp",
): Promise<Buffer | null> {
  try {
    const img = sharp(octets, { limitInputPixels: PIXELS_MAX, failOn: "error" }).rotate();
    const sortie =
      format === "jpeg"
        ? img.jpeg({ quality: 92 })
        : format === "png"
          ? img.png()
          : img.webp({ quality: 92 });
    return await sortie.toBuffer();
  } catch {
    return null;
  }
}

function extensionOriginal(f: Format): string {
  return f === "jpeg" ? "jpg" : f;
}

async function supprimerFichier(chemin: string): Promise<boolean> {
  try {
    await unlink(chemin);
    return true;
  } catch (e) {
    // Déjà absent : sans effet. Toute autre erreur (droits, disque) est journalisée.
    if ((e as { code?: string }).code !== "ENOENT") {
      console.error("[equipe-photo] suppression impossible", (e as { code?: string }).code);
      return false;
    }
    return true;
  }
}

/**
 * Supprime variantes et original d'une fiche. Idempotent ; ignore tout chemin hors racine.
 * Rend la LISTE des chemins qui n'ont PAS pu être supprimés (hors « déjà absent ») : l'appelant
 * décide de la suite (journalisation, trace d'effacement, suppression à la main). Ces chemins sont
 * aléatoires (jeton ou UUID, jamais de donnée personnelle) et restent sous les racines attendues.
 */
export async function purgerFichiers(photo: {
  photoStoragePath: string | null;
  photoUrl256: string | null;
  photoUrl1024: string | null;
}): Promise<string[]> {
  const restants: string[] = [];
  const pub = racinePublique();
  const jetons = new Set<string>();
  for (const url of [photo.photoUrl256, photo.photoUrl1024]) {
    const jeton = jetonDeUrl(url);
    if (!jeton || jetons.has(jeton)) continue;
    jetons.add(jeton);
    restants.push(...(await purgerVariantesDuJeton(pub, jeton)));
  }
  const prive = photo.photoStoragePath;
  if (prive && sousRacine(racinePrivee(), prive)) {
    if (!(await supprimerFichier(prive))) restants.push(prive);
    try {
      await rmdir(dirname(prive)); // dossier aléatoire de l'original, s'il est vide
    } catch {
      // non vide ou absent : sans effet
    }
  }
  return restants;
}

function revalider(slug: string): void {
  revalidatePath("/fr/equipe");
  revalidatePath(`/fr/equipe/${slug}`);
}

function altParDefaut(prenom: string): string {
  return `Photo de ${prenom}`;
}

export interface DepotPhoto {
  readonly memberId: string;
  readonly octets: Buffer;
  /** Identifiant de l'administrateur, « questionnaire » ou « systeme » (journal). */
  readonly acteur: string;
  readonly alt?: string | null;
  /**
   * Accord photo saisi depuis la console, SANS accord déjà enregistré : note de preuve obligatoire.
   * Pour le questionnaire, l'accord est enregistré avant l'appel et ce champ reste absent.
   */
  readonly consentementConsole?: { readonly note: string };
}

export async function deposerPhotoCollaborateur(
  depot: DepotPhoto,
): Promise<ResultatPhoto<{ slug: string }>> {
  const id = idSchema.safeParse(depot.memberId);
  if (!id.success) return { ok: false, erreur: "Identifiant invalide." };
  const avant = await prisma.teamMember.findUnique({ where: { id: id.data } });
  if (!avant) return { ok: false, erreur: "Fiche introuvable." };
  if (avant.erasureRequestedAt) {
    return { ok: false, erreur: "Une demande d'effacement est en cours : fiche verrouillée." };
  }
  const note = depot.consentementConsole?.note.trim() ?? "";
  if (!avant.photoConsentAt && note.length < NOTE_PREUVE_MIN) {
    return {
      ok: false,
      erreur: `L'accord de la personne pour sa photo n'est pas enregistré : une note de preuve (${NOTE_PREUVE_MIN} caractères au moins) est obligatoire.`,
    };
  }
  const alt = (depot.alt ?? "")
    .replace(/[\u0000-\u001F\u007F<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (alt.length > 200) return { ok: false, erreur: "Le texte alternatif dépasse 200 caractères." };
  // E3 : le texte alternatif est public ; il ne porte jamais le nom de famille du dossier (le nom n'est pas cité).
  if (alt !== "" && avant.apporteurReseauId) {
    const dossier = await prisma.apporteurReseau.findUnique({
      where: { id: avant.apporteurReseauId },
      select: { prenom: true, nom: true },
    });
    if (dossier) {
      // Chiffrés en base. Nom illisible : le contrôle est impossible, on refuse le texte.
      const nom = lirePii(dossier.nom);
      if (nom === null) {
        return {
          ok: false,
          erreur:
            "Le nom de la personne est illisible dans son dossier : laissez le texte alternatif vide.",
        };
      }
      const prenom = lirePii(dossier.prenom) ?? avant.firstName;
      if (textesLibresContiennentFamille([alt], avant.firstName, `${prenom} ${nom}`)) {
        return {
          ok: false,
          erreur: "Le texte alternatif contient le nom de famille de la personne : retirez-le.",
        };
      }
    }
  }

  const t = await traiterPhoto(depot.octets);
  if (!t.ok) return t;

  const jeton = randomBytes(16).toString("hex");
  const pub = racinePublique();
  const cheminPrive = join(racinePrivee(), randomUUID(), `original.${extensionOriginal(t.format)}`);
  const cheminsNeufs = [
    join(pub, `${jeton}-${COTE_PETITE}.webp`),
    join(pub, `${jeton}-${COTE_GRANDE}.webp`),
    cheminPrive,
    ...t.variantes.map((v) => join(pub, v.nom(jeton))),
  ];
  try {
    await mkdir(pub, { recursive: true });
    await mkdir(dirname(cheminPrive), { recursive: true, mode: 0o700 });
    await writeFile(cheminsNeufs[0]!, t.v256);
    await writeFile(cheminsNeufs[1]!, t.v1024);
    await writeFile(cheminPrive, depot.octets, { mode: 0o600 });
    for (const v of t.variantes) await writeFile(join(pub, v.nom(jeton)), v.octets);

    const maintenant = new Date();
    const donnees: Record<string, unknown> = {
      photoKind: "reelle",
      photoStoragePath: cheminPrive,
      photoUrl256: `/api/equipe/photo/${jeton}/${COTE_PETITE}`,
      photoUrl1024: `/api/equipe/photo/${jeton}/${COTE_GRANDE}`,
      photoAlt: alt !== "" ? alt : (avant.photoAlt ?? altParDefaut(avant.firstName)),
    };
    // Lot 39 : toute NOUVELLE photo d'une fiche liée à un apporteur repart « à valider » ; tant qu'un administrateur
    // ne l'a pas validée, elle ne s'affiche pas (règle d'affichage, `photoAffichable`).
    if (avant.apporteurReseauId) {
      donnees["photoEtat"] = "a_valider";
      donnees["photoValideeAt"] = null;
      donnees["photoValideeParAdminId"] = null;
      donnees["photoRefusMotif"] = null;
    }
    if (!avant.photoConsentAt) {
      donnees["photoConsentAt"] = maintenant;
      donnees["photoConsentVersion"] = TEAM_CONSENT_VERSION_COURANTE.photo.version;
      donnees["consentSource"] = "console";
      // Jamais écrasée : la preuve des accords précédents reste lisible.
      donnees["consentNote"] = avant.consentNote
        ? `${avant.consentNote}\n---\n${maintenant.toISOString().slice(0, 10)} : ${note}`
        : note;
    }
    const ok = await prisma.$transaction(async (tx) => {
      const r = await tx.teamMember.updateMany({
        where: { id: avant.id, updatedAt: avant.updatedAt, erasureRequestedAt: null },
        data: donnees,
      });
      if (r.count !== 1) return false;
      await tx.teamMemberEvent.create({
        data: {
          memberId: avant.id,
          action: "photo_deposee",
          actor: depot.acteur,
          details: {
            remplacement: avant.photoUrl256 !== null,
            consentement_saisi_console: !avant.photoConsentAt,
          },
        },
      });
      return true;
    });
    if (!ok) {
      await Promise.all(cheminsNeufs.map(supprimerFichier));
      return { ok: false, erreur: "La fiche a changé entre-temps : rechargez la page." };
    }
  } catch (e) {
    await Promise.all(cheminsNeufs.map(supprimerFichier));
    throw e;
  }
  // Fiche liée à un apporteur : l'original privé est gardé (aucune suppression de données de personnes) ;
  // seules les variantes publiques de l'ancienne photo sont retirées.
  await purgerFichiers(avant.apporteurReseauId ? { ...avant, photoStoragePath: null } : avant);
  await controlerFichierRecu(depot.octets, "photo d'équipe");
  revalider(avant.slug);
  return { ok: true, slug: avant.slug };
}

export async function retirerPhotoCollaborateur(entree: {
  readonly memberId: string;
  readonly acteur: string;
}): Promise<ResultatPhoto<{ slug: string }>> {
  const id = idSchema.safeParse(entree.memberId);
  if (!id.success) return { ok: false, erreur: "Identifiant invalide." };
  const avant = await prisma.teamMember.findUnique({ where: { id: id.data } });
  if (!avant) return { ok: false, erreur: "Fiche introuvable." };
  const aUnePhoto =
    avant.photoConsentAt !== null ||
    avant.photoKind === "reelle" ||
    avant.photoStoragePath !== null ||
    avant.photoUrl256 !== null ||
    avant.photoUrl1024 !== null;
  if (!aUnePhoto) return { ok: false, erreur: "Cette fiche n'a ni photo ni accord photo." };
  const ok = await prisma.$transaction(async (tx) => {
    const r = await tx.teamMember.updateMany({
      where: { id: avant.id, updatedAt: avant.updatedAt },
      data: {
        photoKind: "avatar",
        photoStoragePath: null,
        photoUrl256: null,
        photoUrl1024: null,
        photoAlt: null,
        // Retrait de la photo = retrait de l'accord photo : une nouvelle photo exige un nouvel accord.
        photoConsentAt: null,
        photoConsentVersion: null,
        // Plus de photo, donc plus de photo validée (lot 39) ; le motif d'un refus, lui, est posé par l'appelant.
        photoValideeAt: null,
        photoValideeParAdminId: null,
        ...(avant.apporteurReseauId ? { photoEtat: "aucune" } : {}),
      },
    });
    if (r.count !== 1) return false;
    await tx.teamMemberEvent.create({
      data: { memberId: avant.id, action: "photo_retiree", actor: entree.acteur },
    });
    return true;
  });
  if (!ok) return { ok: false, erreur: "La fiche a changé entre-temps : rechargez la page." };
  await purgerFichiers(avant);
  revalider(avant.slug);
  return { ok: true, slug: avant.slug };
}
