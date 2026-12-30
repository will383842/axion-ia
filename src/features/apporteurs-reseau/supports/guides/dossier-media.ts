/**
 * Le dossier média À SON NOM : une page A4 que la personne transmet elle-même. Ne contient que ce qui est à elle
 * (nom, téléphone, e-mail, page en ligne et photo seulement si la page est en ligne) et des faits sur
 * Axion-IA.com. Aucun prix, aucun résultat, aucun nom de client.
 */
import "server-only";

import { photoAffichable } from "@/lib/equipe/photo-publique";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { jetonDeUrl } from "@/server/equipe/photo-variantes";

import { formaterTelephone } from "../../carte-visite";
import { mentionApporteur } from "../mention";
import { photoPng } from "../reseaux/rendu/photo";

export const FAITS_DOSSIER = {
  slogan: SLOGAN_AXION_COURT,
  qui: "Axion-IA.com transforme et améliore les entreprises : elle part de leurs comptes et de leur fonctionnement réel, puis forme, met en place et accompagne le dirigeant. Elle a été fondée par Williams Jullin et son équipe compte 10 à 20 personnes.",
  pourQui:
    "Pour les TPE et les PME, les associations, les fédérations, les collectivités et les administrations, partout en France, en français ou en anglais.",
  offres: [
    "La Journée IA, dans vos locaux",
    "L'audit IA approfondi",
    "Les formations IA",
    "Les automatisations",
    "La mise en place",
  ],
} as const;

export interface ModeleDossierMedia {
  readonly nom: string;
  readonly mention: string;
  readonly telephone: string | null;
  readonly email: string | null;
  /** Adresse courte de la page en ligne, sinon `null`. */
  readonly page: string | null;
  readonly photo: Buffer | null;
}

/** La photo publique de la page, en PNG (le PDF ne lit pas le WebP). Illisible ou absente : `null`. */
async function photoDeLaPage(url: string | null): Promise<Buffer | null> {
  const png = await photoPng(jetonDeUrl(url));
  return png ? Buffer.from(png.slice(png.indexOf(",") + 1), "base64") : null;
}

export async function lireModeleDossierMedia(dossier: {
  id: string;
  prenom: string;
  nom: string;
  telephone: string | null;
  email: string | null;
  accord: "f" | "m";
}): Promise<ModeleDossierMedia> {
  let page: string | null = null;
  let photo: Buffer | null = null;
  try {
    const m = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: dossier.id },
      select: {
        slug: true,
        status: true,
        photoKind: true,
        photoConsentAt: true,
        photoValideeAt: true,
        photoUrl256: true,
        photoUrl1024: true,
        apporteurReseauId: true,
        erasureRequestedAt: true,
      },
    });
    if (m && m.status === "publie" && !m.erasureRequestedAt) {
      page = `${SITE_URL.replace(/^https?:\/\//, "")}/fr/equipe/${m.slug}`;
      // La photo de la PAGE, validée et déjà publique ; jamais la dernière photo déposée dans l'espace.
      if (photoAffichable(m)) photo = await photoDeLaPage(m.photoUrl1024);
    }
  } catch {
    page = null;
    photo = null;
  }
  return {
    nom: `${dossier.prenom} ${dossier.nom}`.replace(/\s+/g, " ").trim(),
    mention: mentionApporteur(dossier.accord),
    telephone: formaterTelephone(dossier.telephone),
    email: dossier.email,
    page,
    photo,
  };
}
