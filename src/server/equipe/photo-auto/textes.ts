// Textes du circuit photo (PLAN § 7) : sans « ! », « Axion-IA.com » en entier, aucun décompte à rebours.
// Module pur. La PR 3 les ré-exporte depuis `ma-page/textes-photo.ts` : une seule source.
import type { MotifRefusAuto } from "./etats";

export const PHOTO_ACTUELLE_RESTE = "Votre photo actuelle reste en place.";

export const TEXTES_PHOTO = {
  succes: "Photo mise à jour partout.",
  succesEndroits:
    "Elle apparaît dans votre espace, sur votre page publique et dans vos images pour les réseaux.",
  succesSansPage: "Elle apparaît dans votre espace et dans vos images pour les réseaux.",
  limite:
    "Vous avez déjà changé votre photo 3 fois aujourd'hui. Vous pourrez la changer de nouveau demain.",
  indisponible:
    "La vérification des photos n'est pas disponible pour le moment. Votre photo actuelle reste en place. Réessayez dans quelques minutes.",
  retour: "Votre photo précédente est de nouveau en place partout.",
  aucunePrecedente: "Aucune photo précédente n'est disponible.",
  retrait: "Votre photo est retirée. Vos initiales s'affichent à sa place.",
  retireeParLaConsole:
    "Votre photo a été retirée par l'équipe d'Axion-IA.com. Vous pouvez en choisir une autre.",
  sansFiche: "Votre photo s'ajoute depuis Ma page.",
  mention:
    "En enregistrant, vous acceptez que cette photo apparaisse sur votre page publique et dans vos images pour les réseaux. Vous pouvez la retirer à tout moment.",
} as const;

const REFUS: Readonly<Record<MotifRefusAuto, string>> = {
  plusieurs_visages:
    "On voit plusieurs visages. Choisissez une photo où vous êtes seul(e), de face, bien net(te), sans texte.",
  aucun_visage: "Votre visage ne se voit pas bien. Choisissez une photo de face, bien nette.",
  texte: "La photo porte du texte ou un logo. Choisissez une photo sans texte.",
  floue: "La photo semble floue. Choisissez une photo plus nette.",
  contenu:
    "Cette photo ne convient pas pour une photo de profil. Choisissez un portrait simple, de face.",
};

/** Message d'une photo à refaire : le motif, puis toujours « Votre photo actuelle reste en place. ». */
export function texteRefus(motif: MotifRefusAuto): string {
  return `${REFUS[motif]} ${PHOTO_ACTUELLE_RESTE}`;
}
