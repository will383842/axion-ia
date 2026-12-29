/**
 * Bloc « Appel » de la fiche d'une demande (ancre `#appel`) : le journal des appels, le formulaire pour noter un
 * appel, l'examen d'un appel et la question à l'apporteur (super administrateur), et les trois gestes de l'équipe. Composant SERVEUR ; la page ne
 * le rend que si `equipe.console_appels` est allumé. Ne demande jamais au client de confirmer l'appel.
 */
import {
  corrigerAppel,
  enregistrerAppelEquipe,
  reessayerOppositionAppel,
} from "@/server/actions/equipe/appel-equipe";
import { cloreExamenAppel, ouvrirExamenAppel } from "@/server/actions/equipe/examen-appel";
import {
  ajouterSiret,
  neplusRelancer,
  reprendreDemande,
} from "@/server/actions/equipe/gestes-equipe";
import { poserQuestionAppel } from "@/server/actions/equipe/question-appel";
import { nouvelleCleEnvoi } from "@/server/equipe/demandes/appel-equipe";
import type { BlocAppel as Donnees, LigneJournal } from "@/server/equipe/demandes/bloc-appel";

import { FormulaireAppel } from "./FormulaireAppel";
import { FormulaireExamen } from "./FormulaireExamen";
import { FormulaireQuestion } from "./FormulaireQuestion";
import { GesteExclusion, GesteReprise, GesteSiret } from "./GestesDemande";

const DATE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const NATURES: Record<string, string> = {
  contact: "Contact avec le client",
  essai: "Pas de réponse",
};
const SUITES: Record<string, string> = {
  rendez_vous: "souhaite un rendez-vous",
  rdv: "souhaite un rendez-vous",
  rappel: "souhaite être rappelé",
  documentation: "souhaite de la documentation",
  opposition: "ne souhaite plus être contacté",
  ne_plus_contacter: "ne souhaite plus être contacté",
  rien: "ne souhaite rien pour l'instant",
};
const CONTROLES: Record<string, string> = {
  coherent: "",
  a_controler: " · à vérifier",
  doute: " · examen en cours",
  non_retenue: " · non retenu",
};

function phrase(l: LigneJournal): string {
  const qui = l.auteur === "societe" ? "Équipe" : "Collaborateur";
  const suite = l.suite ? `, ${SUITES[l.suite] ?? "suite notée"}` : "";
  const controle = l.controle in CONTROLES ? CONTROLES[l.controle] : "";
  const corrigee = l.remplacee ? " · corrigé plus bas" : "";
  return `${DATE.format(l.faitAt)} — ${qui} : ${NATURES[l.nature] ?? "Appel"}${suite}${controle}${corrigee}`;
}

export function BlocAppel({
  donnees,
  role,
  questionOuverte = false,
}: {
  donnees: Donnees;
  role: string;
  /** `equipe.e_mails_demande_appel` : éteint, la question à l'apporteur n'est pas proposée. */
  questionOuverte?: boolean;
}) {
  const d = donnees;
  const cle = nouvelleCleEnvoi();
  const examinables = d.lignes.filter(
    (l) =>
      !l.remplacee &&
      ((l.controle === "doute" && l.controleAt !== null) ||
        ((l.controle === "coherent" || l.controle === "a_controler") && l.controleAt === null)),
  );
  // Se corrige : une ligne de l'équipe, pas examinée (mêmes règles que le serveur), et jamais un « ne plus
  // être contacté » : l'opposition resterait posée. Une ligne déjà remplacée reste montée, sans formulaire,
  // pour que la confirmation de la correction reste affichée.
  const corrigeable = (l: LigneJournal) =>
    l.auteur === "societe" &&
    l.controle === "coherent" &&
    l.controleAt === null &&
    l.suite !== "opposition" &&
    l.suite !== "ne_plus_contacter";
  return (
    <section id="appel" className="mb-6 scroll-mt-4 space-y-6" aria-labelledby="appel-titre">
      <h2 id="appel-titre" className="text-lg font-semibold">
        Appel
      </h2>
      <p>Ne demandez jamais au client de confirmer l&apos;appel.</p>

      <div>
        <h3 className="mb-2 font-semibold">Appels notés</h3>
        {d.lignes.length === 0 ? (
          <p>Aucun appel noté.</p>
        ) : (
          <ul className="space-y-1">
            {d.lignes.map((l) => (
              <li key={l.id}>
                {phrase(l)}
                {corrigeable(l) ? (
                  <FormulaireAppel
                    demandeId={d.demandeId}
                    ligneId={l.id}
                    ligne={l}
                    cleEnvoi={nouvelleCleEnvoi()}
                    derniereLigneId={d.derniereLigneId}
                    action={corrigerAppel}
                    reessayer={reessayerOppositionAppel}
                    principal={false}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-2 font-semibold">Noter un appel</h3>
        <FormulaireAppel
          demandeId={d.demandeId}
          cleEnvoi={cle}
          derniereLigneId={d.derniereLigneId}
          action={enregistrerAppelEquipe}
          reessayer={reessayerOppositionAppel}
          principal={!d.peutReprendre}
        />
      </div>

      {role === "super_admin" && examinables.length > 0 ? (
        <div>
          <h3 className="mb-2 font-semibold">Examiner un appel</h3>
          <ul className="space-y-4">
            {examinables.map((l) => (
              <li key={l.id}>
                <p className="mb-2">{phrase(l)}</p>
                <FormulaireExamen
                  demandeId={d.demandeId}
                  ligneId={l.id}
                  derniereLigneId={d.derniereLigneId}
                  ouvertAt={
                    l.controle === "doute" && l.controleAt ? l.controleAt.toISOString() : null
                  }
                  ouvrir={ouvrirExamenAppel}
                  clore={cloreExamenAppel}
                />
                {questionOuverte && l.auteur === "apporteur" ? (
                  <FormulaireQuestion
                    demandeId={d.demandeId}
                    ligneId={l.id}
                    derniereLigneId={d.derniereLigneId}
                    action={poserQuestionAppel}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Toujours montés : le résultat d'un clic reste affiché même quand la page se rafraîchit. */}
      <GesteReprise
        demandeId={d.demandeId}
        action={reprendreDemande}
        disponible={d.peutReprendre}
        titre="Reprendre la demande"
        principal={d.peutReprendre}
      />
      <GesteSiret
        demandeId={d.demandeId}
        action={ajouterSiret}
        disponible={d.peutAjouterSiret}
        titre="SIRET"
      />
      <GesteExclusion
        demandeId={d.demandeId}
        action={neplusRelancer}
        disponible={d.peutExclure}
        titre="Relances"
      />
    </section>
  );
}
