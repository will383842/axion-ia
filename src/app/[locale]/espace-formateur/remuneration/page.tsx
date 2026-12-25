/**
 * Espace formateur — « Mes honoraires » (indépendant) ou « Ma rémunération » (salarié,
 * dirigeant) : le titre suit le statut, comme le menu (V2-N-12).
 *
 * ## Le trou que cette page ferme
 *
 * 🔴 Le formateur n'avait AUCUN endroit où retrouver sa facture. Son espace
 * portait ses sessions, ses séances, ses missions et ses pièces à signer — ni
 * relevé, ni facture, ni ce qu'on lui doit. Or depuis l'autofacturation, c'est
 * l'organisme qui établit sa facture EN SON NOM : elle ne vivait que dans un
 * e-mail, et l'e-mail perdu, la pièce l'était aussi.
 *
 * C'est d'autant moins tenable qu'il dispose de HUIT JOURS pour la contester
 * (clause 4 bis du contrat de sous-traitance). Demander à quelqu'un de contester
 * un document qu'il ne peut pas relire n'est pas un droit, c'est une formalité.
 *
 * ## 🔴 Et le SALARIÉ, qui n'aura jamais de relevé
 *
 * Cette page ne savait lire que des relevés. Un salarié n'en a jamais — sa
 * rémunération passe par la paie. Il ouvrait donc « Ma rémunération » et lisait
 * « Aucun relevé pour l'instant, ils apparaissent ici une fois le mois arrêté ».
 *
 * Vraie pour un indépendant, cette phrase est FAUSSE pour lui : elle promet une
 * chose qui n'arrivera pas, sur l'écran même où il cherche ce qu'on lui doit. Un
 * état vide qui ment est pire qu'un état vide — il fait attendre.
 *
 * ⚠️ Ce que la page lui montre n'est PAS son salaire, et elle le dit : l'outil
 * calcule ce qu'il faut porter EN PLUS sur sa paie. C'est le bulletin qui fait
 * foi. Laisser croire l'inverse ferait contester un bulletin sur la base d'un
 * écran.
 *
 * ## Le désaccord sur une facture de MISSION (lot D2, M10)
 *
 * Pour une facture du paiement par mission, la page porte « Signaler un
 * désaccord » pendant les 8 jours de la fenêtre : un texte court, qui bloque le
 * paiement de CETTE facture et prévient l'administrateur (F58 accuse réception).
 * Le formulaire s'ouvre par un paramètre (`?desaccord=<relevé>`) : aucune route
 * nouvelle. La réponse à l'e-mail de la facture reste possible ; les deux arrivent
 * au même endroit, l'écran du relevé côté console.
 *
 * ⛔ Pour un relevé MENSUEL, rien ne change : pas de bouton, on répond à l'e-mail.
 *
 * Server Component : aucune ligne de JavaScript client.
 */

import type { Metadata } from "next";
import { Euro, FileText } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { signalerDesaccordFormAction } from "@/server/actions/formateur/desaccord.actions";
import { requireFormateurLecture } from "@/server/formateur/guard";
import { lireDateBascule } from "@/server/qualiopi/formateurs-independants/paiement/lecture-passage";
import { LONGUEUR_MAX_DESACCORD } from "@/server/qualiopi/formateurs-independants/paiement/desaccord-mission";
import {
  motifsChangementIbanDu,
  relevesMissionEnAttenteAttestation,
} from "@/server/qualiopi/formateurs-independants/paiement/virement-mission-base";
import {
  LIBELLE_CHANGEMENT_IBAN_FORMATEUR,
  type MotifChangementIban,
} from "@/server/qualiopi/formateurs-independants/paiement/virement-mission";
import { SEUIL_VIGILANCE_LIBELLE } from "@/server/qualiopi/formateurs-independants/vigilance-seuil";
import { listRelevesDuFormateur } from "@/server/qualiopi/remuneration/queries";
import { lireRemunerationDuFormateur } from "@/server/qualiopi/remuneration/pilotage-formateurs";
import { CoquilleFormateur } from "../_coquille";
import { HabillageFormateurB } from "../_habillage-b";
import { pageNouvelle } from "@/lib/refonte/choix";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  // Neutre : l'onglet ne connaît pas le statut (« honoraires » ou « rémunération »).
  title: { absolute: "Ce qui vous est dû · Espace formateur · Axion-IA.com" },
  robots: { index: false, follow: false },
};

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

/** Le retour d'un signalement, au ton des e-mails (vouvoiement, « nous »). */
const RETOUR_SIGNALEMENT: Record<string, { ok: boolean; texte: string }> = {
  enregistre: {
    ok: true,
    texte:
      "Votre désaccord est bien enregistré. Le règlement de cette facture attend notre réponse, que vous recevrez par écrit.",
  },
  deja_signale: { ok: true, texte: "Un désaccord est déjà enregistré sur cette facture." },
  texte_invalide: {
    ok: false,
    texte: `Écrivez en quelques mots ce qui ne correspond pas (${LONGUEUR_MAX_DESACCORD} caractères au plus).`,
  },
  hors_delai: {
    ok: false,
    texte:
      "Le délai de 8 jours est passé. Répondez à l'e-mail qui porte la facture : nous la regarderons avec vous.",
  },
  non_contestable: {
    ok: false,
    texte: "Cette facture ne peut pas recevoir de désaccord depuis votre espace.",
  },
  introuvable: { ok: false, texte: "Cette facture est introuvable." },
  coupe: { ok: false, texte: "Ce service n'est pas encore ouvert." },
  trop_tot: { ok: false, texte: "Trop de demandes en peu de temps. Réessayez dans une heure." },
};

/** Lot G1 — le motif du virement en attente, tel que le formateur le lit. */
const MESSAGE_ATTENTE_ATTESTATION = `Virement en attente de votre attestation URSSAF : vos honoraires avec nous atteignent ${SEUIL_VIGILANCE_LIBELLE} HT. Déposez-la dans « Mon dossier » : le virement part dès qu'elle est vérifiée. Jusque-là, le délai de paiement est suspendu.`;

/** Payé à la mission : indépendant, et le paiement par mission a une date de bascule. */
async function payeALaMission(statut: string | undefined): Promise<boolean> {
  if (statut !== "sous_traitant") return false;
  try {
    return (await lireDateBascule(prisma)) !== null;
  } catch {
    return false;
  }
}

export default async function RemunerationFormateurPage({
  searchParams,
}: {
  searchParams: Promise<{ desaccord?: string; signale?: string }>;
}) {
  // Lot E (M14) — reste ouverte en lecture seule après une fin de collaboration.
  const session = await requireFormateurLecture();
  const sp = await searchParams;
  const [releves, moi] = await Promise.all([
    listRelevesDuFormateur(session.trainerId),
    lireRemunerationDuFormateur(session.trainerId),
  ]);
  const aLaMission = await payeALaMission(moi?.statut);
  // Lot G1 : virements de mission qui attendent l'attestation URSSAF (seuil atteint).
  const enAttenteAttestation = aLaMission
    ? await relevesMissionEnAttenteAttestation(prisma, session.trainerId)
    : new Set<string>();
  // Règle C-1 (relecture de la PR 1561) : un changement d'IBAN retient TOUT virement, au
  // mois comme à la mission. Le canal est réservé aux indépendants ; la règle du clic,
  // lue pour SA fiche (`session.trainerId`). Illisible : l'écran n'affirme rien.
  const motifsIban: MotifChangementIban[] =
    moi?.statut === "sous_traitant"
      ? await motifsChangementIbanDu(prisma, session.trainerId, new Date()).catch(() => [])
      : [];
  const retour = sp.signale !== undefined ? RETOUR_SIGNALEMENT[sp.signale] : undefined;

  /*
    ⚠️ On teste « PAS sous-traitant » plutôt que « salarié », et l'écart compte :
    un DIRIGEANT qui anime des formations est dans la même situation qu'un
    salarié — un fixe, des commissions qui s'y imputent, aucune facture. Tester
    l'appartenance positive l'aurait oublié, exactement comme le panneau du fixe
    récupérable côté console a failli le faire.

    `moi === null` (formateur introuvable, base absente au build) retombe sur le
    comportement historique : on ne devine pas un statut.
  */
  const surPaie = moi !== null && moi.statut !== "sous_traitant";

  // Refonte 2027 : vue « reçu » derrière la clé « espace-formateur » (mêmes données, aucun montant recalculé).
  if (await pageNouvelle("espace-formateur", "fr")) {
    const { Honoraires2027 } = await import("./_v2027/Honoraires");
    return (
      <CoquilleFormateur section="remuneration">
        <Honoraires2027
          surPaie={surPaie}
          moi={moi}
          releves={releves}
          aLaMission={aLaMission}
          enAttenteAttestation={enAttenteAttestation}
          messageAttenteAttestation={MESSAGE_ATTENTE_ATTESTATION}
          messagesIban={motifsIban.map((m) => LIBELLE_CHANGEMENT_IBAN_FORMATEUR[m])}
          longueurMaxDesaccord={LONGUEUR_MAX_DESACCORD}
          retour={retour}
          desaccordOuvert={sp.desaccord}
        />
      </CoquilleFormateur>
    );
  }

  return (
    <CoquilleFormateur section="remuneration">
      <HabillageFormateurB />
      <h1 className="text-2xl font-semibold">{surPaie ? "Ma rémunération" : "Mes honoraires"}</h1>
      <p className="efb-t efb-att mt-2 text-sm opacity-80">
        {surPaie
          ? "Ce que vos formations ajoutent à votre paie, mois par mois."
          : "Vos relevés mensuels et les factures d'honoraires établies en votre nom."}
      </p>

      {/*
        ── Le bloc du SALARIÉ (et du dirigeant) ────────────────────────────────

        🔑 Il vient AVANT la liste des relevés, parce que pour lui c'est la seule
        section qui portera jamais quelque chose. Le reléguer en dessous d'une
        liste vide reproduirait le défaut qu'on corrige.
      */}
      {surPaie && (
        <section className="efb-carte mt-8 rounded-lg border p-4">
          <h2 className="font-semibold">Complément à porter sur votre paie</h2>

          {moi.situation === null ? (
            <p className="efb-t efb-att mt-2 text-sm opacity-80">
              Aucune formation n&apos;a encore été commissionnée. Dès qu&apos;une session vous sera
              rattachée, le calcul apparaîtra ici.
            </p>
          ) : (
            <>
              <p className="efb-t mt-2 text-sm">
                <strong>{moi.situation.moisLabel}</strong> —{" "}
                {moi.situation.complementDuMoisCents > 0 ? (
                  <>
                    complément dû :{" "}
                    <strong className="efb-tab tabular-nums">
                      {euros(moi.situation.complementDuMoisCents)}
                    </strong>
                  </>
                ) : (
                  <>aucun complément ce mois-ci</>
                )}
              </p>

              {/*
                🔴 « Zéro complément » trois mois d'affilée se lit « je n'ai rien
                gagné en plus » et cache qu'un report est en cours de rattrapage.
                Quelqu'un qui ne comprend pas sa rémunération finit par la
                contester — et il aurait raison de demander.
              */}
              {moi.situation.detteCents > 0 && (
                <p className="efb-t mt-2 text-sm">
                  Vos commissions rattrapent actuellement un report de{" "}
                  <strong className="efb-tab tabular-nums">
                    {euros(moi.situation.detteCents)}
                  </strong>
                  . Votre fixe reste versé en totalité : il est un{" "}
                  <strong>minimum garanti, jamais repris</strong>, et aucune somme ne vous sera
                  réclamée à ce titre.
                </p>
              )}
            </>
          )}

          {moi.fixeMensuelBrutCents !== null && (
            <p className="efb-t efb-att mt-2 text-sm opacity-80">
              Fixe mensuel brut de référence : {euros(moi.fixeMensuelBrutCents)}.
            </p>
          )}

          {/*
            ⛔ LA RÉSERVE EST OBLIGATOIRE, et elle n'est pas une formule de
            prudence : cet écran calcule, il ne verse pas. Le bulletin de paie
            fait foi. Sans cette phrase, un écart entre les deux se lirait comme
            une erreur de l'employeur plutôt que comme une question à poser.
          */}
          <p className="efb-tp efb-att mt-3 text-xs opacity-70">
            Ce montant n&apos;est pas votre salaire : c&apos;est ce qui s&apos;ajoute à votre fixe.
            Seul votre bulletin de paie fait foi — en cas d&apos;écart, signalez-le.
          </p>
        </section>
      )}

      {retour !== undefined && (
        <p
          className="efb-t mt-6 rounded-lg border p-3 text-sm"
          role={retour.ok ? "status" : "alert"}
        >
          {retour.texte}
        </p>
      )}

      {releves.length === 0 ? (
        /*
          🔴 DEUX ÉTATS VIDES, PARCE QU'ILS NE DISENT PAS LA MÊME CHOSE.

          « Ils apparaissent ici une fois le mois arrêté » est une ATTENTE
          légitime pour un indépendant. Pour un salarié, c'est une promesse qui
          ne sera jamais tenue : il n'aura jamais de relevé, par construction.
          Un seul texte pour les deux faisait patienter la moitié des lecteurs
          devant un écran qui ne changerait jamais.
        */
        surPaie ? (
          <p className="efb-t efb-att mt-8 text-sm opacity-70">
            Vous êtes rémunéré par la paie : vous n&apos;avez pas de relevé d&apos;honoraires ni de
            facture. Ce que vos formations ajoutent à votre salaire est indiqué ci-dessus.
          </p>
        ) : aLaMission ? (
          // Lot D2 : payé à la mission, il n'attend pas la fin du mois.
          <p className="efb-t efb-att mt-8 text-sm opacity-70">
            Aucune facture pour l&apos;instant. Après chaque mission, nous établissons la facture à
            votre nom dès que tout est complet : vos feuilles de présence contresignées et, pour le
            dernier mois de la mission, le bilan de fin de formation s&apos;il vous revient. Le
            virement part au plus tard 30 jours après la date de cette facture.
          </p>
        ) : (
          <p className="efb-t efb-att mt-8 text-sm opacity-70">
            Aucun relevé pour l&apos;instant. Ils apparaissent ici une fois le mois arrêté.
          </p>
        )
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {releves.map((r) => {
            /*
              🔑 On AFFICHE ce que le serveur a décidé. `contestable` est
              calculé dans la requête : lire l'horloge pendant un rendu viole la
              pureté du rendu, et donnerait une seconde réponse à une question
              dont le serveur a déjà l'autorité.
            */
            const paye = r.payeAt !== null;

            return (
              <li key={r.id} id={`releve-${r.id}`} className="efb-carte rounded-lg border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong>
                    {MOIS[r.periodeMonth - 1]} {r.periodeYear}
                  </strong>
                  <span className="efb-tg efb-tab text-lg tabular-nums">
                    <Euro size={14} aria-hidden className="inline" /> {euros(r.totalTtcCents)} TTC
                  </span>
                </div>

                <p className="efb-t efb-att mt-1 text-sm opacity-80">
                  {euros(r.totalHtCents)} HT
                  {r.tvaCents > 0 && <> · TVA {euros(r.tvaCents)}</>}
                  {r.numeroFacture !== null && <> · facture {r.numeroFacture}</>}
                </p>

                {r.estAvoir ? (
                  <p className="efb-t mt-2 text-sm">
                    Avoir : il annule la facture {r.avoirDeNumero ?? ""} en totalité. Une facture
                    corrigée la remplace.
                  </p>
                ) : paye ? (
                  <p className="efb-t mt-2 text-sm">Payé le {jour(r.payeAt as Date)}.</p>
                ) : r.deMission && r.numeroFacture === null ? (
                  // Décision du 14/10/2026 : l'échéance part de la facture. Avant elle, la
                  // date portée par le relevé n'est qu'une estimation : jamais affichée ici.
                  <p className="efb-t efb-att mt-2 text-sm opacity-80">
                    Votre facture est en préparation. Le virement part au plus tard 30 jours après
                    sa date.
                  </p>
                ) : r.echeance !== null ? (
                  <p className="efb-t mt-2 text-sm">
                    Règlement prévu au plus tard le {jour(r.echeance)}.
                  </p>
                ) : (
                  // Pas de facture, donc pas d'échéance. On le DIT : une case
                  // vide se lirait « on ne sait pas », ce qui inquiète à tort.
                  <p className="efb-t efb-att mt-2 text-sm opacity-80">
                    La facture n&apos;est pas encore établie ; l&apos;échéance partira de son
                    émission.
                  </p>
                )}

                {!paye && !r.estAvoir && enAttenteAttestation.has(r.id) && (
                  <p className="efb-t mt-2 text-sm font-medium">{MESSAGE_ATTENTE_ATTESTATION}</p>
                )}

                {!paye &&
                  !r.estAvoir &&
                  motifsIban.map((m) => (
                    <p key={m} className="efb-t mt-2 text-sm font-medium">
                      {LIBELLE_CHANGEMENT_IBAN_FORMATEUR[m]}
                    </p>
                  ))}

                {r.contesteeAt !== null &&
                  (r.desaccordNonRetenu ? (
                    <p className="efb-t mt-2 text-sm font-medium">
                      Nous avons examiné votre désaccord du {jour(r.contesteeAt)} et nous vous avons
                      répondu par e-mail. Le règlement de cette facture reprend.
                    </p>
                  ) : (
                    <p className="efb-t mt-2 text-sm font-medium">
                      Vous avez signalé un désaccord le {jour(r.contesteeAt)}. Le règlement est
                      suspendu le temps qu&apos;il soit réglé.
                    </p>
                  ))}

                {r.contestable && r.deMission && r.contestationAvantAt !== null && (
                  <div className="efb-t mt-2 text-sm">
                    <p>
                      Si le détail ne correspond pas à ce que vous avez réalisé, signalez-le avant
                      le <strong>{jour(r.contestationAvantAt)}</strong> inclus : ici, ou en
                      répondant à l&apos;e-mail qui porte cette facture.
                    </p>
                    {sp.desaccord === r.id ? (
                      <form
                        action={signalerDesaccordFormAction}
                        className="mt-2 flex flex-col gap-2"
                      >
                        <input type="hidden" name="statementId" value={r.id} />
                        <label htmlFor={`texte-${r.id}`}>
                          Ce qui ne correspond pas (quelques mots suffisent) :
                        </label>
                        <textarea
                          id={`texte-${r.id}`}
                          name="texte"
                          required
                          maxLength={LONGUEUR_MAX_DESACCORD}
                          rows={4}
                          className="efb-zone rounded border p-2"
                        />
                        <p className="efb-att opacity-80">
                          Le règlement de cette facture attendra notre réponse écrite.
                        </p>
                        <button
                          type="submit"
                          className="efb-envoi self-start rounded border px-3 py-2"
                        >
                          Envoyer mon désaccord
                        </button>
                      </form>
                    ) : (
                      <p className="mt-2">
                        <a
                          className="efb-lien efb-lhaut underline"
                          href={`?desaccord=${r.id}#releve-${r.id}`}
                        >
                          Signaler un désaccord
                        </a>
                      </p>
                    )}
                  </div>
                )}

                {r.contestable && !r.deMission && r.contestationAvantAt !== null && (
                  /*
                    ⚠️ La date limite est ÉCRITE, jamais « sous huitaine ». C'est
                    lui qui subit le délai : le lui faire calculer, c'est le lui
                    faire rater.
                  */
                  <p className="efb-t mt-2 text-sm">
                    Si le détail ne correspond pas à ce que vous avez réalisé, répondez à
                    l&apos;e-mail qui porte cette facture avant le{" "}
                    <strong>{jour(r.contestationAvantAt)}</strong> inclus.
                  </p>
                )}

                {r.documentId !== null && (
                  <p className="mt-3">
                    <a
                      className="efb-lien efb-lhaut inline-flex items-center gap-2 underline"
                      href={`/api/espace-formateur/documents/${r.documentId}`}
                    >
                      <FileText size={16} aria-hidden />
                      Télécharger la facture (PDF)
                    </a>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </CoquilleFormateur>
  );
}
