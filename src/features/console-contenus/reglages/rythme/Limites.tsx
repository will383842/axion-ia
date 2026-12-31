// Les trois limites. Formulaire réservé au super administrateur ; confirmation avant envoi.

import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { enregistrerLimites } from "./actions";

export const CONFIRMATION_LIMITES = "Enregistrer ces limites ? Cela change la dépense.";

interface Borne {
  readonly min: number;
  readonly max: number;
}

export interface ValeursLimites {
  readonly parJour: number;
  readonly generation: number;
  readonly budgetUsd: number;
  readonly bornes: {
    readonly parJour: Borne;
    readonly generation: Borne;
    readonly budgetUsd: Borne;
  };
}

const CHAMPS = [
  { nom: "parJour", origine: "origineParJour", titre: "Sujets du plan par jour", pas: 1 },
  {
    nom: "generation",
    origine: "origineGeneration",
    titre: "Textes écrits par jour, au plus",
    pas: 1,
  },
  {
    nom: "budgetUsd",
    origine: "origineBudgetUsd",
    titre: "Budget par jour, en dollars",
    pas: 0.01,
  },
] as const;

export function Limites({ valeurs }: { valeurs: ValeursLimites }) {
  return (
    <FormulaireAvecRefus
      action={enregistrerLimites}
      className="cc-ryt-form"
      confirmation={CONFIRMATION_LIMITES}
      ariaLabelledBy="ryt-limites-titre"
    >
      {CHAMPS.map((c) => (
        <label key={c.nom}>
          {c.titre}
          {/* Valeur d'origine : un champ laissé tel quel n'est pas réécrit. */}
          <input type="hidden" name={c.origine} value={valeurs[c.nom]} />
          <input
            type="number"
            name={c.nom}
            required
            min={valeurs.bornes[c.nom].min}
            max={valeurs.bornes[c.nom].max}
            step={c.pas}
            defaultValue={valeurs[c.nom]}
          />
        </label>
      ))}
      <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Enregistrement…">
        Enregistrer les limites
      </SubmitButton>
    </FormulaireAvecRefus>
  );
}
