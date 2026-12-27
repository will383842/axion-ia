import type { MonComplement } from "@/features/apporteurs-reseau/completer/complements";
import {
  LIBELLE_TYPE_COMPLEMENT,
  TYPES_COMPLEMENT,
} from "@/features/apporteurs-reseau/completer/regles";

import { proposerComplementAction } from "./completer-action";
import { TEXTES_COMPLETER as T, type RetourComplement } from "./textes-completer";

const CHAMP =
  "border-border focus-visible:outline-terracotta bg-paper mt-1 min-h-[48px] w-full rounded-xl border px-3 text-[18px] focus-visible:outline-2 focus-visible:outline-solid";

/**
 * Le bloc « Compléter » d'une carte : la réponse au dernier envoi, ses propositions et leur état, puis
 * un formulaire ordinaire (il marche sans JavaScript). Serveur.
 */
export function CompleterEntreprise({
  id,
  jeton,
  presentation,
  propositions,
  retour,
}: {
  id: string;
  jeton: string;
  presentation: string;
  propositions: ReadonlyArray<MonComplement>;
  /** La réponse au dernier envoi pour CETTE entreprise, ou `null`. */
  retour: RetourComplement | null;
}) {
  return (
    <details
      id={`completer-${presentation}`}
      data-completer={presentation}
      open={retour !== null}
      className="text-fg"
    >
      <summary className="focus-visible:outline-terracotta text-terracotta-deep flex min-h-[48px] cursor-pointer items-center rounded-xl font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid">
        {T.titre}
      </summary>
      <div className="space-y-3 py-2">
        {retour ? (
          <p
            role={retour.issue === "erreur" ? "alert" : "status"}
            className={`font-bold break-words ${retour.issue === "erreur" ? "text-terracotta-deep" : ""}`}
          >
            {retour.message}
          </p>
        ) : null}
        <p>{T.aide}</p>
        {propositions.length === 0 ? (
          <p>{T.vide}</p>
        ) : (
          <div>
            <p className="font-bold">{T.propositions}</p>
            <ul className="p-0">
              {propositions.map((p) => (
                <li key={p.type} className="list-none break-words">
                  {LIBELLE_TYPE_COMPLEMENT[p.type]} : {T.etats[p.etat]}
                </li>
              ))}
            </ul>
          </div>
        )}
        <form action={proposerComplementAction} className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton} />
          <input type="hidden" name="presentation" value={presentation} />
          <label className="block">
            <span className="block">{T.type}</span>
            <select
              name="type"
              defaultValue={retour?.type || TYPES_COMPLEMENT[0]}
              className={CHAMP}
            >
              {TYPES_COMPLEMENT.map((t) => (
                <option key={t} value={t}>
                  {LIBELLE_TYPE_COMPLEMENT[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block">{T.valeur}</span>
            <input
              name="valeur"
              required
              maxLength={1000}
              autoComplete="off"
              defaultValue={retour?.valeur ?? ""}
              className={CHAMP}
            />
          </label>
          <p id={`completer-attente-${presentation}`}>{T.attente}</p>
          <button
            type="submit"
            aria-describedby={`completer-attente-${presentation}`}
            className="bg-terracotta-deep text-paper focus-visible:outline-terracotta min-h-[48px] w-full rounded-xl px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid min-[500px]:w-auto"
          >
            {T.bouton}
          </button>
        </form>
      </div>
    </details>
  );
}
