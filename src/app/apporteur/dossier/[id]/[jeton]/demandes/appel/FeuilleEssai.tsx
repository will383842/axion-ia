// Feuille « J'ai essayé, pas de réponse ». Serveur, formulaire natif (marche sans JavaScript). L'action est reçue en prop.
import { Feuille } from "../../_v10/blocs/Feuille";
import { Cachés, Comment, Quand } from "./champs-appel";
import { BoutonEnvoi } from "./IlotAppel";
import { TEXTES_APPEL } from "./textes-appel";

const T = TEXTES_APPEL.formulaires;

export function FeuilleEssai({
  action,
  demandeId,
  cleEnvoi,
  prolongationsVues,
}: {
  action: (formData: FormData) => void | Promise<void>;
  demandeId: string;
  cleEnvoi: string;
  /** Nombre d'essais déjà notés au moment où la carte a été affichée. */
  prolongationsVues: number;
}) {
  return (
    <Feuille titre={T.essai.titre} ouverture={T.essai.titre} variante="lien">
      <form action={action} className="grid gap-5">
        <Cachés demandeId={demandeId} cleEnvoi={cleEnvoi} prolongationsVues={prolongationsVues} />
        <Comment legende={T.essai.comment} moyens={T.essai.moyens} />
        <Quand />
        <BoutonEnvoi libelle={T.essai.envoyer} enCours={T.commun.enCours} />
      </form>
    </Feuille>
  );
}
