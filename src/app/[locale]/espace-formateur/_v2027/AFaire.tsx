/**
 * Accueil « À faire » de l'espace formateur, version v2027. Idée visuelle : LE COMPTEUR. Un grand chiffre sur un carton
 * mocha dit d'un coup d'œil combien de choses attendent, et trois tickets le détaillent (missions, à signer, à traiter).
 *
 * Présentation seulement : toutes les données sont lues par `page.tsx` (inchangé) et passées ici ; les composants de
 * signature et d'échéances sont ceux de l'espace, tels quels, avec les mêmes actions serveur. Aucun montant calculé :
 * le total d'une proposition est celui que `lirePropositionChiffree` a rendu. SERVEUR, aucun JavaScript client ajouté.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { EcheancesFormateur } from "@/components/espace-formateur/EcheancesFormateur";
import {
  SignatureDocument,
  type SignatureDocumentProps,
} from "@/components/espace-formateur/SignatureDocument";
import { FORMATEUR_SESSIONS_PATH } from "@/server/formateur/collectif-labels";
import type { EcheanceFormateur } from "@/server/formateur/echeances-formateur";
import { FORMATEUR_BASE_PATH } from "@/server/formateur/routes";

import { Feuillet, Vue } from "./commun";
import { Picto, type NomPicto } from "./pictos";

/*
 * Formes des données, décrites ici plutôt qu'importées : le domaine Qualiopi reste cloisonné (garde
 * `qualiopi:isolation-check`), c'est `page.tsx` qui le lit et qui passe ses résultats.
 */
type PieceASigner = Pick<
  SignatureDocumentProps,
  | "documentGenereId"
  | "numero"
  | "parties"
  | "peutAgir"
  | "motifBlocage"
  | "mentions"
  | "mentionVersion"
  | "plafondProbant"
>;
interface MissionAConfirmer {
  id: string;
  solliciteAt: Date;
  echeanceReponseAt: Date | null;
  session: { id: string; numero: string; titreSession: string; dateDebut: Date; dateFin: Date };
}
interface LettreASigner extends PieceASigner {
  estCadre: boolean;
  periodeLisible: string | null;
  sessionTitre: string | null;
  sessionNumero: string | null;
}
interface ContratASigner extends PieceASigner {
  natureLisible: string;
  emisLeLisible: string;
}
type Missions = ReadonlyArray<MissionAConfirmer>;
type Lettres = ReadonlyArray<LettreASigner>;
type Contrats = ReadonlyArray<ContratASigner>;

const dateCourte = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const reponseAvant = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

function Ticket({
  n,
  libelle,
  picto,
  href,
}: {
  n: number;
  libelle: string;
  picto: NomPicto;
  href: string;
}) {
  const contenu = (
    <>
      <Picto nom={picto} />
      <b>{n}</b>
      <span>{libelle}</span>
    </>
  );
  // Un compteur à zéro n'a pas de section à atteindre : il reste un simple repère, non cliquable.
  return n > 0 ? (
    <a className="fa-ticket" href={href}>
      {contenu}
    </a>
  ) : (
    <div className="fa-ticket fa-ticket--zero">{contenu}</div>
  );
}

function Bloc({
  id,
  picto,
  titre,
  children,
}: {
  id: string;
  picto: NomPicto;
  titre: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="fv-sec fa-bloc" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className="fv-h2 fa-bloc-t">
        <span className="fv-rond" aria-hidden="true">
          <Picto nom={picto} />
        </span>
        {titre}
      </h2>
      {children}
    </section>
  );
}

export function AFaire2027({
  phrase,
  missions,
  totaux,
  echeances,
  contrats,
  lettres,
  aSigner,
  signerContrat,
  signerLettre,
}: {
  /** La phrase d'accueil, composée par la page (mêmes mots que la version actuelle). */
  phrase: string;
  missions: Missions;
  /**
   * Total HT de chaque proposition, déjà mis en forme par la page (valeur de `lirePropositionChiffree`, jamais un
   * calcul d'ici). `null` : interrupteur `formateurs.choix_cartes` coupé (liens d'avant, aucun montant).
   */
  totaux: ReadonlyMap<string, string | null> | null;
  echeances: ReadonlyArray<EcheanceFormateur>;
  contrats: Contrats;
  lettres: Lettres;
  aSigner: number;
  /** Actions serveur de signature, celles de la page actuelle, passées telles quelles. */
  signerContrat: SignatureDocumentProps["signerAction"];
  signerLettre: SignatureDocumentProps["signerAction"];
}) {
  const total = missions.length + aSigner + echeances.length;
  // Le bouton du premier écran mène à ce qui presse le plus, dans l'ordre de la page.
  const action =
    missions.length > 0
      ? { href: "#missions", libelle: "Répondre aux missions" }
      : aSigner > 0
        ? { href: "#signatures", libelle: "Signer mes documents" }
        : echeances.length > 0
          ? { href: "#formations", libelle: "Voir ce qui presse" }
          : { href: FORMATEUR_SESSIONS_PATH, libelle: "Ouvrir mes formations" };

  return (
    <Vue feuille="formateur-a-faire" classe="fa">
      {/* 1. Premier écran : le compteur */}
      <header className="fa-hero">
        <div className="fa-hero-t">
          <p className="fv-kick">Votre espace, aujourd&apos;hui</p>
          <h1 className="fv-h1">
            À <em className="p27-acc">faire</em>
          </h1>
          <p className="fa-phrase">{phrase}</p>
          {action.href.startsWith("#") ? (
            <a className="p27-btn fa-btn" href={action.href}>
              {action.libelle}
            </a>
          ) : (
            <Link className="p27-btn fa-btn" href={action.href}>
              {action.libelle}
            </Link>
          )}
        </div>
        <div className="fa-compteur">
          <p
            className={total === 0 ? "fa-carton fa-carton--zero" : "fa-carton"}
            role="img"
            aria-label={
              total === 0
                ? "Rien ne vous attend"
                : `${total} point${total > 1 ? "s" : ""} en attente`
            }
          >
            {total === 0 ? (
              <Picto nom="coche" classe="fa-carton-coche" />
            ) : (
              <b aria-hidden="true">{total}</b>
            )}
            <span aria-hidden="true">
              {total === 0
                ? "Tout est à jour"
                : total > 1
                  ? "points en attente"
                  : "point en attente"}
            </span>
          </p>
          <div className="fa-tickets" role="group" aria-label="Résumé de vos tâches">
            <Ticket
              n={missions.length}
              libelle={missions.length > 1 ? "missions" : "mission"}
              picto="boussole"
              href="#missions"
            />
            <Ticket n={aSigner} libelle="à signer" picto="plume" href="#signatures" />
            <Ticket n={echeances.length} libelle="à traiter" picto="etapes" href="#formations" />
          </div>
        </div>
      </header>

      {missions.length > 0 && (
        <Bloc id="missions" picto="boussole" titre="Missions à confirmer">
          <ul className="fa-missions">
            {missions.map((m) => {
              const total = totaux?.get(m.id) ?? null;
              return (
                <li key={m.id} className="fa-mission">
                  <Feuillet date={m.session.dateDebut} />
                  <div className="fa-mission-c">
                    <h3 className="fa-mission-t">
                      {m.session.titreSession} <small>· {m.session.numero}</small>
                    </h3>
                    <p className="fa-mission-d">
                      Du {dateCourte.format(m.session.dateDebut)} au{" "}
                      {dateCourte.format(m.session.dateFin)}, proposée le{" "}
                      {dateCourte.format(m.solliciteAt)}.
                    </p>
                    {totaux !== null ? (
                      <>
                        {m.echeanceReponseAt !== null ? (
                          <p className="fa-mission-avant">
                            <Picto nom="horloge" />
                            Réponse avant le {reponseAvant.format(m.echeanceReponseAt)}
                          </p>
                        ) : null}
                        <div className="fa-mission-bas">
                          {total !== null ? (
                            <p className="fa-mission-total">
                              <span>Total</span> <strong>{total} HT</strong>
                            </p>
                          ) : null}
                          <Link
                            href={`${FORMATEUR_BASE_PATH}?mission=${m.id}`}
                            className="p27-btn fa-mission-btn"
                          >
                            Voir et répondre
                          </Link>
                        </div>
                      </>
                    ) : (
                      <Link
                        href={`${FORMATEUR_SESSIONS_PATH}/${m.session.id}`}
                        className="fv-lien fv-lien--haut"
                      >
                        Accepter ou refuser cette mission
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Bloc>
      )}

      {echeances.length > 0 && (
        <div id="formations" className="fv-sec fa-echeances">
          <EcheancesFormateur echeances={echeances} />
        </div>
      )}

      {/* Le contrat de travail passe AVANT la lettre de mission : il fonde la relation (ordre de la page actuelle). */}
      {contrats.length > 0 && (
        <Bloc
          id={lettres.length === 0 ? "signatures" : "contrat"}
          picto="plume"
          titre="Contrat de travail"
        >
          <p className="fv-note">
            Votre contrat fixe votre poste, votre rémunération, votre durée de travail et la
            convention collective qui vous est applicable. Lisez-le en entier avant de le signer :
            un exemplaire signé des deux parties vous est remis.
          </p>
          {contrats.map((contrat) => (
            <div key={contrat.documentGenereId} className="fa-piece">
              <p className="fa-piece-t">
                {contrat.natureLisible === ""
                  ? `Contrat ${contrat.numero}, établi le ${contrat.emisLeLisible}`
                  : `${contrat.natureLisible}, établi le ${contrat.emisLeLisible}`}
              </p>
              <SignatureDocument
                documentGenereId={contrat.documentGenereId}
                titrePiece="Contrat de travail"
                numero={contrat.numero}
                parties={contrat.parties}
                peutAgir={contrat.peutAgir}
                motifBlocage={contrat.motifBlocage}
                urlPiece={`/api/formateur/contrat-travail/${contrat.documentGenereId}`}
                mentions={contrat.mentions}
                mentionVersion={contrat.mentionVersion}
                plafondProbant={contrat.plafondProbant}
                libelleBouton="Signer mon contrat de travail"
                labelSignature="Signature du salarié"
                signerAction={signerContrat}
              />
            </div>
          ))}
        </Bloc>
      )}

      {lettres.length === 0 ? (
        contrats.length === 0 && (
          <section id="signatures" className="fv-sec fv-vide">
            <span className="fv-rond fv-rond--grand" aria-hidden="true">
              <Picto nom="coche" />
            </span>
            <h2 className="fv-h2">Rien à signer</h2>
            <p>
              Aucune pièce ne vous attend. C’est le cas normal si vous êtes salarié permanent et que
              votre contrat est déjà signé : les lettres de mission ne nomment que les intervenants
              missionnés.
            </p>
          </section>
        )
      ) : (
        <Bloc id="signatures" picto="plume" titre="Lettres de mission">
          <p className="fv-note">
            La lettre de mission fixe le périmètre de votre intervention, votre rémunération et vos
            engagements de confidentialité. Elle porte deux signatures : la vôtre et celle de
            l&apos;organisme.
          </p>
          {lettres.map((lettre) => (
            <div key={lettre.documentGenereId} className="fa-piece">
              <p className="fa-piece-t">
                {lettre.estCadre
                  ? `Lettre-cadre : ${lettre.periodeLisible ?? "période non renseignée"}`
                  : `${lettre.sessionTitre} · ${lettre.sessionNumero}`}
              </p>
              <SignatureDocument
                documentGenereId={lettre.documentGenereId}
                titrePiece="Lettre de mission"
                numero={lettre.numero}
                parties={lettre.parties}
                peutAgir={lettre.peutAgir}
                motifBlocage={lettre.motifBlocage}
                urlPiece={`/api/formateur/lettre-mission/${lettre.documentGenereId}`}
                mentions={lettre.mentions}
                mentionVersion={lettre.mentionVersion}
                plafondProbant={lettre.plafondProbant}
                libelleBouton="Signer la lettre de mission"
                labelSignature="Signature du formateur"
                signerAction={signerLettre}
              />
            </div>
          ))}
        </Bloc>
      )}

      {/* Les deux activités, nommées pour ce qu'elles sont. */}
      <nav className="fv-sec fa-portes" aria-label="Vos deux activités">
        <Link href={FORMATEUR_SESSIONS_PATH} className="fa-porte fa-porte--groupe">
          <Picto nom="groupe" classe="fa-porte-pic" />
          <span className="fa-porte-t">Mes formations</span>
          <span className="fa-porte-d">
            Les formations de groupe auxquelles vous êtes affecté : journées et feuilles
            d’émargement.
          </span>
          <span className="fa-porte-go" aria-hidden="true">
            <Picto nom="fleche" />
          </span>
        </Link>
        <Link href={`${FORMATEUR_BASE_PATH}/seances`} className="fa-porte fa-porte--solo">
          <Picto nom="personne" classe="fa-porte-pic" />
          <span className="fa-porte-t">Accompagnements individuels</span>
          <span className="fa-porte-d">
            Le suivi une personne à la fois, séance après séance. Sans rapport avec les formations
            de groupe.
          </span>
          <span className="fa-porte-go" aria-hidden="true">
            <Picto nom="fleche" />
          </span>
        </Link>
      </nav>
    </Vue>
  );
}
