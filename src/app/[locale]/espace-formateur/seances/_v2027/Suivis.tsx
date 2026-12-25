/**
 * « Accompagnements individuels » de l'espace formateur, version v2027. Idée visuelle : LE CARNET. Le premier écran est
 * une page de carnet à spirale (sable) qui porte le nombre de suivis ; chaque suivi est une ligne du carnet, avec ses
 * trois compteurs (optimisations, comptes rendus, journal).
 *
 * Présentation seulement : la liste est lue par `page.tsx` (inchangé) et le bouton de création est le composant
 * existant (`NewSessionForm`, même action). SERVEUR, aucun JavaScript client ajouté.
 */
import Link from "next/link";

import { NewSessionForm } from "@/components/espace-formateur/NewSessionForm";
import { coachingInterventionLabel, sessionStatutLabel } from "@/server/formateur/coaching-options";
import type { listMySessions } from "@/server/formateur/queries";
import { FORMATEUR_BASE_PATH } from "@/server/formateur/routes";

import { Feuillet, Pastille, Vue, type TonPastille } from "../../_v2027/commun";
import { Picto } from "../../_v2027/pictos";

type Seances = Awaited<ReturnType<typeof listMySessions>>;

const TON: Record<string, TonPastille> = {
  planifiee: "attente",
  realisee: "fait",
  annulee: "arret",
};

export function Suivis2027({ sessions }: { sessions: Seances }) {
  return (
    <Vue feuille="formateur-suivis" classe="fs">
      <header className="fs-hero">
        <div className="fs-hero-t">
          <p className="fv-kick">
            <Picto nom="personne" />
            Une personne à la fois
          </p>
          <h1 className="fv-h1">
            Accompagnements <em className="p27-acc">individuels</em>
          </h1>
          <p className="fs-phrase">
            Le suivi d&apos;une personne à la fois, séance après séance. Sans rapport avec les
            formations de groupe, qui vivent dans « Mes formations ».
          </p>
          <div className="fs-creer">
            <NewSessionForm />
          </div>
        </div>
        <div
          className="fs-carnet"
          role="img"
          aria-label={`${sessions.length} accompagnement${sessions.length > 1 ? "s" : ""}`}
        >
          <span className="fs-carnet-spirale" aria-hidden="true" />
          <b aria-hidden="true">{sessions.length}</b>
          <span aria-hidden="true">suivi{sessions.length > 1 ? "s" : ""}</span>
        </div>
      </header>

      {sessions.length === 0 ? (
        <div className="fv-sec fv-vide">
          <span className="fv-rond fv-rond--grand" aria-hidden="true">
            <Picto nom="carnet" />
          </span>
          <h2 className="fv-h2">Aucun accompagnement</h2>
          <p>
            Si vous n&apos;animez que des formations de groupe, c&apos;est normal : tout se passe
            dans « Mes formations ».
          </p>
        </div>
      ) : (
        <ul className="fv-sec fs-liste">
          {sessions.map((s) => (
            <li key={s.id}>
              <Link href={`${FORMATEUR_BASE_PATH}/seances/${s.id}`} className="fs-ligne">
                <Feuillet date={s.dateSeance} />
                <span className="fs-ligne-c">
                  <span className="fs-titre">{coachingInterventionLabel(s.interventionSlug)}</span>
                  {s.beneficiaireNom ? (
                    <span className="fs-qui">
                      <Picto nom="personne" />
                      {s.beneficiaireNom}
                      {s.beneficiaireEntreprise ? ` (${s.beneficiaireEntreprise})` : ""}
                    </span>
                  ) : null}
                  <Pastille ton={TON[s.statut] ?? "attente"}>
                    {sessionStatutLabel(s.statut)}
                  </Pastille>
                </span>
                <span className="fs-compteurs">
                  <span>
                    <b>{s._count.optimisations}</b> optimisation
                    {s._count.optimisations > 1 ? "s" : ""}
                  </span>
                  <span>
                    <b>{s._count.comptesRendus}</b> compte{s._count.comptesRendus > 1 ? "s" : ""}{" "}
                    rendu{s._count.comptesRendus > 1 ? "s" : ""}
                  </span>
                  <span>
                    <b>{s._count.journaux}</b> entrée{s._count.journaux > 1 ? "s" : ""} de journal
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Vue>
  );
}
