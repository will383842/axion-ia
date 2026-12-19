// Case « Recevoir un rappel une heure avant la fin d'une offre » : NON cochée par défaut. Serveur, sans JavaScript
// client : un vrai formulaire, une vraie case, un vrai bouton. Jamais en console (lecture seule).
import { formulaireRappelGarde } from "./garde-actions";
import { TEXTES_GARDE as T } from "./textes-garde";

const FOCUS =
  "focus-visible:outline-mocha focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

export function CaseRappelGarde({
  id,
  jeton,
  coche = false,
}: {
  id: string;
  jeton: string;
  coche?: boolean;
}) {
  return (
    <form action={formulaireRappelGarde} aria-label={T.rappelNom} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      <label className="flex min-h-[48px] items-center gap-3 text-[18px] font-bold">
        <input
          type="checkbox"
          name="rappel"
          value="1"
          defaultChecked={coche}
          className={`h-6 w-6 shrink-0 ${FOCUS}`}
        />
        {T.rappelCase}
      </label>
      <button
        type="submit"
        className={`text-terracotta-deep border-terracotta min-h-[48px] rounded-xl border-2 bg-white px-4 text-[18px] font-bold ${FOCUS}`}
      >
        {T.rappelEnregistrer}
      </button>
    </form>
  );
}
