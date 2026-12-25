/**
 * Textes de l'écran « Ma page sur le site » (accord donné DEPUIS l'espace, après la signature).
 *
 * La case, ses paragraphes et le choix du lieu sont EXACTEMENT ceux de l'écran de signature : ils viennent de
 * `ACCORD_PROVISOIRE` (`page-provisoire-textes.ts`), jamais recopiés ici, pour que la preuve (empreinte du
 * texte) reste celle du texte réellement lu. Ce fichier ne porte que l'habillage de l'écran.
 * Vocabulaire public : « collaboratrice / collaborateur d'Axion-IA.com ».
 */
export const TEXTES_SUR_LE_SITE = {
  /** Encart de l'accueil. */
  encartTitre: "Votre page sur le site",
  encartLigne:
    "Collaboratrice ou collaborateur d'Axion-IA.com, vous pouvez donner dès maintenant votre accord pour qu'une page à votre prénom soit mise en ligne. C'est facultatif.",
  encartBouton: "Voir et choisir",
  /** Écran. */
  titre: "Ma page sur le site",
  sousTitre: "Facultatif : vous pouvez ne rien cocher et rester comme vous êtes.",
  bouton: "Donner mon accord",
  retourEspace: "Retour à mon espace",
  /** Résultats (adresse `?ok=` / `?e=`). */
  ok: "Votre accord est enregistré. Votre page est en ligne ; vous pouvez la retirer à tout moment depuis votre espace.",
  voirMaPage: "Voir ma page",
  okSansPage:
    "Votre accord est enregistré. Axion-IA.com mettra votre page en ligne dès que ce sera possible.",
  erreurCase:
    "Cochez la case pour donner votre accord, ou revenez à votre espace sans rien changer.",
  erreurIndisponible: "Cet écran n'est pas disponible pour le moment.",
  erreurEmprunt: "Cet accord ne peut être donné que par la personne elle-même.",
  erreurGenerique: "L'accord n'a pas pu être enregistré. Réessayez dans quelques minutes.",
  dejaDonne:
    "Vous avez déjà donné votre accord. Vous pouvez retirer votre page depuis votre espace.",
} as const;
