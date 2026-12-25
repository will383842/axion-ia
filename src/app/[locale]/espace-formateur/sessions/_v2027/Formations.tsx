/**
 * « Mes formations » de l'espace formateur, version v2027. Idée visuelle : L'AGENDA. Chaque formation s'ouvre par son
 * feuillet de calendrier (le jour en grand), et le premier écran pose une page d'agenda en pêche qui compte les
 * formations et les range par état.
 *
 * Présentation seulement : la liste est lue par `page.tsx` (inchangé) ; les libellés d'état et de rôle sont ceux de
 * `collectif-labels`. SERVEUR, aucun JavaScript client.
 */
import Link from "next/link";

import {
  ROLE_FORMATEUR_LABELS,
  STATUT_SESSION_LABELS,
  formatDateCourte,
  libelle,
} from "@/server/formateur/collectif-labels";
import type { listMyTrainingSessions } from "@/server/formateur/collectif-queries";

import { Feuillet, Pastille, Vue, type TonPastille } from "../../_v2027/commun";
import { Picto } from "../../_v2027/pictos";

type Sessions = Awaited<ReturnType<typeof listMyTrainingSessions>>;

const TON: Record<string, TonPastille> = {
  planifiee: "attente",
  en_cours: "cours",
  realisee: "fait",
  annulee: "arret",
  reportee: "attente",
};

export function Formations2027({ sessions }: { sessions: Sessions }) {
  // Décompte par état, dans l'ordre où les états apparaissent dans la liste (aucun tri ajouté).
  const parEtat = new Map<string, number>();
  for (const s of sessions) parEtat.set(s.statut, (parEtat.get(s.statut) ?? 0) + 1);

  return (
    <Vue feuille="formateur-formations" classe="ff">
      <header className="ff-hero">
        <div className="ff-hero-t">
          <p className="fv-kick">
            <Picto nom="groupe" />
            Formations de groupe
          </p>
          <h1 className="fv-h1">
            Mes <em className="p27-acc">formations</em>
          </h1>
          <p className="ff-phrase">
            Journées, participants et feuilles de présence, au même endroit.
          </p>
        </div>
        <div
          className="ff-agenda"
          role="img"
          aria-label={`${sessions.length} formation${sessions.length > 1 ? "s" : ""}`}
        >
          <span className="ff-agenda-anneaux" aria-hidden="true" />
          <b aria-hidden="true">{sessions.length}</b>
          <span className="ff-agenda-l" aria-hidden="true">
            formation{sessions.length > 1 ? "s" : ""}
          </span>
        </div>
        {parEtat.size > 0 ? (
          <ul className="ff-etats" aria-label="Répartition par état">
            {[...parEtat].map(([statut, n]) => (
              <li key={statut}>
                {libelle(STATUT_SESSION_LABELS, statut)} <b>{n}</b>
              </li>
            ))}
          </ul>
        ) : null}
      </header>

      {sessions.length === 0 ? (
        <div className="fv-sec fv-vide">
          <span className="fv-rond fv-rond--grand" aria-hidden="true">
            <Picto nom="calendrier" />
          </span>
          <p>Aucune formation collective ne vous est affectée pour le moment.</p>
        </div>
      ) : (
        <ul className="fv-sec ff-liste">
          {sessions.map((s) => (
            <li key={s.id}>
              <Link href={`/fr/espace-formateur/sessions/${s.id}`} className="ff-carte">
                <Feuillet date={s.dateDebut} />
                <span className="ff-carte-c">
                  <span className="ff-carte-haut">
                    <Pastille ton={TON[s.statut] ?? "attente"}>
                      {libelle(STATUT_SESSION_LABELS, s.statut)}
                    </Pastille>
                    <span className="ff-num">{s.numero}</span>
                  </span>
                  <span className="ff-titre">{s.titreSession}</span>
                  <span className="ff-ligne">
                    <Picto nom="calendrier" />
                    {formatDateCourte(s.dateDebut)} → {formatDateCourte(s.dateFin)}
                  </span>
                  {s.lieuVille ? (
                    <span className="ff-ligne">
                      <Picto nom="lieu" />
                      {s.lieuVille}
                    </span>
                  ) : null}
                  <span className="ff-bas">
                    {s.role ? (
                      <span className="ff-role">
                        <Picto nom="badge" />
                        {libelle(ROLE_FORMATEUR_LABELS, s.role)}
                      </span>
                    ) : null}
                    <span className="ff-inscrits">
                      <Picto nom="groupe" />
                      {s.nbInscrits} inscrit{s.nbInscrits > 1 ? "s" : ""}
                    </span>
                  </span>
                </span>
                <span className="ff-go" aria-hidden="true">
                  <Picto nom="fleche" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Vue>
  );
}
