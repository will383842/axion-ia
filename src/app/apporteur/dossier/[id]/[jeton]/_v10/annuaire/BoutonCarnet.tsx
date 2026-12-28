// « Ajouter à mon carnet », sur une entreprise trouvée dans l'annuaire. Serveur, formulaire ordinaire.

import type { EntrepriseAnnuaire } from "@/features/apporteurs-reseau/annuaire/format";

import { TEXTES_CARNET as T } from "../textes-v10/carnet";
import { ajouterDepuisAnnuaireAction } from "../carnet/actions";

export function BoutonCarnet({
  id,
  jeton,
  entreprise,
}: {
  id: string;
  jeton: string;
  entreprise: EntrepriseAnnuaire;
}) {
  return (
    <form action={ajouterDepuisAnnuaireAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      <input type="hidden" name="entreprise" value={entreprise.denomination} />
      <input type="hidden" name="ville" value={entreprise.commune ?? ""} />
      <input type="hidden" name="numero" value={entreprise.siret ?? entreprise.siren} />
      <button
        type="submit"
        className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        {T.ajouterAuCarnet}
        <span className="sr-only"> : {entreprise.denomination}</span>
      </button>
    </form>
  );
}
