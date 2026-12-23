/**
 * « Mes honoraires » (indépendant) ou « Ma rémunération » (salarié, dirigeant), version v2027. Idée visuelle : LE REÇU.
 * Le premier écran pose un reçu de caisse en papier, bord dentelé, légèrement de travers : il porte le montant que la
 * page affichait déjà en tête (complément du mois pour un salarié, premier relevé de la liste pour un indépendant).
 * Dessous, les relevés se lisent sur une frise, un point par mois, l'état écrit en toutes lettres.
 *
 * Présentation seulement. AUCUN montant n'est calculé ni additionné ici : chaque chiffre est une valeur rendue par
 * `listRelevesDuFormateur` ou `lireRemunerationDuFormateur`, mise en forme. Toutes les phrases d'état, la réserve « ce
 * montant n'est pas votre salaire », les dates limites et le formulaire de désaccord (même action serveur, mêmes
 * champs) sont ceux de la page actuelle. SERVEUR, aucun JavaScript client.
 */
import { signalerDesaccordFormAction } from "@/server/actions/formateur/desaccord.actions";

import { Pastille, Vue, type TonPastille } from "../../_v2027/commun";
import { Picto } from "../../_v2027/pictos";

/*
 * Formes des données, décrites ici plutôt qu'importées : le domaine Qualiopi reste cloisonné (garde
 * `qualiopi:isolation-check`), c'est `page.tsx` qui le lit et qui passe ses résultats.
 */
interface Releve {
  id: string;
  periodeYear: number;
  periodeMonth: number;
  totalTtcCents: number;
  totalHtCents: number;
  tvaCents: number;
  numeroFacture: string | null;
  estAvoir: boolean;
  avoirDeNumero: string | null;
  payeAt: Date | null;
  deMission: boolean;
  echeance: Date | null;
  contesteeAt: Date | null;
  desaccordNonRetenu: boolean;
  contestable: boolean;
  contestationAvantAt: Date | null;
  documentId: string | null;
}
type Releves = ReadonlyArray<Releve>;
type Moi = {
  situation: { moisLabel: string; complementDuMoisCents: number; detteCents: number } | null;
  fixeMensuelBrutCents: number | null;
} | null;

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

const euros = (cents: number): string =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
const jour = (d: Date): string => d.toLocaleDateString("fr-FR");

/** L'état d'un relevé en un mot, pour la pastille ; la phrase complète reste écrite dessous. */
function etatCourt(r: Releve): { ton: TonPastille; mot: string } {
  if (r.estAvoir) return { ton: "arret", mot: "Avoir" };
  if (r.payeAt !== null) return { ton: "fait", mot: "Payé" };
  if (r.contesteeAt !== null && !r.desaccordNonRetenu) return { ton: "cours", mot: "Désaccord" };
  if (r.numeroFacture === null) return { ton: "attente", mot: "En préparation" };
  return { ton: "cours", mot: "À venir" };
}

export function Honoraires2027({
  surPaie,
  moi,
  releves,
  aLaMission,
  enAttenteAttestation,
  messageAttenteAttestation,
  messagesIban,
  longueurMaxDesaccord,
  retour,
  desaccordOuvert,
}: {
  surPaie: boolean;
  moi: Moi;
  releves: Releves;
  aLaMission: boolean;
  enAttenteAttestation: ReadonlySet<string>;
  messageAttenteAttestation: string;
  /** Phrases du virement retenu par un changement de compte, déjà résolues par la page (une par motif). */
  messagesIban: ReadonlyArray<string>;
  longueurMaxDesaccord: number;
  retour: { ok: boolean; texte: string } | undefined;
  /** Identifiant du relevé dont le formulaire de désaccord est ouvert (`?desaccord=`). */
  desaccordOuvert: string | undefined;
}) {
  const situation = surPaie && moi !== null ? moi.situation : null;
  const premier = !surPaie ? releves[0] : undefined;

  return (
    <Vue feuille="formateur-honoraires" classe="fh">
      <header className="fh-hero">
        <div className="fh-hero-t">
          <p className="fv-kick">
            <Picto nom="euro" />
            Ce qui vous est dû
          </p>
          <h1 className="fv-h1">
            {surPaie ? (
              <>
                Ma <em className="p27-acc">rémunération</em>
              </>
            ) : (
              <>
                Mes <em className="p27-acc">honoraires</em>
              </>
            )}
          </h1>
          <p className="fh-phrase">
            {surPaie
              ? "Ce que vos formations ajoutent à votre paie, mois par mois."
              : "Vos relevés mensuels et les factures d'honoraires établies en votre nom."}
          </p>
          {!surPaie && releves.length > 0 ? (
            <a className="p27-btn fh-btn" href="#releves">
              Voir mes relevés
            </a>
          ) : null}
        </div>

        {/* Le reçu : un montant déjà rendu par le serveur, jamais une somme faite ici. */}
        <div className="fh-recu">
          <p className="fh-recu-entete">
            <Picto nom="euro" />
            {surPaie ? "Complément de paie" : "Relevé"}
          </p>
          {surPaie ? (
            situation === null ? (
              <p className="fh-recu-vide">Rien à porter pour l&apos;instant</p>
            ) : (
              <>
                <p className="fh-recu-mois">{situation.moisLabel}</p>
                <p className="fh-recu-montant">
                  {situation.complementDuMoisCents > 0
                    ? euros(situation.complementDuMoisCents)
                    : "Aucun complément"}
                </p>
                <p className="fh-recu-detail">
                  {situation.complementDuMoisCents > 0
                    ? "à porter en plus sur votre paie"
                    : "ce mois-ci"}
                </p>
              </>
            )
          ) : premier === undefined ? (
            <p className="fh-recu-vide">Aucun relevé pour l&apos;instant</p>
          ) : (
            <>
              <p className="fh-recu-mois">
                {MOIS[premier.periodeMonth - 1]} {premier.periodeYear}
              </p>
              <p className="fh-recu-montant">{euros(premier.totalTtcCents)}</p>
              <p className="fh-recu-detail">
                TTC · {euros(premier.totalHtCents)} HT · {etatCourt(premier).mot.toLowerCase()}
              </p>
            </>
          )}
          <span className="fh-recu-dents" aria-hidden="true" />
        </div>
      </header>

      {/* Le bloc du salarié (et du dirigeant) vient AVANT les relevés : c'est le seul qui portera jamais quelque chose. */}
      {surPaie && moi !== null && (
        <section className="fv-sec fh-paie" aria-labelledby="fh-paie-t">
          <h2 id="fh-paie-t" className="fv-h2">
            Complément à porter sur votre paie
          </h2>
          {moi.situation === null ? (
            <p className="fv-note">
              Aucune formation n&apos;a encore été commissionnée. Dès qu&apos;une session vous sera
              rattachée, le calcul apparaîtra ici.
            </p>
          ) : (
            <>
              <p>
                <strong>{moi.situation.moisLabel}</strong> —{" "}
                {moi.situation.complementDuMoisCents > 0 ? (
                  <>
                    complément dû :{" "}
                    <strong className="fh-chiffre">
                      {euros(moi.situation.complementDuMoisCents)}
                    </strong>
                  </>
                ) : (
                  <>aucun complément ce mois-ci</>
                )}
              </p>
              {moi.situation.detteCents > 0 && (
                <p>
                  Vos commissions rattrapent actuellement un report de{" "}
                  <strong className="fh-chiffre">{euros(moi.situation.detteCents)}</strong>. Votre
                  fixe reste versé en totalité : il est un{" "}
                  <strong>minimum garanti, jamais repris</strong>, et aucune somme ne vous sera
                  réclamée à ce titre.
                </p>
              )}
            </>
          )}
          {moi.fixeMensuelBrutCents !== null && (
            <p className="fv-note">
              Fixe mensuel brut de référence : {euros(moi.fixeMensuelBrutCents)}.
            </p>
          )}
          {/* La réserve est obligatoire : cet écran calcule, il ne verse pas. Le bulletin de paie fait foi. */}
          <p className="fh-reserve">
            <Picto nom="badge" />
            <span>
              Ce montant n&apos;est pas votre salaire : c&apos;est ce qui s&apos;ajoute à votre
              fixe. Seul votre bulletin de paie fait foi — en cas d&apos;écart, signalez-le.
            </span>
          </p>
        </section>
      )}

      {retour !== undefined && (
        <p className="fv-sec fv-retour-msg" role={retour.ok ? "status" : "alert"}>
          {retour.texte}
        </p>
      )}

      {releves.length === 0 ? (
        <div className="fv-sec fv-vide">
          <span className="fv-rond fv-rond--grand" aria-hidden="true">
            <Picto nom="euro" />
          </span>
          {surPaie ? (
            <p>
              Vous êtes rémunéré par la paie : vous n&apos;avez pas de relevé d&apos;honoraires ni
              de facture. Ce que vos formations ajoutent à votre salaire est indiqué ci-dessus.
            </p>
          ) : aLaMission ? (
            <p>
              Aucune facture pour l&apos;instant. Après chaque mission, nous établissons la facture
              à votre nom dès que tout est complet : vos feuilles de présence contresignées et, pour
              le dernier mois de la mission, le bilan de fin de formation s&apos;il vous revient. Le
              virement part au plus tard 30 jours après la date de cette facture.
            </p>
          ) : (
            <p>Aucun relevé pour l&apos;instant. Ils apparaissent ici une fois le mois arrêté.</p>
          )}
        </div>
      ) : (
        <section id="releves" className="fv-sec" aria-labelledby="fh-releves-t">
          <h2 id="fh-releves-t" className="fv-h2 fh-releves-t">
            Mois par mois
          </h2>
          <ol className="fh-frise">
            {releves.map((r) => {
              // On AFFICHE ce que le serveur a décidé (`contestable`, échéance) : aucune horloge lue au rendu.
              const paye = r.payeAt !== null;
              const etat = etatCourt(r);
              return (
                <li key={r.id} id={`releve-${r.id}`} className="fh-releve">
                  <span className={`fh-point fh-point--${etat.ton}`} aria-hidden="true">
                    {paye ? <Picto nom="coche" /> : null}
                  </span>
                  <div className="fh-carte">
                    <div className="fh-carte-haut">
                      <div>
                        <h3 className="fh-mois">
                          {MOIS[r.periodeMonth - 1]} {r.periodeYear}
                        </h3>
                        <Pastille ton={etat.ton}>{etat.mot}</Pastille>
                      </div>
                      <p className="fh-montant">
                        {euros(r.totalTtcCents)} <small>TTC</small>
                      </p>
                    </div>
                    <p className="fh-ligne-ht">
                      {euros(r.totalHtCents)} HT
                      {r.tvaCents > 0 && <> · TVA {euros(r.tvaCents)}</>}
                      {r.numeroFacture !== null && <> · facture {r.numeroFacture}</>}
                    </p>

                    {r.estAvoir ? (
                      <p>
                        Avoir : il annule la facture {r.avoirDeNumero ?? ""} en totalité. Une
                        facture corrigée la remplace.
                      </p>
                    ) : paye ? (
                      <p>Payé le {jour(r.payeAt as Date)}.</p>
                    ) : r.deMission && r.numeroFacture === null ? (
                      <p className="fh-doux">
                        Votre facture est en préparation. Le virement part au plus tard 30 jours
                        après sa date.
                      </p>
                    ) : r.echeance !== null ? (
                      <p>Règlement prévu au plus tard le {jour(r.echeance)}.</p>
                    ) : (
                      <p className="fh-doux">
                        La facture n&apos;est pas encore établie ; l&apos;échéance partira de son
                        émission.
                      </p>
                    )}

                    {!paye && !r.estAvoir && enAttenteAttestation.has(r.id) && (
                      <p className="fh-alerte">{messageAttenteAttestation}</p>
                    )}

                    {!paye &&
                      !r.estAvoir &&
                      messagesIban.map((m) => (
                        <p key={m} className="fh-alerte">
                          {m}
                        </p>
                      ))}

                    {r.contesteeAt !== null &&
                      (r.desaccordNonRetenu ? (
                        <p className="fh-alerte">
                          Nous avons examiné votre désaccord du {jour(r.contesteeAt)} et nous vous
                          avons répondu par e-mail. Le règlement de cette facture reprend.
                        </p>
                      ) : (
                        <p className="fh-alerte">
                          Vous avez signalé un désaccord le {jour(r.contesteeAt)}. Le règlement est
                          suspendu le temps qu&apos;il soit réglé.
                        </p>
                      ))}

                    {r.contestable && r.deMission && r.contestationAvantAt !== null && (
                      <div className="fh-desaccord">
                        <p>
                          Si le détail ne correspond pas à ce que vous avez réalisé, signalez-le
                          avant le <strong>{jour(r.contestationAvantAt)}</strong> inclus : ici, ou
                          en répondant à l&apos;e-mail qui porte cette facture.
                        </p>
                        {desaccordOuvert === r.id ? (
                          <form action={signalerDesaccordFormAction} className="fh-form">
                            <input type="hidden" name="statementId" value={r.id} />
                            <label htmlFor={`texte-${r.id}`}>
                              Ce qui ne correspond pas (quelques mots suffisent) :
                            </label>
                            <textarea
                              id={`texte-${r.id}`}
                              name="texte"
                              required
                              maxLength={longueurMaxDesaccord}
                              rows={4}
                              className="efb-zone"
                            />
                            <p className="fh-doux">
                              Le règlement de cette facture attendra notre réponse écrite.
                            </p>
                            <button type="submit" className="fv-btn2">
                              Envoyer mon désaccord
                            </button>
                          </form>
                        ) : (
                          <a
                            className="fv-lien fv-lien--haut"
                            href={`?desaccord=${r.id}#releve-${r.id}`}
                          >
                            Signaler un désaccord
                          </a>
                        )}
                      </div>
                    )}

                    {r.contestable && !r.deMission && r.contestationAvantAt !== null && (
                      <p>
                        Si le détail ne correspond pas à ce que vous avez réalisé, répondez à
                        l&apos;e-mail qui porte cette facture avant le{" "}
                        <strong>{jour(r.contestationAvantAt)}</strong> inclus.
                      </p>
                    )}

                    {r.documentId !== null && (
                      <a
                        className="fh-pdf"
                        href={`/api/espace-formateur/documents/${r.documentId}`}
                      >
                        <Picto nom="telecharger" />
                        Télécharger la facture (PDF)
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </Vue>
  );
}
