// Liste des fiches à relire (lot L2 de F156) : une ligne par fiche, « Lire » et « Approuver ».
// Server Component, sans JavaScript propre : `<form action>` ; le seul client est `SubmitButton`.
// L'état (filtre) est dans l'adresse. « Approuver » renvoie l'empreinte du texte AFFICHÉ.

import { RefusFocalise } from "./RefusFocalise";
import { ApprouverQuandMeme, ficheAUnRefus } from "./ApprouverQuandMeme";
import Link from "next/link";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { CONFIRMATION_APPROBATION } from "../confirmations";
import { LIBELLE_FAMILLE, TAG_FAMILLE } from "../famille";
import { cleFiche, lienFiche } from "../liens";
import { approuverDepuisConsole, demanderModifsDepuisConsole } from "./actions";
import { Ecarter } from "./Ecarter";
import { detailRefus, motifLisible, retenueLisible, type MessageRelire } from "./message";
import { LIBELLE_NIVEAU, ecritIlYa, niveauNote, type FicheARelire } from "./donnees";

export const CLASSE_NIVEAU = {
  ok: "cc-n-ok",
  moy: "cc-n-moy",
  bas: "cc-n-bas",
  inconnu: "",
} as const;
export const SYMBOLE_NIVEAU = { ok: "✓", moy: "~", bas: "✕", inconnu: "?" } as const;

export function Note({ note, seuil }: { note: number | null; seuil: number }) {
  const niveau = niveauNote(note, seuil);
  return (
    <span className={`cc-note ${CLASSE_NIVEAU[niveau]}`}>
      {note === null ? "—" : note}
      <span className="cc-sr">
        {note === null ? " note inconnue" : ` sur 100, ${LIBELLE_NIVEAU[niveau]}`}
      </span>
    </span>
  );
}

export function Meta({
  fiche,
  maintenant,
  bloque = false,
  motif,
}: {
  fiche: FicheARelire;
  maintenant: Date;
  /** Fiche bloquée : pastille « Bloqué » à la place de celle de la famille. */
  bloque?: boolean;
  /** Raison courte d'un blocage (ligne de la section « Bloqués »). */
  motif?: string;
}) {
  return (
    <div className="cc-meta cc-une-ligne">
      {bloque ? (
        <span className="cc-tag cc-framb">Bloqué</span>
      ) : (
        <span className={`cc-tag ${TAG_FAMILLE[fiche.famille]}`}>
          {LIBELLE_FAMILLE[fiche.famille]}
        </span>
      )}
      {motif
        ? ` · ${motif}`
        : ` · ${fiche.campagne ? `campagne ${fiche.campagne}` : "sans campagne"}`}
      {" · "}écrit {ecritIlYa(fiche.creeLe, maintenant)}
    </div>
  );
}

export function Liste({
  adminPrefix,
  fiches,
  seuil,
  maintenant,
  peutEcrire,
  superAdmin = false,
  message = null,
}: {
  adminPrefix: string;
  fiches: ReadonlyArray<FicheARelire>;
  seuil: number;
  maintenant: Date;
  peutEcrire: boolean;
  /** « Publier quand même » : toujours proposé à ce rôle. */
  superAdmin?: boolean;
  /** Retour de la dernière décision : affiché sous la fiche concernée si son id y correspond. */
  message?: MessageRelire | null;
}) {
  if (fiches.length === 0) {
    return (
      <div className="cc-vide-carte">
        <span className="cc-vide-ico" aria-hidden="true">
          ✓
        </span>
        <span className="cc-vide-txt">Rien à relire dans cette famille pour le moment</span>
      </div>
    );
  }
  return (
    <ul className="cc-liste cc-relire-liste">
      {fiches.map((f) => (
        <li key={f.jobId} id={f.reviewId ? `fiche-${f.reviewId}` : undefined} className="cc-ligne">
          <Note note={f.note} seuil={seuil} />
          <div>
            <h3 className="cc-une-ligne" title={f.titre}>
              {f.titre}
            </h3>
            <Meta fiche={f} maintenant={maintenant} />
            {f.retenuePorte ? (
              <p className="cc-relire-porte">{retenueLisible(f.retenuePorte)}</p>
            ) : null}
          </div>
          <div className="cc-act">
            <Link
              className="cc-btn cc-btn-s cc-sm cc-relire-btn"
              href={lienFiche(adminPrefix, cleFiche("j", f.jobId))}
            >
              Lire<span className="cc-sr"> « {f.titre} »</span>
            </Link>
            {peutEcrire && f.reviewId ? (
              <form action={approuverDepuisConsole}>
                <input type="hidden" name="id" value={f.reviewId} />
                {f.empreinte ? (
                  <input type="hidden" name="empreinteTexte" value={f.empreinte} />
                ) : null}
                <ConfirmSubmitButton
                  className="cc-btn cc-btn-p cc-sm cc-relire-btn"
                  confirmMessage={CONFIRMATION_APPROBATION}
                  ariaLabel={`Approuver « ${f.titre} »`}
                >
                  Approuver
                </ConfirmSubmitButton>
              </form>
            ) : null}
            {peutEcrire && f.reviewId ? (
              <details className="cc-menu-plus cc-relire-modifs">
                <summary
                  className="cc-btn cc-btn-n cc-sm cc-relire-btn"
                  title="Demander des modifications ou écarter"
                >
                  Plus d&apos;actions<span className="cc-sr"> pour « {f.titre} »</span>
                </summary>
                {/* Un seul panneau : deux formulaires posés côte à côte se recouvriraient. */}
                <div className="cc-fenetre">
                  <form action={demanderModifsDepuisConsole} className="cc-relire-ecarter">
                    <input type="hidden" name="id" value={f.reviewId} />
                    <label htmlFor={`consigne-${f.reviewId}`}>Consigne pour la réécriture</label>
                    <textarea
                      id={`consigne-${f.reviewId}`}
                      name="consigne"
                      required
                      minLength={10}
                      maxLength={5000}
                      rows={3}
                      className="cc-relire-motif"
                    />
                    <SubmitButton
                      className="cc-btn cc-btn-s cc-sm cc-relire-btn"
                      pendingLabel="Envoi…"
                    >
                      Envoyer la consigne
                    </SubmitButton>
                  </form>
                  <Ecarter reviewId={f.reviewId} titre={f.titre} />
                </div>
              </details>
            ) : null}
            {peutEcrire && ficheAUnRefus(f, message, superAdmin) ? (
              <ApprouverQuandMeme fiche={f} superAdmin={superAdmin} />
            ) : null}
            <RefusFiche message={message} reviewId={f.reviewId} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Refus affiché sous la fiche concernée : phrase simple en tête, raison détaillée repliée. */
export function RefusFiche({
  message,
  reviewId,
}: {
  message: MessageRelire | null | undefined;
  reviewId: string | null;
}) {
  if (!message || message.ok || !reviewId || message.id !== reviewId) return null;
  const detail = detailRefus(message.message);
  return (
    <RefusFocalise reviewId={reviewId}>
      <p>! {motifLisible(message.message)}</p>
      {detail ? (
        <details className="cc-relire-refus-detail">
          <summary>Détail</summary>
          <p>{detail}</p>
        </details>
      ) : null}
    </RefusFocalise>
  );
}

/** Retour d'une décision, rendu tel que l'action l'a donné (texte jamais réécrit). */
export function BandeauMessage({ message }: { message: MessageRelire }) {
  return (
    <p
      role={message.ok ? "status" : "alert"}
      className={`cc-relire-message ${message.ok ? "cc-ok" : "cc-ko"}`}
    >
      {message.ok ? "✓ " : "! "}
      {motifLisible(message.message)}
    </p>
  );
}
