// Le fil de la conversation d'une demande — lecture seule (lot L5b, 2026-12).
//
// Composant SERVEUR, sans état ni script : il ne lit rien, il montre le `Fil` que la fiche lui donne
// (`features/echanges/fil-conversation.ts`). Texte seul : jamais le HTML d'un e-mail reçu.
//
// Lisible : texte à 16 px, repères à 14 px au moins, le sens d'un message (« Reçu » / « Envoyé »)
// dit en TOUTES LETTRES et par la forme (flèche), jamais par la couleur seule. Le vocabulaire est
// celui de Will : « la personne », « réponse reçue », pas de mot de messagerie. La partie citée de
// notre message est repliée.
//
// Rien ne s'affiche tant qu'aucune réponse n'est arrivée : l'appelant ne le monte pas (voir
// `filAReponseRecue`), pour ne pas doubler le bloc « Réponses envoyées » d'un fil sans suite.

import { LIBELLE_SOURCE, type EntreeFil, type Fil } from "@/features/echanges/fil-conversation";

/** Heure de Paris : un seul formateur pour tout le fil (critique C26). */
const FORMAT_DATE_HEURE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const TEXTE = "text-[length:var(--text-admin-base)] leading-[var(--lh-admin-body)]";
const REPERE = "text-[14px] text-[color:var(--color-admin-fg-muted)]";

function Entree({ e }: { e: EntreeFil }): React.ReactElement {
  const recu = e.sens === "recu";
  return (
    <li
      className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
      data-sens={e.sens}
      data-automatique={e.automatique ? "oui" : "non"}
      style={e.automatique ? { opacity: 0.75 } : undefined}
    >
      <p className={`${TEXTE} font-semibold text-[color:var(--color-admin-fg)]`}>
        <span aria-hidden="true">{recu ? "← " : "→ "}</span>
        {e.source === "demande"
          ? "Message de la personne"
          : recu
            ? "Réponse reçue de la personne"
            : e.source === "zoho"
              ? "Envoyé depuis Zoho"
              : e.source === "automatiques"
                ? "Envoyé automatiquement"
                : "Envoyé depuis la console"}
        <span className={`${REPERE} font-normal`}> · {FORMAT_DATE_HEURE.format(e.date)}</span>
      </p>
      <p className={`${TEXTE} text-[color:var(--color-admin-fg)]`}>{e.titre}</p>
      {e.automatique && recu ? (
        <p className={REPERE}>Réponse automatique de la messagerie : à lire, rien à faire.</p>
      ) : null}
      {e.autreExpediteur ? (
        <p className={REPERE}>
          Écrit depuis une autre adresse que celle de la personne (collègue en copie, adresse
          personnelle).
        </p>
      ) : null}
      {e.recue ? <p className={REPERE}>✓ Reçue : la personne a répondu.</p> : null}
      {e.nonPartie ? (
        <p className={`${TEXTE} font-semibold text-[color:var(--color-admin-fg)]`}>
          Non partie ou refusée : voir le détail des envois sous le fil.
        </p>
      ) : null}
      {e.indesirable ? (
        <p className={REPERE}>
          Classé indésirable par Zoho : à lire avec prudence. La demande n&apos;a pas été remise « à
          traiter ».
        </p>
      ) : null}
      {e.texteReserve ? (
        <p className={REPERE}>Le texte est réservé aux administrateurs.</p>
      ) : e.texte ? (
        <p
          className={`mt-[var(--space-admin-2)] ${TEXTE} text-[color:var(--color-admin-fg)]`}
          style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
        >
          {e.texte}
        </p>
      ) : recu && e.source === "recues" ? (
        <p className={REPERE}>Le texte n&apos;a pas pu être lu : à ouvrir dans Zoho.</p>
      ) : null}
      {e.extraitSeul && e.texte ? (
        <p className={REPERE}>Début du message seulement : le texte entier est dans Zoho.</p>
      ) : null}
      {e.citation ? (
        <details className="mt-[var(--space-admin-2)]">
          <summary className={`cursor-pointer select-none ${REPERE}`}>Voir le message cité</summary>
          <p
            className={`mt-[var(--space-admin-2)] ${REPERE}`}
            style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
          >
            {e.citation}
          </p>
        </details>
      ) : null}
      {e.pieceJointe ? <p className={REPERE}>Pièce jointe : à ouvrir dans Zoho.</p> : null}
      {e.lienZoho ? (
        <a
          href={e.lienZoho}
          target="_blank"
          rel="noopener noreferrer"
          className={`admin-link text-[14px]`}
        >
          Ouvrir dans Zoho
        </a>
      ) : null}
    </li>
  );
}

export function FilConversation({ fil }: { fil: Fil }): React.ReactElement {
  return (
    <section className="admin-card admin-card-wide" id="echanges" aria-labelledby="echanges-titre">
      <h2 className="admin-h2" id="echanges-titre">
        Échanges avec cette personne ({fil.entrees.length})
      </h2>
      <p className={REPERE}>Du plus ancien au plus récent, heure de Paris. Lecture seule.</p>
      {fil.enPanne.length > 0 ? (
        <p role="status" className={`${TEXTE} font-semibold text-[color:var(--color-admin-fg)]`}>
          Attention : {fil.enPanne.map((s) => LIBELLE_SOURCE[s]).join(", ")} — illisible pour
          l&apos;instant. Le fil ci-dessous est incomplet.
        </p>
      ) : null}
      <ol className="mt-[var(--space-admin-3)] space-y-[var(--space-admin-3)]">
        {fil.entrees.map((e) => (
          <Entree key={e.cle} e={e} />
        ))}
      </ol>
    </section>
  );
}
