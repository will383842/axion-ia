// Feuille « Écrire au client ». Serveur, formulaire natif. L'action est reçue en prop.
import { Feuille } from "../../_v10/blocs/Feuille";
import { Cachés } from "./champs-appel";
import { BoutonEnvoi } from "./IlotAppel";
import { TEXTES_APPEL } from "./textes-appel";

const T = TEXTES_APPEL.formulaires;

export function FeuilleMessage({
  action,
  demandeId,
  cleEnvoi,
}: {
  action: (formData: FormData) => void | Promise<void>;
  demandeId: string;
  cleEnvoi: string;
}) {
  return (
    <Feuille titre={T.message.titre} ouverture={T.message.titre} variante="lien">
      <form action={action} className="grid gap-5">
        <Cachés demandeId={demandeId} cleEnvoi={cleEnvoi} />
        <p className="text-[18px]">{T.message.phrase}</p>
        <BoutonEnvoi libelle={T.message.envoyer} enCours={T.commun.enCours} />
      </form>
    </Feuille>
  );
}
