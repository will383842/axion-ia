// Textes de l'écran « Photos récentes » (DS-25). Liste fermée des motifs : celle du circuit (A0-01), jamais de texte libre.
import { MOTIFS_RETRAIT_PHOTO_CONSOLE } from "@/features/apporteurs-reseau/page-equipe-regles";

export type MotifRetrait = (typeof MOTIFS_RETRAIT_PHOTO_CONSOLE)[number];

export const LIBELLE_MOTIF: Readonly<Record<MotifRetrait, string>> = {
  contenu_inapproprie: "Contenu inapproprié",
  pas_la_personne: "Ce n'est pas la personne",
  demande_de_la_personne: "Demande de la personne",
  autre: "Autre raison",
};

export const MOTIFS: ReadonlyArray<MotifRetrait> = MOTIFS_RETRAIT_PHOTO_CONSOLE;

export const RESULTATS_RETRAIT = {
  ok: "Photo retirée. L'apporteur voit ses initiales à la place, et un message qui lui dit que l'équipe d'Axion-IA.com l'a retirée.",
  ok_remise:
    "Photo retirée. Sa photo précédente est de nouveau en place partout, et un message dit à l'apporteur que l'équipe d'Axion-IA.com a retiré la dernière.",
  deja: "Cette photo était déjà retirée. Rien n'a changé.",
  refuse: "Votre rôle ne permet pas de retirer une photo.",
  motif: "Choisissez un motif dans la liste.",
  introuvable: "Photo introuvable.",
  echec: "Le retrait n'a pas pu être enregistré. Réessayez.",
} as const;
export type CodeRetrait = keyof typeof RESULTATS_RETRAIT;
