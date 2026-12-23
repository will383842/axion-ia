/**
 * Bloc « Examen avant mise en ligne » (RED-4h) : ce que la relecture automatique a dit de la page, en lecture,
 * plus le bouton « Relancer l'examen ». Composant SERVEUR, formulaires natifs, aucun JavaScript client.
 * Posé juste au-dessus de « Visible par Google ? », donc avant le bouton de mise en ligne. Il CONSEILLE et ne
 * bloque pas : les protections de la personne sont vérifiées au clic, par le serveur.
 */
import type { ReactNode } from "react";

import { relancerExamenAction, retenirEtPublierAction } from "@/server/actions/equipe/examen";
import { estCodeRaison, phraseDeRaison } from "@/server/equipe/examen/libelles";
import {
  nombreDePropositions,
  type EtatExamen,
  type ExamenLu,
  type RaisonAffichee,
} from "./examen-donnees";

const DATE_HEURE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** « JJ/MM à HH:MM », heure de Paris. */
export function jjmmHhmm(d: Date): string {
  const p = Object.fromEntries(DATE_HEURE.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p["day"]}/${p["month"]} à ${p["hour"]}:${p["minute"]}`;
}

/** Le motif d'un « non rendu », en mots (jamais le code). */
export function motifEnMots(motif: string | null): string {
  if (motif === "plafond_page") return "plafond du mois atteint pour cette page";
  if (motif === "plafond_mois") return "plafond du mois atteint";
  if (motif === "reponse_illisible") return "réponse refusée par le contrôle";
  if (motif === "file_absente") return "la relecture n'a pas pu démarrer";
  return "service indisponible";
}

/** Ce qu'il faut faire après un « non rendu » : relancer, sauf si le plafond du mois bloque. */
export function consigneNonRendu(motif: string | null): string {
  if (motif === "plafond_page" || motif === "plafond_mois") {
    return "Relancer maintenant ne changera rien : prévenez le dirigeant.";
  }
  return "Cliquez sur « Relancer l'examen ». Si cela échoue encore, prévenez le dirigeant.";
}

const RESULTATS: Record<string, string> = {
  lance: "Examen lancé.",
  eteint: "L'examen est éteint.",
  "en-cours": "Un examen est déjà en cours.",
  "mise-en-forme": "Une mise en forme est en cours : réessayez dans quelques minutes.",
  indisponible: "Examen indisponible pour le moment.",
  refus: "Action réservée.",
  reserve: "Action réservée.",
  motif:
    "Le motif (20 caractères au moins) et la case « J'ai lu les raisons de la relecture » sont nécessaires.",
  changee: "La page a changé : relancez l'examen.",
  bloquee: "Mise en ligne impossible.",
  prete: "La page est prête : mettez-la en ligne normalement.",
  incomplete: "La page n'est pas assez complète pour être mise en ligne.",
  forcee: "Page en ligne malgré l'avis de la relecture. Motif enregistré.",
  publiee: "Page en ligne.",
  "non-publiee": "La page n'a pas pu être mise en ligne : voir le message de la fiche.",
};

/** Résultat d'une action : un code de la liste ci-dessus, ou `garde-<code>` (étage 0 rejoué au clic). */
export function messageDeResultat(resultat: string | undefined): string | null {
  if (!resultat) return null;
  if (resultat.startsWith("garde-")) {
    const code = resultat.slice("garde-".length);
    const phrase = estCodeRaison(code) ? phraseDeRaison(code) : null;
    return phrase ? `Mise en ligne impossible : ${phrase}` : null;
  }
  return RESULTATS[resultat] ?? null;
}

const AVEC_RELANCE: ReadonlySet<EtatExamen> = new Set([
  "aucun",
  "interrompu",
  "prete",
  "prete_retravaillee",
  "a_refaire",
  "bloquee",
  "non_rendu",
  "perime",
]);

/** Codes de l'étage 0 qui sont des protections de la personne : avec eux, la mise en ligne est refusée. */
const PROTECTIONS: ReadonlySet<string> = new Set([
  "accord_publication",
  "apercu_en_cours",
  "consentement_image",
  "refus_page",
  "retrait_effacement",
  "siren",
  "coordonnee",
]);

function uneProtectionBloque(examen: ExamenLu | null): boolean {
  if (examen?.verdict !== "bloquee" || !Array.isArray(examen.codesGardes)) return false;
  return examen.codesGardes.some((c) => typeof c === "string" && PROTECTIONS.has(c));
}

/** Photo qui retient la mise en ligne, et l'écran où l'on est. */
export interface PhotoEnAttente {
  /** Une autre photo a été demandée à la personne. */
  readonly aRefaire: boolean;
  /** Écran « À valider » (seul à porter la validation de la photo), sinon page d'une fiche. */
  readonly surAValider: boolean;
}

const PHOTO_A_REFAIRE =
  "Vous avez demandé une autre photo : la mise en ligne attend la nouvelle, ou votre validation.";
const PHOTO_HORS_FILE =
  "La photo se valide depuis l'écran « À valider », liste « Photos à examiner ».";

/** Ce qu'on dit à la place des conseils quand la photo retient la mise en ligne ; `null` : rien de particulier. */
function phrasePhoto(photo: PhotoEnAttente | undefined): string | null {
  if (!photo || (!photo.aRefaire && photo.surAValider)) return null;
  if (!photo.aRefaire) return `La photo n'est pas encore validée. ${PHOTO_HORS_FILE}`;
  return photo.surAValider ? PHOTO_A_REFAIRE : `${PHOTO_A_REFAIRE} ${PHOTO_HORS_FILE}`;
}

/** `retour` = adresse de la fiche : la file des photos est à côté. */
const adresseDesPhotos = (retour: string): string =>
  `${retour.replace(/\/[^/]+$/, "")}/a-valider?file=photos-a-valider`;

function Pastille({ libelle }: { libelle: string }) {
  // Forme ronde + libellé : jamais la couleur seule.
  return (
    <span className="inline-flex items-center gap-1 font-semibold">
      <span aria-hidden="true">●</span>
      {libelle}
    </span>
  );
}

function pluriel(n: number, un: string, plusieurs: string): string {
  return `${n} ${n > 1 ? plusieurs : un}`;
}

export function ExamenPage({
  memberId,
  retour,
  etat,
  examen,
  raisons,
  resultat,
  photo,
}: {
  memberId: string;
  /** Chemin relatif de la console où revenir après l'action. */
  retour: string;
  etat: EtatExamen;
  examen: ExamenLu | null;
  raisons: readonly RaisonAffichee[];
  /** Valeur de `?examen=` après une action. */
  resultat?: string | undefined;
  photo?: PhotoEnAttente | undefined;
}) {
  const n = nombreDePropositions(examen?.propositions);
  const date = examen ? jjmmHhmm(examen.termineLe ?? examen.creeLe) : "";
  const attentePhoto = phrasePhoto(photo);
  // La phrase de l'étage 0 cite « Valider et mettre en ligne » : remplacée par `attentePhoto`.
  const affichees = attentePhoto ? raisons.filter((r) => r.code !== "photo_a_valider") : raisons;
  const message =
    attentePhoto && resultat === "garde-photo_a_valider"
      ? "Mise en ligne impossible."
      : messageDeResultat(resultat);
  const liste =
    affichees.length > 0 ? (
      <ul className="list-disc pl-5">
        {affichees.map((r) => (
          <li key={r.code + r.phrase}>{r.phrase}</li>
        ))}
      </ul>
    ) : null;

  let ligne: ReactNode = null;
  switch (etat) {
    case "eteint":
      ligne = <p>Éteint. La page se met en ligne comme d&apos;habitude.</p>;
      break;
    case "aucun":
      ligne = <p>Aucun examen pour cette version de la page.</p>;
      break;
    case "en_cours":
      ligne = <p>Examen en cours…</p>;
      break;
    case "interrompu":
      ligne = <p>Examen interrompu. Vous pouvez le relancer.</p>;
      break;
    case "prete":
      ligne = (
        <p>
          <Pastille libelle="Prête" /> — La page est prête. Vous pouvez la mettre en ligne.
        </p>
      );
      break;
    case "prete_retravaillee":
      ligne = (
        <>
          <p>
            <Pastille libelle="Prête" /> — La page est prête, avec{" "}
            {pluriel(n, "texte retravaillé", "textes retravaillés")} par la relecture automatique.
          </p>
          <p>
            <a className="underline" href="#textes-de-la-page">
              Voir les textes retravaillés
            </a>
          </p>
        </>
      );
      break;
    case "a_refaire":
      ligne = (
        <>
          <p>
            <Pastille libelle="À refaire" /> — La relecture automatique conseille de reprendre la
            page avant de la mettre en ligne.
          </p>
          {liste}
        </>
      );
      break;
    case "bloquee":
      ligne = (
        <>
          <p>
            <Pastille libelle="À vérifier" /> — La relecture automatique signale :
          </p>
          {liste}
        </>
      );
      break;
    case "non_rendu":
      ligne = (
        <p>
          Examen non rendu : {motifEnMots(examen?.motif ?? null)}.{" "}
          {consigneNonRendu(examen?.motif ?? null)}
        </p>
      );
      break;
    case "perime":
      ligne = (
        <p>
          La page a changé depuis l&apos;examen du {date}. Relancez l&apos;examen pour un avis à
          jour.
        </p>
      );
      break;
    case "indisponible":
      ligne = <p>Indisponible (migration en attente ?).</p>;
      break;
  }

  const detail =
    examen && etat !== "eteint" && etat !== "indisponible" && etat !== "en_cours" ? (
      <p className="text-sm">
        {`Examen du ${date} · ${pluriel(examen.tours, "passage", "passages")} · ${pluriel(examen.reprises, "reprise", "reprises")} · coût : ${examen.coutUsd.toFixed(2).replace(".", ",")} $`}
      </p>
    ) : null;

  return (
    <section aria-label="Examen avant mise en ligne" className="space-y-2">
      {etat === "en_cours" ? <meta httpEquiv="refresh" content="10" /> : null}
      <h3 className="font-semibold">Examen avant mise en ligne</h3>
      {attentePhoto ? <p>{attentePhoto}</p> : null}
      {photo && !photo.surAValider ? (
        <p>
          <a className="underline" href={adresseDesPhotos(retour)}>
            Ouvrir « Photos à examiner »
          </a>
        </p>
      ) : null}
      {!attentePhoto && etat !== "eteint" && !uneProtectionBloque(examen) ? (
        <p>Conseils de relecture : ils n&apos;empêchent pas la mise en ligne.</p>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
      {ligne}
      {detail}
      {AVEC_RELANCE.has(etat) ? (
        <form action={relancerExamenAction}>
          <input type="hidden" name="memberId" value={memberId} />
          <input type="hidden" name="retour" value={retour} />
          <button type="submit" className="border-terracotta border px-3 py-1 text-sm">
            Relancer l&apos;examen
          </button>
        </form>
      ) : null}
      {etat === "prete_retravaillee" ? (
        <form action={retenirEtPublierAction}>
          <input type="hidden" name="memberId" value={memberId} />
          <input type="hidden" name="retour" value={retour} />
          <button type="submit" className="bg-terracotta px-3 py-1 text-sm text-white">
            Retenir les textes retravaillés et mettre en ligne
          </button>
        </form>
      ) : null}
    </section>
  );
}
