"use client";
// use-client: useActionState + useState — le compte rendu d'un envoi groupé doit
// s'afficher sans recharger, et choisir un modèle doit remplir les deux champs.
//
// 🔴 POURQUOI CE BLOC EST REPLIÉ PAR DÉFAUT.
//
// C'est le seul geste de la console qui écrive à cinquante personnes d'un clic,
// et il ne se rattrape pas. Un `<details>` fermé demande une intention
// supplémentaire — l'ouvrir — là où un formulaire déjà déplié invite à
// remplir. Ce n'est pas de l'ornement : le bouton « Appliquer à la sélection »,
// juste au-dessus, change un statut, ce qui se corrige.
//
// 🔑 IL VIT DANS LE MÊME `<form>` QUE LA TABLE, et c'est pour cela qu'il voit
// les cases cochées. Le bouton porte `formAction` : un formulaire n'a qu'une
// action, un bouton peut en imposer une autre. Les deux gestes partagent donc
// la sélection sans que la table soit rendue deux fois.
//
// ✅ VÉRIFIÉ PAR L'INTERFACE, et pas seulement lu dans la documentation : voir
// `tests/e2e/flows/reponse-en-masse.spec.ts`. Le témoin qui tranche est un
// dossier ÉCARTÉ dont le statut n'est pas `new` — s'il bascule, c'est que le
// geste de statut a tourné en plus. Il ne bascule pas.

import { useActionState, useEffect, useRef, useState } from "react";

import {
  apercuReponseEnMasseAction,
  repondreEnMasseAction,
  type EtatApercuEnMasse,
  type EtatEnvoiGroupe,
} from "@/features/admin-job-applications/actions-reponse-en-masse";
import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";

import { useApercuVif } from "./useApercuVif";
import type { EcartPrepare, MotifEcart } from "@/features/admin-job-applications/reponse-en-masse";

/**
 * Un modèle, réduit à ce que l'écran en a besoin.
 *
 * 🔴 LE VOCABULAIRE NE TRAVERSE PAS LA FRONTIÈRE. Importer
 * `@/content/recrutement/modeles-reponse` depuis un composant client tirerait
 * le module ENTIER dans le paquet du navigateur — ses cinq modèles, leurs corps
 * complets et `remplirModele`, dont rien n'est utilisé ici. Le parent est un
 * composant serveur : il réduit et passe en props. Même raison que
 * `OptionDeMenu` dans `FormulaireEnMasse`, et le cliquet `bundle:check` a déjà
 * attrapé ce dépôt à 0,35 Ko près.
 */
export interface ModeleProposable {
  readonly value: string;
  readonly label: string;
  /** Ce que ce modèle sert à dire — affiché sous le choix, pour éviter l'erreur. */
  readonly quand: string;
  readonly objet: string;
  readonly corps: string;
}

/** La saisie est portée par la clé : l'aperçu reçu est toujours celui de CE texte. */
function chargerApercu(cle: string) {
  return apercuReponseEnMasseAction(
    JSON.parse(cle) as Parameters<typeof apercuReponseEnMasseAction>[0],
  );
}

const INITIAL: EtatEnvoiGroupe = {
  ok: true,
  envoyees: 0,
  ecartees: 0,
  echouees: 0,
  details: [],
};

/**
 * Ce que chaque motif d'écart veut dire pour le recruteur, et ce qu'il doit
 * faire ensuite.
 *
 * 🔑 La traduction vit ICI, pas dans le domaine. Le domaine rend une VALEUR
 * (`variable_non_resolue`) : les tests l'assertionnent sans figer une phrase
 * française, et l'écran reste libre de la reformuler.
 */
const PHRASE_MOTIF: Record<MotifEcart, string> = {
  variable_non_resolue: "dossier incomplet — à écrire à la main",
  destinataire_injoignable: "adresse absente ou illisible",
  ecriture_impossible: "échec technique — rien n'a été écrit",
  dossier_introuvable: "dossier disparu depuis la sélection",
};

/** Les dossiers écartés, désignés par leur identifiant : avant l'envoi comme après. */
function ListeEcartes({ ecartes }: { ecartes: readonly EcartPrepare[] }): React.ReactElement {
  return (
    <ul className="mt-[var(--space-admin-2)]">
      {ecartes.map((d) => (
        <li key={d.id} className="admin-meta-small">
          {/* L'identifiant PLUTÔT que le nom : le compte rendu ne doit
              pas remettre à l'écran l'identité de gens à qui on n'écrit
              justement pas. Il suffit à retrouver la fiche. */}
          <code>{d.id.slice(0, 8)}</code> — {PHRASE_MOTIF[d.motif]}
          {d.variables.length > 0 ? ` (${d.variables.join(", ")})` : ""}
        </li>
      ))}
    </ul>
  );
}

interface Props {
  readonly modeles: readonly ModeleProposable[];
  readonly plafond: number;
}

export function ComposeurEnMasse({ modeles, plafond }: Props): React.ReactElement {
  const [etat, action, enCours] = useActionState(repondreEnMasseAction, INITIAL);
  const [objet, setObjet] = useState("");
  const [corps, setCorps] = useState("");
  /**
   * 🔴 LE SECOND CLIC EST LE VRAI DANGER DE CET ÉCRAN.
   *
   * `disabled={enCours}` protège pendant l'envoi. Il ne protège pas APRÈS :
   * l'écran retrouve son état normal, le texte est encore là, la sélection
   * aussi — et un clic de plus renvoie le même message aux mêmes cinquante
   * personnes. Le geste de statut voisin n'a pas ce défaut : le réappliquer ne
   * change rien, puisqu'il compte les dossiers « déjà dans cet état ».
   *
   * On ne pose pas de `confirm()` : une boîte modale se clique sans être lue,
   * et elle rendrait ce parcours intestable par l'interface. On EXIGE une
   * modification — changer un mot, reprendre un modèle — ce qui est exactement
   * le geste qu'on fait quand on veut vraiment renvoyer autre chose, et qu'on
   * ne fait jamais par inadvertance.
   */
  const [retouche, setRetouche] = useState(false);
  const [choisi, setChoisi] = useState("libre");

  /**
   * 🔴 « COMBIEN DE PERSONNES VONT RECEVOIR CE MESSAGE », AVANT D'ENVOYER —
   * ET PAS APRÈS.
   *
   * Le compte rendu existant (plus bas, `role="status"`) dit très bien ce qui
   * EST PARTI. Il ne dit rien AVANT le clic : rien à cet écran n'affichait
   * combien de dossiers cochés dans le tableau allaient recevoir le message.
   * Un recruteur presse « Envoyer à la sélection » sans savoir s'il vient de
   * cocher 3 ou 93 lignes — exactement le risque que la consigne « aucun
   * geste groupé ne part sans dire combien de personnes il touche » vise.
   *
   * Le compte est lu dans le DOM plutôt que reçu en props : les cases à cocher
   * appartiennent à `<AdminTable>`, un composant SERVEUR rendu comme `children`
   * de `FormulaireEnMasse` — ce composant n'a ni les lignes ni leur nombre. La
   * seule source commune est le `<form>` qui les enveloppe tous deux.
   */
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [selection, setSelection] = useState("");
  const nbSelectionnes = selection ? selection.split(",").length : 0;
  const [ouvert, setOuvert] = useState(false);
  const [voir, setVoir] = useState<string | undefined>(undefined);

  useEffect(() => {
    const form = detailsRef.current?.closest("form");
    if (!form) return;
    const compter = (): void => {
      const coches = form.querySelectorAll<HTMLInputElement>('input[name="ids"]:checked');
      setSelection(Array.from(coches, (c) => c.value).join(","));
    };
    compter();
    // `change` bubbles depuis chaque case cochée de la table, même si elle vit
    // hors de ce `<details>` : les deux gestes partagent le même `<form>`.
    form.addEventListener("change", compter);
    return () => form.removeEventListener("change", compter);
  }, []);

  function choisirModele(id: string): void {
    const m = modeles.find((x) => x.value === id);
    if (!m) return;
    setChoisi(id);
    // Le modèle « Message libre » porte deux chaînes vides : le choisir VIDE
    // les champs, ce qui est le geste attendu quand on veut repartir de zéro.
    setObjet(m.objet);
    setCorps(m.corps);
    setRetouche(true);
  }

  const dejaEnFile = etat.ok ? (etat.dejaEnFile ?? 0) : 0;
  const total = etat.ok ? etat.envoyees + etat.ecartees + etat.echouees + dejaEnFile : 0;
  const dejaEnvoye = etat.ok && total > 0 && !retouche;
  const messagePret = objet.trim().length > 0 && corps.trim().length > 0;

  const apercuPossible =
    ouvert && nbSelectionnes > 0 && objet.trim().length >= 2 && corps.trim().length > 0;
  const { resultat: apercu, enEchec } = useApercuVif(
    apercuPossible
      ? JSON.stringify({
          ids: selection.split(","),
          subject: objet,
          bodyMarkdown: corps,
          modele: choisi,
          voir,
        })
      : null,
    chargerApercu,
  );

  /**
   * Combien recevront et qui est écarté, pour CETTE sélection et CE texte. Gardé à part de
   * l'aperçu : changer le candidat regardé le recalcule, mais ne change pas ces nombres.
   */
  const saisie = JSON.stringify([selection, objet, corps]);
  const [bilan, setBilan] = useState<{
    saisie: string;
    source: EtatApercuEnMasse;
    nombre: number;
    ecartes: readonly EcartPrepare[];
  } | null>(null);
  // Un rendu en échec porte quand même le nombre et les écartés.
  if (apercu?.nombre !== undefined && apercu.ecartes && bilan?.source !== apercu) {
    setBilan({ saisie, source: apercu, nombre: apercu.nombre, ecartes: apercu.ecartes });
  }
  const connu = bilan?.saisie === saisie ? bilan : null;
  const nbRecevront = connu ? connu.nombre : nbSelectionnes;
  const nbEcartes = connu ? connu.ecartes.length : 0;

  /**
   * 🔑 `confirme` est DÉRIVÉ, pas synchronisé par effet.
   *
   * La première version réarmait la confirmation dans un `useEffect` dépendant
   * de `[selection, objet, corps, choisi]` — `setState` synchrone dans un
   * effet, que la garde `react-hooks/set-state-in-effect` refuse à raison
   * (cascade de rendus). On mémorise à la place l'EMPREINTE de ce qui a été
   * confirmé ; tant que rien n'a changé, l'empreinte actuelle y correspond
   * encore. Toute retouche — sélection OU texte — change l'empreinte, et la
   * confirmation retombe SANS écriture d'état supplémentaire : c'est une
   * lecture, pas une synchronisation.
   */
  const [confirmePour, setConfirmePour] = useState<string | null>(null);
  const empreinteActuelle = `${selection}|${choisi}|${objet}|${corps}|${nbRecevront}`;
  const confirme = confirmePour === empreinteActuelle;

  const envoiPossible = messagePret && nbRecevront > 0 && confirme && !enCours && !dejaEnvoye;

  return (
    <details
      ref={detailsRef}
      className="mt-[var(--space-admin-4)]"
      onToggle={(e) => setOuvert(e.currentTarget.open)}
    >
      <summary className="admin-label cursor-pointer">Écrire à la sélection</summary>

      <div className="mt-[var(--space-admin-3)] flex flex-col gap-[var(--space-admin-3)]">
        {/* 🔑 LE COMPTE, EN CLAIR, AVANT TOUT LE RESTE — c'est la première
            chose à lire en ouvrant ce bloc, pas une ligne parmi d'autres. */}
        <p
          className={
            nbSelectionnes > 0 ? "admin-alert admin-alert-warning" : "admin-alert admin-alert-error"
          }
          role="status"
        >
          {nbSelectionnes === 0 ? (
            "Aucune candidature cochée dans le tableau — rien ne partira."
          ) : nbEcartes > 0 ? (
            <>
              <strong>
                {nbSelectionnes} sélectionné{nbSelectionnes > 1 ? "s" : ""}
              </strong>{" "}
              : {nbRecevront} {nbRecevront > 1 ? "vont" : "va"} recevoir ce message, {nbEcartes}{" "}
              écarté{nbEcartes > 1 ? "s" : ""} (détail sous l’aperçu).
            </>
          ) : (
            <>
              <strong>
                {nbSelectionnes} destinataire{nbSelectionnes > 1 ? "s" : ""}
              </strong>{" "}
              sélectionné{nbSelectionnes > 1 ? "s" : ""} {nbSelectionnes > 1 ? "vont" : "va"}{" "}
              recevoir ce message.
            </>
          )}
        </p>

        <p className="admin-meta-small">
          Un message <strong>par personne</strong>, jamais en copie : personne n’apprend qui d’autre
          a candidaté. Au plus {plafond} destinataires par envoi.{" "}
          {/* La personnalisation est le seul endroit où l'écran doit ENSEIGNER
              quelque chose : sans cette phrase, on écrit « Bonjour, » à tout le
              monde et on croit que c'est la seule forme possible. */}
          <code>{"{prenom}"}</code> et <code>{"{poste}"}</code> sont remplacés depuis chaque dossier
          ; un dossier qui n’en porte pas est <strong>écarté</strong> plutôt qu’envoyé avec un trou.
        </p>

        <div className="admin-field">
          <label htmlFor="masse-modele" className="admin-label">
            Modèle de départ
          </label>
          <select
            id="masse-modele"
            name="modele"
            className="admin-input"
            defaultValue="libre"
            onChange={(e) => choisirModele(e.target.value)}
          >
            {modeles.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          {/* 🔑 CE QUE LE MODÈLE SERT À DIRE, sous le choix. Un menu de cinq
              libellés seuls fait choisir « Refus » pour une relance : les deux
              mots se ressemblent à la lecture rapide, et le geste est groupé. */}
          <p className="admin-meta-small">{modeles.find((m) => m.value === choisi)?.quand ?? ""}</p>
        </div>

        <div className="admin-field">
          <label htmlFor="masse-objet" className="admin-label">
            Objet
          </label>
          {/* ⚠️ ENTRÉE NE SOUMET PAS — ET VOICI CE QUI EST ÉTABLI, ET CE QUI
              NE L'EST PAS. Je préfère écrire les deux plutôt que de laisser un
              commentaire affirmer un défaut que je n'ai pas su reproduire.

              CE QUI EST VRAI, par lecture : ce champ est le premier champ texte
              d'une ligne de ce `<form>` — qui ne contenait jusque-là que des
              cases à cocher et deux `select`. Il réveille donc la SOUMISSION
              IMPLICITE de HTML, qui active le premier bouton `submit` du
              formulaire en ordre de document. Ce bouton n'est pas le nôtre :
              c'est « Appliquer à la sélection », rendu plus haut par
              `FormulaireEnMasse`.

              🔴 CE QUI N'EST PAS ÉTABLI : que l'effet NUISIBLE se produise. La
              recette `reponse-en-masse.spec.ts` a été rejouée en RETIRANT cette
              ligne, et son test « Entrée ne rebascule pas la sélection » est
              resté VERT : aucun dossier n'a changé de statut. Cette garde ne
              rougit donc pas — elle ne prouve rien.

              🔑 Pourquoi je la garde quand même. Elle coûte une ligne, elle
              n'enlève aucun geste utile — le corps du message est un
              `<textarea>` où Entrée reste un retour à la ligne, et les `select`
              du geste de statut gardent leur soumission au clavier — et elle
              ferme une mécanique HTML réelle dont je ne sais pas dire POURQUOI
              elle reste inoffensive ici. Ne pas savoir pourquoi quelque chose
              ne casse pas est une mauvaise raison de compter dessus.

              ⚠️ Ce que ce commentaire ne doit PAS devenir : « on a corrigé un
              défaut ». Non. On a fermé une porte dont on n'a pas prouvé qu'elle
              menait quelque part. */}
          <input
            id="masse-objet"
            name="subject"
            className="admin-input"
            value={objet}
            onChange={(e) => {
              setObjet(e.target.value);
              setRetouche(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            maxLength={120}
          />
        </div>

        <div className="admin-field">
          <label htmlFor="masse-corps" className="admin-label">
            Message
          </label>
          <textarea
            id="masse-corps"
            name="bodyMarkdown"
            className="admin-input"
            rows={10}
            value={corps}
            onChange={(e) => {
              setCorps(e.target.value);
              setRetouche(true);
            }}
          />
        </div>

        {/* APERÇU — calculé par le serveur avec le rendu de l'envoi. Le choix du destinataire
            n'a pas de `name` : il ne part pas avec le formulaire. */}
        <div className="admin-field">
          <span className="admin-label">Aperçu</span>
          {apercu?.ok && apercu.apercu ? (
            <>
              <p aria-live="polite">
                <strong>
                  {apercu.nombre} personne{apercu.nombre > 1 ? "s" : ""}
                </strong>{" "}
                recevr{apercu.nombre > 1 ? "ont" : "a"} cet e-mail.
              </p>
              <label className="admin-label" htmlFor="masse-apercu-de">
                Voir l’e-mail de
              </label>
              <select
                id="masse-apercu-de"
                className="admin-input"
                value={apercu.apercu.id}
                onChange={(e) => setVoir(e.target.value)}
              >
                {apercu.choix.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.libelle}
                  </option>
                ))}
              </select>
              <LecteurEmail
                a={apercu.apercu.destinataire}
                html={apercu.apercu.html}
                objet={apercu.apercu.objet}
                liensOuvrables
                titre="Aperçu de l’envoi groupé"
              />
            </>
          ) : (
            <p className="admin-meta-small" aria-live="polite">
              {!apercuPossible
                ? "Cochez des candidatures et rédigez le message pour voir l’aperçu."
                : apercu
                  ? apercu.ok
                    ? "Personne ne recevrait cet e-mail."
                    : apercu.error
                  : enEchec
                    ? "Aperçu indisponible pour le moment."
                    : "Préparation de l’aperçu…"}
            </p>
          )}
          {connu && connu.ecartes.length > 0 ? (
            <div className="admin-alert admin-alert-warning">
              <p>
                {nbEcartes} dossier{nbEcartes > 1 ? "s" : ""} écarté{nbEcartes > 1 ? "s" : ""}, qui
                ne recevr{nbEcartes > 1 ? "ont" : "a"} rien :
              </p>
              <ListeEcartes ecartes={connu.ecartes} />
            </div>
          ) : null}
        </div>

        {/* 🔑 CONFIRMATION EXPLICITE, DISTINCTE DU BOUTON D'ENVOI.
            Le bouton seul ne suffit pas : un recruteur qui l'atteint au clavier
            ou à la souris peut ne jamais avoir relu le nombre au-dessus. Cette
            case oblige à lire « N destinataires » — son libellé le répète — et
            se décoche toute seule (effet ci-dessus) dès que la sélection ou le
            texte change : une confirmation ne vaut que pour CE texte, à CET
            effectif, jamais pour un autre qu'on aurait oublié de reconfirmer. */}
        <label className="admin-checkbox-label" htmlFor="masse-confirmer">
          <input
            id="masse-confirmer"
            type="checkbox"
            checked={confirme}
            disabled={nbRecevront === 0}
            onChange={(e) => setConfirmePour(e.target.checked ? empreinteActuelle : null)}
          />{" "}
          Je confirme l’envoi de ce message à{" "}
          {nbRecevront > 1
            ? `ces ${nbRecevront} destinataires`
            : nbRecevront === 1
              ? "ce destinataire"
              : "la sélection"}
          .
        </label>

        <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
          {/* 🔑 `formAction` — ET IL FONCTIONNE, VÉRIFIÉ PAR L'INTERFACE.

              Un formulaire n'a qu'une action ; un bouton peut en imposer une
              autre. C'est ce qui permet au composeur de partager la sélection
              cochée avec le geste de statut sans que la table soit rendue deux
              fois.

              ⚠️ NE PAS remplacer par `type="button"` + un appel manuel à
              l'action. Je l'ai fait, en croyant que `formAction` ne remplaçait
              pas l'action du formulaire mais s'y ajoutait — et la mesure a dit
              l'inverse : c'est la version manuelle qui déclenche LES DEUX. Le
              témoin qui tranche est un dossier ÉCARTÉ dont le statut n'est pas
              `new` : avec `formAction` il ne bouge pas ; avec l'appel manuel il
              bascule à `reviewing` sans qu'aucune réponse ne lui soit écrite.
              La recette `reponse-en-masse.spec.ts` garde ce témoin.

              🔴 `admin-button` — la classe PRIMAIRE du système, et pas
              `admin-button-primary` que j'avais écrite : elle n'existe pas. Le
              système nomme `.admin-button`, `-secondary`, `-ghost`, `-danger`,
              `-cta`. Une classe inconnue ne casse RIEN à l'exécution — elle ne
              style simplement rien, et le bouton le plus dangereux de l'écran
              serait parti sans habillage. C'est la garde `admin-design-tokens`
              qui l'a vue, et elle ne l'a vue qu'au deuxième run : le premier
              s'arrêtait sur Prettier, quinze étapes plus tôt. */}
          <button
            type="submit"
            formAction={action}
            className="admin-button"
            disabled={!envoiPossible}
            onClick={() => setRetouche(false)}
          >
            {enCours ? "Envoi…" : "Envoyer à la sélection"}
          </button>
          {dejaEnvoye ? (
            <span className="admin-meta-small">
              Ce message est parti. Modifier l’objet ou le texte pour en envoyer un autre.
            </span>
          ) : !confirme && messagePret && nbSelectionnes > 0 ? (
            <span className="admin-meta-small">
              Cocher la confirmation ci-dessus pour activer l’envoi.
            </span>
          ) : null}
        </div>

        {/* `role="status"` et non `alert` : un compte rendu d'envoi réussi n'est
            pas une alerte, et un lecteur d'écran qui interrompt tout à chaque
            geste finit par être coupé. */}
        {!etat.ok ? (
          <p className="admin-alert admin-alert-error" role="alert">
            {etat.error}
          </p>
        ) : total > 0 ? (
          <div className="admin-alert admin-alert-success" role="status">
            <p>
              {etat.envoyees} message{etat.envoyees > 1 ? "s" : ""} envoyé
              {etat.envoyees > 1 ? "s" : ""}
              {/* 🔴 LES TROIS NOMBRES NE SE MÉLANGENT JAMAIS. Un total unique
                  « 50 traitées » ferait croire à des messages partis qui ne le
                  sont pas — et c'est exactement ce qu'on relit quand un candidat
                  dit « je n'ai rien reçu ». */}
              {etat.ecartees > 0 ? ` · ${etat.ecartees} écarté${etat.ecartees > 1 ? "s" : ""}` : ""}
              {etat.echouees > 0
                ? ` · ${etat.echouees} en échec d’envoi, rejouable${etat.echouees > 1 ? "s" : ""} depuis la fiche`
                : ""}
              {dejaEnFile > 0
                ? ` · ${dejaEnFile} non renvoyé${dejaEnFile > 1 ? "s" : ""} : le même message est déjà en cours d’envoi, déjà parti depuis moins de 24 h, ou à vérifier dans ZeptoMail (voir la fiche)`
                : ""}
              .
            </p>

            {etat.details.length > 0 ? <ListeEcartes ecartes={etat.details} /> : null}
          </div>
        ) : null}
      </div>
    </details>
  );
}
