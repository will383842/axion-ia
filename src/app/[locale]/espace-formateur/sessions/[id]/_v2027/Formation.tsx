/**
 * Fiche d'une formation de groupe, version v2027. Idée visuelle : LA FEUILLE DE ROUTE. Un bandeau mocha porte le jour
 * de départ en grand et l'essentiel pour arriver (où, quand, combien) ; dessous, une rangée de raccourcis mène d'un
 * pouce à chaque étape (réponse, kit, participants, émargement), et les participants se lisent avec leur présence en
 * barre.
 *
 * Présentation seulement : la session et tout ce qui l'entoure sont lus par `page.tsx` APRÈS la garde de propriété
 * (inchangée). Les blocs d'action (contresignature, bilan, évaluation, émargement, relevé) sont les composants de
 * l'espace, construits par la page avec leurs actions serveur et passés ici tels quels. POLITIQUE DE CHAMPS STAGIAIRE
 * inchangée : jamais d'e-mail, jamais de détail de handicap, seulement le drapeau « besoin d'adaptation déclaré ».
 * SERVEUR, aucun JavaScript client ajouté.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { MissionReponseForm } from "@/components/espace-formateur/MissionReponseForm";
import {
  FORMATEUR_SESSIONS_PATH,
  MODALITE_LABELS,
  ROLE_FORMATEUR_LABELS,
  STATUT_INSCRIPTION_LABELS,
  STATUT_SESSION_LABELS,
  libelle,
} from "@/server/formateur/collectif-labels";
import type { getTrainingSessionForFormateur } from "@/server/formateur/collectif-queries";
import type { lireKitFormateur } from "@/server/formateur/kit-queries";
import { FORMATEUR_BASE_PATH } from "@/server/formateur/routes";
import {
  LIBELLE_STATUT_MISSION,
  MOTIF_REFUS_MIN,
  type lireMissionCourante,
} from "@/server/qualiopi/trainers/mission-formateur";

import { Feuillet, Pastille, Vue, type TonPastille } from "../../../_v2027/commun";
import { Picto, type NomPicto } from "../../../_v2027/pictos";

type Session = NonNullable<Awaited<ReturnType<typeof getTrainingSessionForFormateur>>>;
type Kit = Awaited<ReturnType<typeof lireKitFormateur>>;
type MissionCourante = Awaited<ReturnType<typeof lireMissionCourante>>;

const dateFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  // Même fuseau que le feuillet de calendrier : sinon une date proche de minuit s'affiche avec un jour d'écart.
  timeZone: "Europe/Paris",
});

const TON: Record<string, TonPastille> = {
  planifiee: "attente",
  en_cours: "cours",
  realisee: "fait",
  annulee: "arret",
  reportee: "attente",
};

function Tuile({
  picto,
  nom,
  large = false,
  children,
}: {
  picto: NomPicto;
  nom: string;
  large?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={large ? "fn-tuile fn-tuile--large" : "fn-tuile"}>
      <dt>
        <Picto nom={picto} />
        {nom}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

function initiales(prenom: string, nom: string): string {
  return `${prenom.charAt(0)}${nom.charAt(0)}`.toUpperCase();
}

export function Formation2027({
  session,
  horaires,
  lieu,
  contact,
  effectif,
  mission,
  refusLibre,
  pageMission,
  sessionAVenir,
  kit,
  demandeContresignature,
  finFormation,
  evaluation,
  emargement,
  releve,
}: {
  session: Session;
  horaires: string | null | undefined;
  lieu: string;
  contact: string | null | undefined;
  effectif: string;
  mission: MissionCourante;
  refusLibre: boolean;
  pageMission: boolean;
  sessionAVenir: boolean;
  kit: Kit;
  /** Blocs d'action de l'espace, construits par la page (composants et actions inchangés). */
  demandeContresignature: ReactNode;
  finFormation: ReactNode;
  evaluation: ReactNode;
  emargement: ReactNode;
  /** `null` : aucun relevé de connexion généré (cas normal d'une session en présentiel). */
  releve: ReactNode | null;
}) {
  const aRepondre = mission !== null && mission.statut === "en_attente" && sessionAVenir;

  return (
    <Vue feuille="formateur-formation" classe="fn">
      <Link href={FORMATEUR_SESSIONS_PATH} className="fv-retour">
        <Picto nom="fleche" />
        Mes formations
      </Link>

      {/* 1. La feuille de route */}
      <header className="fn-hero">
        <Feuillet date={session.dateDebut} classe="fn-feuillet" />
        <div className="fn-hero-t">
          <p className="fn-etat">
            <Pastille ton={TON[session.statut] ?? "attente"}>
              {libelle(STATUT_SESSION_LABELS, session.statut)}
            </Pastille>
            <span className="fn-num">{session.numero}</span>
          </p>
          <h1 className="fv-h1 fn-h1">{session.titreSession}</h1>
          <p className="fn-role">
            <Picto nom="badge" />
            Votre rôle : <strong>{libelle(ROLE_FORMATEUR_LABELS, session.role)}</strong>
          </p>
        </div>
        <ul className="fn-reperes" aria-label="L'essentiel">
          <li>
            <Picto nom="calendrier" />
            <span>
              Du {dateFmt.format(session.dateDebut)}
              <br />
              au {dateFmt.format(session.dateFin)}
            </span>
          </li>
          {lieu ? (
            <li>
              <Picto nom="lieu" />
              <span>{lieu}</span>
            </li>
          ) : null}
          <li>
            <Picto nom="groupe" />
            <span>{effectif}</span>
          </li>
        </ul>
      </header>

      {/* Raccourcis : d'un pouce vers chaque étape de la page. */}
      <nav className="fn-raccourcis" aria-label="Dans cette page">
        {aRepondre ? <a href="#reponse">Répondre</a> : null}
        <a href="#pratique">Infos pratiques</a>
        {kit !== null ? <a href="#kit">Kit imprimé</a> : null}
        <a href="#participants">Participants</a>
        <a href="#emargement">Émargement</a>
        {releve !== null ? <a href="#releve">Relevé</a> : null}
      </nav>

      {/* Demande de contresignature, bilan de fin de formation, évaluation finale : en tête, comme aujourd'hui. */}
      <div className="fn-actions">
        {demandeContresignature}
        {finFormation}
        {evaluation}
      </div>

      {/* Mission : la réponse du formateur. Rien si aucune sollicitation n'a jamais été faite. */}
      {aRepondre && mission !== null ? (
        <section id="reponse" className="fv-sec fn-reponse">
          <h2 className="fv-h2">Cette mission attend votre réponse</h2>
          <MissionReponseForm
            cible={{ missionId: mission.id }}
            resume={`Proposée le ${dateFmt.format(mission.solliciteAt)} comme ${libelle(ROLE_FORMATEUR_LABELS, mission.role).toLowerCase()}. Acceptez-vous d'animer cette session\u00a0?${refusLibre ? "" : " Un refus doit être motivé."}`}
            motifMin={MOTIF_REFUS_MIN}
            refusLibre={refusLibre}
          />
        </section>
      ) : mission !== null ? (
        <p className="fv-sec fv-retour-msg fn-mission">
          <span>
            Mission {LIBELLE_STATUT_MISSION[mission.statut].toLowerCase()}
            {mission.reponduAt !== null ? ` le ${dateFmt.format(mission.reponduAt)}` : ""}.
            {session.convocationJ7EnvoyeeAt !== null
              ? ` Informations pratiques envoyées le ${dateFmt.format(session.convocationJ7EnvoyeeAt)}.`
              : ""}
            {pageMission ? (
              <>
                {" "}
                <Link href={`${FORMATEUR_BASE_PATH}?mission=${mission.id}`} className="fv-lien">
                  Voir ma mission
                </Link>
              </>
            ) : null}
          </span>
        </p>
      ) : null}

      {/* 2. Infos pratiques : chaque ligne s'affiche si elle est renseignée, jamais de « — ». */}
      <section id="pratique" className="fv-sec" aria-labelledby="fn-pratique-t">
        <h2 id="fn-pratique-t" className="fv-h2 fn-t">
          Pour arriver et entrer
        </h2>
        <dl className="fn-tuiles">
          <Tuile picto="calendrier" nom="Dates">
            Du {dateFmt.format(session.dateDebut)}
            <br />
            au {dateFmt.format(session.dateFin)}
          </Tuile>
          <Tuile picto="ecran" nom="Modalité">
            {libelle(MODALITE_LABELS, session.modalite)}
          </Tuile>
          {horaires ? (
            <Tuile picto="horloge" nom="Horaires" large>
              {horaires}
            </Tuile>
          ) : null}
          {lieu ? (
            <Tuile picto="lieu" nom="Lieu" large>
              {lieu}
            </Tuile>
          ) : null}
          {session.lieuSalle ? (
            <Tuile picto="boussole" nom="Salle">
              {session.lieuSalle}
            </Tuile>
          ) : null}
          {session.lieuVisioUrl ? (
            <Tuile picto="ecran" nom="Visioconférence" large>
              <a
                href={session.lieuVisioUrl}
                className="fv-lien fn-visio"
                rel="noopener noreferrer"
                target="_blank"
              >
                {session.lieuVisioUrl}
              </a>
            </Tuile>
          ) : null}
          {contact ? (
            <Tuile picto="telephone" nom="Contact sur place" large>
              {contact}
            </Tuile>
          ) : null}
          <Tuile picto="groupe" nom="Effectif">
            {effectif}
          </Tuile>
          {session.consignesAcces ? (
            <Tuile picto="cle" nom="Consignes d'accès" large>
              <span className="fn-pre">{session.consignesAcces}</span>
            </Tuile>
          ) : null}
          {session.dureeReelleHeures !== null ? (
            <Tuile picto="horloge" nom="Durée réelle">
              {session.dureeReelleHeures} h
            </Tuile>
          ) : null}
          <Tuile picto="badge" nom="Votre rôle">
            {libelle(ROLE_FORMATEUR_LABELS, session.role)}
          </Tuile>
        </dl>
        {/* Rôle et droit de clôture */}
        <p className="fn-cloture">
          Vous consultez cette formation en tant que{" "}
          <strong>{libelle(ROLE_FORMATEUR_LABELS, session.role).toLowerCase()}</strong>.
          {session.peutCloturerEmargement === false
            ? " Seul le formateur principal peut clôturer l'émargement de cette session."
            : ""}
        </p>
      </section>

      {/* Kit formateur imprimé : la parade quand l'outil tombe en salle */}
      {kit !== null ? (
        <section id="kit" className="fv-sec fn-kit" aria-labelledby="fn-kit-t">
          <span className="fn-kit-pic" aria-hidden="true">
            <Picto nom="livre" />
          </span>
          <div className="fn-kit-c">
            <h2 id="fn-kit-t" className="fv-h2">
              Kit formateur imprimé
            </h2>
            <p>
              Le classeur des plans B : sorties de démonstration, grilles, corrigés et trames. À
              imprimer <strong>avant</strong> la session — c&apos;est ce qui vous reste quand
              l&apos;outil tombe en panne devant la salle.
            </p>
            <p className="fn-kit-meta">
              Version&nbsp;{kit.version} · {Math.round(kit.sizeBytes / 1024)}&nbsp;Ko
              {kit.publieLe !== null ? ` · publié le ${dateFmt.format(kit.publieLe)}` : ""}
            </p>
            <a href={`/api/espace-formateur/kit/${session.id}`} className="p27-btn fn-kit-btn">
              Télécharger le kit (PDF)
            </a>
            <p className="fn-kit-meta">
              Les corrigés sont dedans : ne le laissez pas sur la table des stagiaires.
            </p>
          </div>
        </section>
      ) : null}

      {/* 3. Participants */}
      <section id="participants" className="fv-sec" aria-labelledby="fn-part-t">
        <h2 id="fn-part-t" className="fv-h2 fn-t">
          Participants <span className="fn-compte">{session.inscrits.length}</span>
        </h2>
        {session.inscrits.length === 0 ? (
          <div className="fv-vide">
            <span className="fv-rond fv-rond--grand" aria-hidden="true">
              <Picto nom="groupe" />
            </span>
            <p>Aucun participant inscrit à cette session pour le moment.</p>
          </div>
        ) : (
          <ul className="fn-participants">
            {session.inscrits.map((p) => (
              <li key={p.id} className="fn-participant">
                <span className="fn-avatar" aria-hidden="true">
                  {initiales(p.prenom, p.nom)}
                </span>
                <div className="fn-participant-c">
                  <p className="fn-nom">
                    {p.prenom} {p.nom}
                  </p>
                  {p.fonction !== null || p.entreprise !== null ? (
                    <p className="fn-poste">
                      {[p.fonction, p.entreprise].filter((v) => v !== null).join(" · ")}
                    </p>
                  ) : null}
                  {p.besoinAdaptationDeclare === true ? (
                    <p className="fn-adaptation">besoin d&apos;adaptation déclaré</p>
                  ) : null}
                  {p.mesuresAdaptation !== null ? (
                    <p className="fn-adaptation">mesures prévues : {p.mesuresAdaptation}</p>
                  ) : null}
                </div>
                <p className="fn-statut">{libelle(STATUT_INSCRIPTION_LABELS, p.statut)}</p>
                <p className="fn-presence">
                  <span className="fn-presence-l">Présence</span>
                  <span className="fn-presence-v">
                    {p.tauxPresencePct !== null ? `${p.tauxPresencePct} %` : "—"}
                  </span>
                  {p.tauxPresencePct !== null ? (
                    <span className="fn-barre" aria-hidden="true">
                      <span
                        style={{ inlineSize: `${Math.max(0, Math.min(100, p.tauxPresencePct))}%` }}
                      />
                    </span>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 4. Émargement : `id="emargement"` est l'ancre visée par la demande de contresignature (e-mail, accueil). */}
      <section id="emargement" className="fv-sec fn-emargement" aria-labelledby="fn-emar-t">
        <h2 id="fn-emar-t" className="fv-h2 fn-t">
          Émargement
        </h2>
        <p className="fv-note">
          Faites signer un stagiaire qui n&apos;a pas pu utiliser son lien personnel. Vous attestez
          alors de son identité : votre nom sera enregistré avec la signature. Puis contresignez
          chaque demi-journée : c&apos;est la signature du formateur, exigée en plus de celle des
          stagiaires pour que la feuille soit probante.
        </p>
        <div className="fn-feuille">{emargement}</div>
      </section>

      {/* Relevé de connexion : seulement si un relevé a été généré (une session en présentiel n'en a pas). */}
      {releve !== null && (
        <section id="releve" className="fv-sec fn-emargement" aria-labelledby="fn-releve-t">
          <h2 id="fn-releve-t" className="fv-h2 fn-t">
            Relevé de connexion
          </h2>
          <p className="fv-note">
            Le relevé atteste la réalité du distanciel. Il porte deux signatures internes : la vôtre
            et le visa du responsable pédagogique.
          </p>
          <div className="fn-feuille">{releve}</div>
        </section>
      )}
    </Vue>
  );
}
