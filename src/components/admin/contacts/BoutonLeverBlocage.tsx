// « Lever le blocage » d'une adresse en rebond dur — zéro JavaScript client : la confirmation est
// un second clic dans un bloc dépliable (`<details>`), le geste est une Server Action.
// À n'afficher que pour un rôle d'administration (la Server Action le revérifie).
import { leverBlocageAdresseFormulaire } from "@/features/admin-emails/actions";

export function BoutonLeverBlocage({
  adresse,
  retour,
}: {
  adresse: string;
  retour: string;
}): React.ReactElement {
  return (
    <details className="mt-1 text-sm">
      <summary className="cursor-pointer underline">Lever le blocage</summary>
      <form action={leverBlocageAdresseFormulaire} className="mt-1 flex flex-col gap-1">
        <p>
          Confirmer : l&apos;adresse <strong>{adresse}</strong> est correcte, et les envois vers
          elle reprennent. Si elle rebondit de nouveau, elle sera bloquée de nouveau. L&apos;action
          est tracée (qui, quand).
        </p>
        <input type="hidden" name="adresse" value={adresse} />
        <input type="hidden" name="retour" value={retour} />
        <button type="submit" className="self-start rounded border px-2 py-1">
          Oui, lever le blocage
        </button>
      </form>
    </details>
  );
}
