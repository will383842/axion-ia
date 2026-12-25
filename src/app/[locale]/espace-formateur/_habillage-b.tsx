/**
 * Feuille de style du lot B de l'espace formateur v2027 (rémunération, séances, sessions). Rend la feuille
 * `espace-formateur-b.css` seulement quand la clé « espace-formateur » est allumée ; éteinte : rien, rendu inchangé.
 * Habillage seulement : aucun droit, aucune requête, aucune action serveur.
 */
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { pageNouvelle } from "@/lib/refonte/choix";

export async function HabillageFormateurB() {
  if (!(await pageNouvelle("espace-formateur", "fr"))) return null;
  return <FeuillePage2027 cle="espace-formateur-b" />;
}
