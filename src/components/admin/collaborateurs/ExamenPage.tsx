/**
 * Bloc « Examen avant mise en ligne » (RED-4h) : ce que la relecture automatique a dit de la page, en lecture,
 * plus le bouton « Relancer l'examen ». Composant SERVEUR, formulaires natifs, aucun JavaScript client.
 * Posé juste au-dessus de « Visible par Google ? », donc avant le bouton de mise en ligne.
 *
 * Le formulaire de forçage (« Publier quand même ») est fourni par l'appelant dans `forcage` ; il n'est rendu
 * que pour une personne autorisée et seulement pour « à refaire », « non rendu » et « périmé » : jamais pour
 * « bloquée ».
 */
import type { ReactNode } from "react";

import { relancerExamenAction } from "@/server/actions/equipe/examen";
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
  if (motif === "file_absente") return "tâche non lancée";
  return "service indisponible";
}

const RESULTATS: Record<string, string> = {
  lance: "Examen lancé.",
  eteint: "L'examen est éteint.",
  "en-cours": "Un examen est déjà en cours.",
  "mise-en-forme": "Une mise en forme est en cours : réessayez dans quelques minutes.",
  indisponible: "Examen indisponible pour le moment.",
  refus: "Action réservée.",
};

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

export function ExamenPage({
  memberId,
  retour,
  etat,
  examen,
  raisons,
  peutForcer,
  forcage,
  resultat,
}: {
  memberId: string;
  /** Chemin relatif de la console où revenir après l'action. */
  retour: string;
  etat: EtatExamen;
  examen: ExamenLu | null;
  raisons: readonly RaisonAffichee[];
  /** Vrai si l'administrateur connecté peut publier malgré l'avis. */
  peutForcer: boolean;
  forcage?: ReactNode;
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
      ligne = <p>Examen non rendu : {motifEnMots(examen?.motif ?? null)}.</p>;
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
      (forcage ?? null)
    ) : (
      <p>Seul le dirigeant peut mettre en ligne une page que la relecture déconseille.</p>
    ));

  return (
    <section aria-label="Examen avant mise en ligne" className="space-y-2">
      {etat === "en_cours" ? <meta httpEquiv="refresh" content="10" /> : null}
      <h3 className="font-semibold">Examen avant mise en ligne</h3>
      {resultat && RESULTATS[resultat] ? <p role="status">{RESULTATS[resultat]}</p> : null}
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
      {reserve || null}
    </section>
  );
}
