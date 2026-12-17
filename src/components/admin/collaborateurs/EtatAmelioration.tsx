// État de la mise en forme automatique d'une fiche (RED-3). Composant serveur, formulaires natifs :
// aucun JavaScript client. Posé par la fiche de la console et par « À valider ».
import {
  ameliorerEncoreAction,
  ecarterPropositionAction,
  garderPropositionAction,
  relancerAmeliorationAction,
} from "@/server/actions/equipe/ameliorations";

/** Le motif d'un repli, en mots (jamais le code). */
export function MOTIFS_REPLI(motif: string | null): string | null {
  if (!motif) return null;
  if (motif === "plafond_page") return "plafond du mois atteint pour cette page";
  if (motif === "plafond_mois") return "plafond du mois atteint";
  if (motif.startsWith("http_") || motif === "delai" || motif === "cles_epuisees") {
    return "service indisponible";
  }
  if (motif === "controle_illisible" || motif === "reponse_illisible") {
    return "résultat refusé par le contrôle";
  }
  if (motif === "file_absente") return "la relecture n'a pas pu démarrer";
  return null;
}

const DATE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export interface PropositionAmelioration {
  id: string;
  section: string;
  texte: string;
}

export function EtatAmelioration({
  memberId,
  retour,
  etat,
  motif,
  termineLe,
  sectionsGardees = 0,
  ameliorerEncoreActif,
  propositions,
}: {
  memberId: string;
  /** Chemin relatif de la console où revenir après l'action. */
  retour: string;
  etat: string;
  motif: string | null;
  termineLe: Date | null;
  sectionsGardees?: number;
  ameliorerEncoreActif: boolean;
  propositions: readonly PropositionAmelioration[];
}) {
  const date = termineLe ? DATE.format(termineLe) : "";
  let phrase: string | null = null;
  if (etat === "en_attente" || etat === "en_cours") phrase = "Mise en forme en cours…";
  else if (etat === "terminee") phrase = `Textes améliorés le ${date}`;
  else if (etat === "terminee_partielle") {
    phrase = `Textes améliorés le ${date} ; ${sectionsGardees} section(s) gardée(s) telles qu'écrites`;
  } else if (etat === "repli") phrase = "Amélioration à refaire";
  else if (etat === "eteinte") phrase = "Amélioration éteinte";
  const motifTexte = etat === "repli" ? MOTIFS_REPLI(motif) : null;

  const champs = (
    <>
      <input type="hidden" name="memberId" value={memberId} />
      <input type="hidden" name="retour" value={retour} />
    </>
  );
  return (
    <div className="space-y-2">
      {phrase ? <p>{phrase}</p> : null}
      {motifTexte ? <p className="text-fg-muted">{`Motif : ${motifTexte}`}</p> : null}
      <div className="flex flex-wrap gap-3">
        {etat === "repli" ? (
          <form action={relancerAmeliorationAction}>
            {champs}
            <button type="submit">Relancer</button>
          </form>
        ) : null}
        {ameliorerEncoreActif ? (
          <form action={ameliorerEncoreAction}>
            {champs}
            <button type="submit">Améliorer encore</button>
          </form>
        ) : null}
      </div>
      {propositions.length > 0 ? (
        <ul className="space-y-3">
          {propositions.map((p) => (
            <li key={p.id} className="border-border rounded-xl border p-3">
              <p className="whitespace-pre-line">{p.texte}</p>
              <div className="mt-2 flex flex-wrap gap-3">
                {(
                  [
                    [garderPropositionAction, "Garder cette version"],
                    [ecarterPropositionAction, "Écarter"],
                  ] as const
                ).map(([action, libelle]) => (
                  <form key={libelle} action={action}>
                    <input type="hidden" name="texteId" value={p.id} />
                    <input type="hidden" name="retour" value={retour} />
                    <button type="submit">{libelle}</button>
                  </form>
                ))}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
