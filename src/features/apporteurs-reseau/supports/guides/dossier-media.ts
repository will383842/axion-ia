/**
 * Le dossier média À SON NOM : une page A4 que la personne transmet elle-même. Ne contient que ce qui est à elle
 * (nom, téléphone, e-mail, page en ligne et photo seulement si la page est en ligne) et des faits sur
 * Axion-IA.com. Aucun prix, aucun résultat, aucun nom de client.
 */
import "server-only";

import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";

import { formaterTelephone } from "../../carte-visite";
import { lirePhotoEspace } from "../../page-equipe-photo-espace";
import { mentionApporteur } from "../mention";

export const FAITS_DOSSIER = {
  slogan: "Nous transformons votre entreprise. L'IA est le moyen.",
  qui: "Axion-IA.com transforme et améliore les entreprises : elle part de leurs comptes et de leur fonctionnement réel, puis forme, met en place et accompagne le dirigeant. Fondée par Williams Jullin, l'équipe compte 10 à 20 personnes.",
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
        erasureRequestedAt: true,
      },
    });
    if (m && m.status === "publie" && !m.erasureRequestedAt) {
      page = `${SITE_URL.replace(/^https?:\/\//, "")}/fr/equipe/${m.slug}`;
      if (m.photoKind === "reelle" && m.photoConsentAt) {
        photo = (await lirePhotoEspace(dossier.id))?.octets ?? null;
      }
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
