/**
 * Réponse à une proposition de mission par le lien de l'e-mail, version v2027. Idée visuelle : LE BILLET. La mission
 * tient sur un billet à talon détachable : à gauche le talon (le jour en grand, le rôle), à droite le trajet (formation,
 * dates, modalité, lieu, effectif), et la réponse se donne juste dessous.
 *
 * Présentation seulement : la mission est lue par `page.tsx` avec le jeton (inchangé) ; le formulaire de réponse, le
 * message après délai et la proposition chiffrée sont les composants existants, avec les mêmes actions et les mêmes
 * conditions d'affichage (échéance, statut). Aucun montant n'est calculé ici. Page publique par lien : pas de menu.
 */
import Link from "next/link";

import { MissionMessageApresDelai } from "@/components/espace-formateur/MissionMessageApresDelai";
import { MissionReponseForm } from "@/components/espace-formateur/MissionReponseForm";
import { PropositionSixLignes } from "@/components/espace-formateur/PropositionSixLignes";
import {
  PHRASE_LIBERTE,
  REPONSE_ENREGISTREE,
  SUITE_APRES_REPONSE,
} from "@/components/espace-formateur/mission-copy";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { MODALITE_LABELS, ROLE_FORMATEUR_LABELS } from "@/server/formateur/collectif-labels";
import { FORMATEUR_CONNEXION_PATH } from "@/server/formateur/routes";

import { Feuillet } from "../../../_v2027/commun";
import { Picto, type NomPicto } from "../../../_v2027/pictos";

/*
 * Formes des données, décrites ici plutôt qu'importées : le domaine Qualiopi reste cloisonné (garde
 * `qualiopi:isolation-check`), c'est `page.tsx` qui le lit et qui passe ses résultats.
 */
type PropositionChiffree = React.ComponentProps<typeof PropositionSixLignes>["proposition"];
type Mission = {
  statut: string;
  role: keyof typeof ROLE_FORMATEUR_LABELS;
  echeanceReponseAt: Date | null;
  delaiDepasse: boolean;
  trainer: { prenom: string; nom: string };
  session: {
    numero: string;
    titreSession: string;
    dateDebut: Date;
    dateFin: Date;
    modalite: string;
    lieu: string | null;
    effectif: string;
  };
} | null;

const dateFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  // Même fuseau que le feuillet de calendrier : sinon une date proche de minuit s'affiche avec un jour d'écart.
  timeZone: "Europe/Paris",
});

function Ligne({
  picto,
  nom,
  children,
}: {
  picto: NomPicto;
  nom: string;
  children: React.ReactNode;
}) {
  return (
    <div className="fm-ligne">
      <dt>
        <Picto nom={picto} />
        {nom}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

export function Mission2027({
  token,
  mission,
  chiffree,
  refusLibre,
  motifMin,
  libelleStatut,
  actionApresDelai,
}: {
  token: string;
  mission: Mission;
  chiffree: PropositionChiffree | null;
  refusLibre: boolean;
  /** Longueur minimale du motif de refus (constante du domaine, passée par la page). */
  motifMin: number;
  /** Libellé du statut de la mission (`LIBELLE_STATUT_MISSION`), résolu par la page ; vide si le lien est mort. */
  libelleStatut: string;
  /** Action serveur du message après délai, celle de la page actuelle. */
  actionApresDelai: React.ComponentProps<typeof MissionMessageApresDelai>["action"];
}) {
  const lieu = mission?.session.lieu ?? chiffree?.lieu ?? null;
  return (
    <CadrePage2027 cle="espace-formateur">
      <FeuillePage2027 cle="espace-formateur-a" />
      <FeuillePage2027 cle="formateur-commun" />
      <FeuillePage2027 cle="formateur-mission" />
      <div className="fv fm">
        <div className="p27-in fm-in">
          <header className="fm-entete">
            <p className="fv-kick">
              <Picto nom="boussole" />
              Espace formateur
            </p>
            <h1 className="fv-h1">
              Proposition de <em className="p27-acc">mission</em>
            </h1>
            {mission !== null ? (
              <p className="fm-bonjour">
                Bonjour {mission.trainer.prenom} {mission.trainer.nom} — vous êtes sollicité comme{" "}
                {ROLE_FORMATEUR_LABELS[mission.role].toLowerCase()}.
              </p>
            ) : null}
            {/* Téléphone : la réponse est plus bas que le billet, ce bouton y mène d'un pouce. */}
            {mission !== null && mission.statut === "en_attente" && !mission.delaiDepasse ? (
              <a className="p27-btn fm-btn" href="#reponse">
                Répondre à la proposition
              </a>
            ) : null}
          </header>

          {mission === null ? (
            <div className="fm-perdu">
              <span className="fv-rond fv-rond--grand" aria-hidden="true">
                <Picto nom="cle" />
              </span>
              <h2 className="fv-h2">Ce lien n&apos;est plus valide.</h2>
              <p>
                Il a expiré, ou la proposition a été retirée. Si vous pensez que c&apos;est une
                erreur, connectez-vous à votre espace : vos propositions en attente y figurent.
              </p>
              <Link href={FORMATEUR_CONNEXION_PATH} className="p27-btn">
                Me connecter
              </Link>
            </div>
          ) : (
            <div className="fm-grille">
              {/* Le billet */}
              <div className="fm-billet">
                <div className="fm-talon">
                  <Feuillet date={mission.session.dateDebut} classe="fm-feuillet" />
                  <p className="fm-role">{ROLE_FORMATEUR_LABELS[mission.role]}</p>
                  <p className="fm-numero">{mission.session.numero}</p>
                </div>
                <dl className="fm-trajet">
                  <Ligne picto="livre" nom="Formation">
                    <strong>{mission.session.titreSession}</strong>
                  </Ligne>
                  <Ligne picto="calendrier" nom="Dates">
                    {/* Proposition chiffrée : SES journées, une par ligne (en co-animation, pas toutes celles de la session). */}
                    {chiffree !== null ? (
                      <ul>
                        {chiffree.lignesJours.map((j) => (
                          <li key={j}>{j}</li>
                        ))}
                      </ul>
                    ) : (
                      <>
                        Du {dateFmt.format(mission.session.dateDebut)}
                        <br />
                        au {dateFmt.format(mission.session.dateFin)}
                      </>
                    )}
                  </Ligne>
                  <Ligne picto="ecran" nom="Modalité">
                    {MODALITE_LABELS[mission.session.modalite] ?? mission.session.modalite}
                  </Ligne>
                  {lieu !== null ? (
                    <Ligne picto="lieu" nom="Lieu">
                      {lieu}
                    </Ligne>
                  ) : null}
                  <Ligne picto="groupe" nom="Effectif">
                    {mission.session.effectif}
                  </Ligne>
                </dl>
              </div>

              <div id="reponse" className="fm-reponse">
                {chiffree !== null ? (
                  <div className="fm-chiffree efa">
                    <PropositionSixLignes
                      proposition={chiffree}
                      echeance={mission.echeanceReponseAt}
                      sansRappel
                    />
                    {/* Délai dépassé : plus rien à accepter ni à refuser. Refus libre : le formulaire dit déjà cette phrase. */}
                    {mission.delaiDepasse ||
                    (refusLibre && mission.statut === "en_attente") ? null : (
                      <p className="fm-liberte">{PHRASE_LIBERTE}</p>
                    )}
                  </div>
                ) : null}

                {/* L'ÉCHÉANCE, et pas seulement le statut : entre l'échéance et le passage du cron, la mission est
                    encore `en_attente` en base. Mêmes conditions que la page actuelle. */}
                {mission.statut === "en_attente" && !mission.delaiDepasse ? (
                  <div className="fm-form efa">
                    <MissionReponseForm
                      cible={{ token }}
                      resume={
                        refusLibre
                          ? "Acceptez-vous d'animer cette session\u00a0?"
                          : "Acceptez-vous d'animer cette session\u00a0? Un refus doit être motivé\u00a0: il nous aide à réaffecter la session rapidement."
                      }
                      motifMin={motifMin}
                      refusLibre={refusLibre}
                    />
                  </div>
                ) : (
                  <>
                    <div role="status" className="fm-etat">
                      <h2 className="fv-h2">
                        {refusLibre && mission.statut === "refusee"
                          ? REPONSE_ENREGISTREE
                          : mission.statut === "acceptee" || mission.statut === "refusee"
                            ? SUITE_APRES_REPONSE[mission.statut].titre
                            : mission.delaiDepasse
                              ? "Le délai de réponse est dépassé."
                              : `Cette proposition n'attend plus de réponse : ${libelleStatut.toLowerCase()}.`}
                      </h2>
                      {refusLibre && mission.statut === "refusee" ? null : (
                        <p>
                          {mission.statut === "acceptee" || mission.statut === "refusee"
                            ? SUITE_APRES_REPONSE[mission.statut].suite
                            : mission.delaiDepasse
                              ? "La session peut être confiée à quelqu'un d'autre."
                              : "Pour revoir vos missions, connectez-vous à votre espace."}
                        </p>
                      )}
                      <Link href={FORMATEUR_CONNEXION_PATH} className="fv-lien fv-lien--haut">
                        Me connecter à mon espace
                      </Link>
                    </div>
                    {/* Canal de rattrapage : jamais quand la proposition peut encore être acceptée par ce lien. */}
                    {mission.statut !== "acceptee" && mission.statut !== "refusee" ? (
                      <div className="fm-form efa">
                        <MissionMessageApresDelai token={token} action={actionApresDelai} />
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </CadrePage2027>
  );
}
