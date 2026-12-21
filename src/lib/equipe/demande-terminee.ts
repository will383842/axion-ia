/**
 * « Cette demande est-elle terminée ? » : le MÊME calcul que la carte (`etatRappel`, phase « termine »), posé côté serveur pour que
 * le masque des coordonnées (`coordonneesMasquees`) ne dépende pas de l'affichage. Module pur : l'heure est un paramètre.
 * Les champs absents valent « vide » (ligne partielle) ; une issue absente vaut « en cours ».
 */
import { etatRappel, type LigneRappel, type MotifReprise } from "@/lib/equipe/etat-rappel";

export type LigneDemandeTerminee = Partial<
  Omit<LigneRappel, "rappelAxionIssue" | "repriseMotif">
> & {
  rappelAxionIssue?: string | null;
  repriseMotif?: string | null;
};

export function demandeTerminee(l: LigneDemandeTerminee, maintenant: Date): boolean {
  const ligne: LigneRappel = {
    informe: l.informe ?? "",
    creeAt: l.creeAt ?? maintenant,
    transmiseAt: l.transmiseAt ?? null,
    fenetreRappelFinAt: l.fenetreRappelFinAt ?? null,
    rappelPersonneAt: l.rappelPersonneAt ?? null,
    repriseAt: l.repriseAt ?? null,
    repriseMotif: (l.repriseMotif as MotifReprise | null | undefined) ?? null,
    rappelAxionAt: l.rappelAxionAt ?? null,
    rappelAxionIssue:
      l.rappelAxionIssue === "joint" || l.rappelAxionIssue === "pas_joint"
        ? l.rappelAxionIssue
        : null,
    relance1At: l.relance1At ?? null,
    relance2At: l.relance2At ?? null,
    relancesMotif: l.relancesMotif ?? null,
    calendlyEventId: l.calendlyEventId ?? null,
    issue: l.issue ?? "en_cours",
    regime: l.regime ?? null,
    appelPrisAt: l.appelPrisAt ?? null,
    appelJusquAt: l.appelJusquAt ?? null,
    appelEtat: l.appelEtat ?? null,
    gardeJusquAt: l.gardeJusquAt ?? null,
  };
  return etatRappel(ligne, { emailNonRemis: false, prenom: "" }, maintenant).phase === "termine";
}
