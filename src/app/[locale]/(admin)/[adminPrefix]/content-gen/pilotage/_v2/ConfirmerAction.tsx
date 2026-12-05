// Bouton à DEUX temps pour un acte qui change le site (publier un texte, remettre l'ancien).
// Composant serveur, HTML natif (<details>) : aucun JavaScript, accessible au clavier
// (Entrée ou Espace sur le résumé, puis sur « Confirmer »). Rien n'est envoyé au premier clic.
import type { ReactNode } from "react";

const BOUTON =
  "inline-flex min-h-11 items-center rounded border border-[color:var(--color-admin-accent)] px-3 py-1 text-sm text-[color:var(--color-admin-accent)]";
const BOUTON_PLEIN =
  "inline-flex min-h-11 items-center rounded bg-[color:var(--color-admin-accent)] px-3 py-1 text-sm font-semibold text-white";

export function ConfirmerAction({
  libelle,
  question,
  confirmer,
  action,
  champs,
  plein = false,
}: {
  readonly libelle: string;
  readonly question: string;
  readonly confirmer: string;
  readonly action: (formData: FormData) => void | Promise<void>;
  readonly champs: Readonly<Record<string, string>>;
  readonly plein?: boolean;
}): ReactNode {
  return (
    <details className="max-w-xs">
      <summary className={`${plein ? BOUTON_PLEIN : BOUTON} cursor-pointer list-none`}>
        {libelle}
      </summary>
      <form action={action} className="mt-2 space-y-2 rounded border p-2">
        <p className="text-sm">{question}</p>
        {Object.entries(champs).map(([nom, valeur]) => (
          <input key={nom} type="hidden" name={nom} value={valeur} />
        ))}
        <button type="submit" className={BOUTON_PLEIN}>
          {confirmer}
        </button>
      </form>
    </details>
  );
}
