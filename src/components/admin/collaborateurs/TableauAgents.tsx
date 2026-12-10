// « Ma page web » (lot 12) : le tableau de l'équipe d'agents IA. Composant SERVEUR, lecture seule : des libellés fixes, des
// codes et des nombres. Aucun bouton, aucun nom, aucun texte de la page.
import {
  LIBELLES_CAUSE,
  LIBELLES_DECISION,
  LIBELLES_ETAT_ETAPE,
  type LigneTableau,
  type TotauxMois,
} from "@/server/equipe/chef/tableau";

const FORMAT = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formaterDollars = (x: number): string => `${FORMAT.format(x)} $`;

export function TotauxAgents({ totaux }: { totaux: TotauxMois }) {
  return (
    <section aria-label="Équipe d'agents IA, total du mois" className="mb-6 space-y-1">
      <h2 className="text-xl font-semibold">Équipe d&apos;agents IA : ce mois-ci</h2>
      <ul className="list-disc pl-5">
        <li>{`Pages préparées : ${totaux.preparees}`}</li>
        <li>{`Pages publiées par Will : ${totaux.publieesParWill}`}</li>
        <li>{`Pages bloquées : ${totaux.bloquees}`}</li>
        <li>
          {`Coût moyen par page : ${totaux.coutMoyenUsd === null ? "—" : formaterDollars(totaux.coutMoyenUsd)}`}
        </li>
      </ul>
      <p className="text-sm">Ces chiffres servent à décider ; ils ne brident rien.</p>
    </section>
  );
}

export function TableauAgents({ ligne }: { ligne: LigneTableau }) {
  return (
    <section aria-label="Étapes de l'équipe d'agents IA" className="space-y-2">
      <h3 className="font-semibold">Équipe d&apos;agents IA : étapes</h3>
      <table className="w-full text-left">
        <thead>
          <tr>
            <th>Étape</th>
            <th>État</th>
            <th>Détail</th>
          </tr>
        </thead>
        <tbody>
          {ligne.etapes.map((e) => (
            <tr key={e.etape}>
              <th scope="row">{e.libelle}</th>
              <td>{LIBELLES_ETAT_ETAPE[e.etat]}</td>
              <td>
                {e.etape === "decision" ? LIBELLES_DECISION[ligne.decision] : (e.detail ?? "—")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {`Reprises : ${ligne.cycles} · coût de la page : ${formaterDollars(ligne.coutUsd)}`}
        {ligne.cause ? ` · cause du blocage : ${LIBELLES_CAUSE[ligne.cause]}` : ""}
      </p>
    </section>
  );
}
