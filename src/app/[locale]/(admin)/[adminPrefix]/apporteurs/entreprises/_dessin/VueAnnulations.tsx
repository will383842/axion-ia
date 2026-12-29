// Nouveau dessin (lot 6-H7) : les rendez-vous annulés à qualifier (contrat 2.8, art. 3.2).
// Les annulations d'avant le contrat 2.11 restent listées : aucune ligne n'est filtrée ici.

import {
  FournisseurConfirmation,
  ZoneConfirmation,
} from "@/components/admin/apporteurs/entreprises/ConfirmationReponse";
import {
  LierReport,
  QualifierAnnulation,
} from "@/components/admin/apporteurs/entreprises/AnnulationRendezVous";
import { TiroirDeclencheur } from "@/components/admin/apporteurs/entreprises/dessin/TiroirDeclencheur";
import { Anciennete } from "@/components/admin/ui/console/Anciennete";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Carte } from "@/components/admin/ui/console/Carte";
import { FeuilleDate } from "@/components/admin/ui/console/FeuilleDate";
import type { AnnulationVue } from "@/features/apporteurs-reseau/annulations-console";
import { heureConsole } from "@/features/apporteurs-reseau/statut-rendez-vous";

import { feuille, joursDepuis } from "./commun";
import { EnTete } from "./EnTete";

export function VueAnnulationsDessin({
  aQualifier,
  enAttenteDeReport,
  administrateur,
  maintenant,
}: {
  aQualifier: ReadonlyArray<AnnulationVue>;
  enAttenteDeReport: ReadonlyArray<AnnulationVue>;
  administrateur: boolean;
  maintenant: Date;
}) {
  return (
    <FournisseurConfirmation onglet="page" className="flex flex-col gap-5">
      <EnTete titre="Rendez-vous annulés" />
      <p className="doux">
        Dites qui a annulé chaque rendez-vous. Tant que ce n&apos;est pas fait, la réservation reste
        retenue.
      </p>
      <ZoneConfirmation />

      <h2>À qualifier ({aQualifier.length})</h2>
      {aQualifier.length === 0 ? (
        <Carte>
          <p>Aucun rendez-vous annulé en attente.</p>
        </Carte>
      ) : (
        <ul className="flex flex-col gap-4">
          {aQualifier.map((a) => (
            <Carte comme="li" key={a.id} lisere="ambre" className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <FeuilleDate {...feuille(a.prevuAt ?? a.constateeAt)} />
                <div className="flex-1 [overflow-wrap:anywhere]">
                  <h3 className="text-[18px] font-bold">{a.denomination}</h3>
                  <p className="doux">
                    Qui a annulé ? Fixé le {a.prevuAt ? heureConsole(a.prevuAt) : "date inconnue"},
                    constaté le {heureConsole(a.constateeAt)}, rappel le {heureConsole(a.echeance)}.
                  </p>
                </div>
              </div>
              <Anciennete
                jours={joursDepuis(a.constateeAt, maintenant)}
                delai={joursDepuis(a.constateeAt, a.echeance)}
              />
              {administrateur ? <QualifierAnnulation id={a.id} /> : null}
            </Carte>
          ))}
        </ul>
      )}

      <Carte aria-label="Annulés par l'entreprise, encore dans leurs 15 jours">
        <h2 className="mb-3">
          Annulés par l&apos;entreprise, encore dans leurs 15 jours ({enAttenteDeReport.length})
        </h2>
        <ul className="flex flex-col divide-y divide-[color:var(--cd-trait)]">
          {enAttenteDeReport.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar nom={a.denomination} entreprise />
              <span className="flex-[1_1_12rem] [overflow-wrap:anywhere]">
                <span className="block font-semibold">{a.denomination}</span>
                <span className="doux block">
                  La réservation cesse d&apos;être retenue après le {heureConsole(a.echeance)} sans
                  report convenu.
                </span>
              </span>
              <FeuilleDate {...feuille(a.echeance)} />
              {administrateur ? (
                <TiroirDeclencheur
                  declencheur={{
                    type: "bouton",
                    libelle: "Relier un report",
                    nom: `Relier un report pour ${a.denomination}`,
                  }}
                  titre={a.denomination}
                >
                  <LierReport id={a.id} options={a.autresRendezVous} />
                </TiroirDeclencheur>
              ) : null}
            </li>
          ))}
        </ul>
      </Carte>
    </FournisseurConfirmation>
  );
}
