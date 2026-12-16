/**
 * Bloc « Examen avant mise en ligne » (RED-4h) : ce que la relecture automatique a dit de la page, en lecture,
 * plus le bouton « Relancer l'examen ». Composant SERVEUR, formulaires natifs, aucun JavaScript client.
 * Posé juste au-dessus de « Visible par Google ? », donc avant le bouton de mise en ligne.
 *
 * Le formulaire « Publier quand même » n'est rendu que pour une personne autorisée et seulement pour « à refaire »,
 * « non rendu » et « périmé » : jamais pour « bloquée ». Le serveur revérifie tout au clic.
 */
import type { ReactNode } from "react";

import {
  publierQuandMemeAction,
  relancerExamenAction,
  retenirEtPublierAction,
} from "@/server/actions/equipe/examen";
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

/**
 * Ce que lit une personne qui ne peut pas forcer, sous l'avis. Une seule consigne, jamais deux contraires :
 * « reprenez la page » n'a de sens que pour « à refaire » et « périmé » ; pour un « non rendu » la page n'est
 * pas en cause ; et sous un plafond, relancer ne change rien (cf. `consigneNonRendu`).
 */
export function complementSansForcage(etat: EtatExamen): string {
  const debut = "Seul le dirigeant peut mettre en ligne une page que la relecture déconseille.";
  const demande = "demandez au dirigeant de la mettre en ligne";
  // « Non rendu » : la consigne de relance est déjà dite plus haut ; ici, seulement la demande au dirigeant.
  if (etat === "non_rendu") return `${debut} Pour vous : ${demande}.`;
  return `${debut} Pour vous : reprenez la page, puis cliquez sur « Relancer l'examen », ou ${demande}.`;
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
const AVEC_FORCAGE: ReadonlySet<EtatExamen> = new Set(["a_refaire", "non_rendu", "perime"]);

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

/** « Publier quand même » : formulaire natif, réservé aux personnes autorisées (posé par `ExamenPage`). */
function BlocForcage({
  memberId,
  retour,
  examenId,
}: {
  memberId: string;
  retour: string;
  examenId: string;
}) {
  return (
    <form action={publierQuandMemeAction} className="space-y-2" aria-label="Publier quand même">
      <input type="hidden" name="memberId" value={memberId} />
      <input type="hidden" name="examenId" value={examenId} />
      <input type="hidden" name="retour" value={retour} />
      <h4 className="font-semibold">Publier quand même</h4>
      <p>
        Les interdits (accord, consentement à l&apos;image, refus ou retrait de la personne, numéros
        d&apos;entreprise, coordonnées, mots interdits) restent vérifiés au moment du clic.
      </p>
      <label className="block">
        Motif (obligatoire, 20 caractères au moins)
        <textarea
          name="motif"
          required
          minLength={20}
          maxLength={500}
          rows={3}
          className="block w-full border"
        />
      </label>
      <label className="block">
        <input type="checkbox" name="lu" required /> J&apos;ai lu les raisons de la relecture
      </label>
      <button type="submit" className="bg-terracotta px-3 py-1 text-sm text-white">
        Publier quand même
      </button>
    </form>
  );
}

export function ExamenPage({
  memberId,
  retour,
  etat,
  examen,
  raisons,
  peutForcer,
  resultat,
}: {
  memberId: string;
  /** Chemin relatif de la console où revenir après l'action. */
  retour: string;
  etat: EtatExamen;
  examen: ExamenLu | null;
  raisons: readonly RaisonAffichee[];
  /** Vrai si l'administrateur connecté peut publier malgré l'avis (réglage `equipe.publication_forcee.autorises`). */
  peutForcer: boolean;
  /** Valeur de `?examen=` après une action. */
  resultat?: string | undefined;
}) {
  const n = nombreDePropositions(examen?.propositions);
  const date = examen ? jjmmHhmm(examen.termineLe ?? examen.creeLe) : "";
  const liste =
    raisons.length > 0 ? (
      <ul className="list-disc pl-5">
        {raisons.map((r) => (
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
            <Pastille libelle="Bloquée" /> — Mise en ligne impossible :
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

  const reserve =
    AVEC_FORCAGE.has(etat) &&
    (peutForcer ? (
      examen ? (
        <BlocForcage memberId={memberId} retour={retour} examenId={examen.id} />
      ) : null
    ) : (
      <p>{complementSansForcage(etat)}</p>
    ));

  return (
    <section aria-label="Examen avant mise en ligne" className="space-y-2">
      {etat === "en_cours" ? <meta httpEquiv="refresh" content="10" /> : null}
      <h3 className="font-semibold">Examen avant mise en ligne</h3>
      {messageDeResultat(resultat) ? <p role="status">{messageDeResultat(resultat)}</p> : null}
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
      {reserve || null}
    </section>
  );
}
