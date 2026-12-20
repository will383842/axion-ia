// Liste des fiches à relire (lot L2 de F156) : une ligne par fiche, « Lire » et « Approuver ».
// Server Component, sans JavaScript propre : `<form action>` ; le seul client est `SubmitButton`.
// L'état (filtre) est dans l'adresse. « Approuver » renvoie l'empreinte du texte AFFICHÉ.

import Link from "next/link";
import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { CLASSE_FAMILLE, LIBELLE_FAMILLE } from "../famille";
import { cleFiche, lienFiche } from "../liens";
import { approuverDepuisConsole, demanderModifsDepuisConsole } from "./actions";
import { CONSIGNE_MAX, CONSIGNE_MIN, type MessageRelire } from "./message";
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
  seuil,
  maintenant,
}: {
  fiche: FicheARelire;
  seuil: number;
  maintenant: Date;
}) {
  const niveau = niveauNote(fiche.note, seuil);
  return (
    <p className="cc-meta">
      <span className={CLASSE_FAMILLE[fiche.famille]}>{LIBELLE_FAMILLE[fiche.famille]}</span>
      {" · "}
      <span aria-hidden="true">{SYMBOLE_NIVEAU[niveau]} </span>
      {fiche.note === null ? "Note inconnue" : `Note ${fiche.note}/100 (${LIBELLE_NIVEAU[niveau]})`}
      {" · "}
      {fiche.campagne ?? "Sans campagne"}
      {" · "}
      Écrit {ecritIlYa(fiche.creeLe, maintenant)}
    </p>
  );
}

export function Liste({
  adminPrefix,
  fiches,
  seuil,
  maintenant,
  peutEcrire,
}: {
  adminPrefix: string;
  fiches: ReadonlyArray<FicheARelire>;
  seuil: number;
  maintenant: Date;
  peutEcrire: boolean;
}) {
  if (fiches.length === 0) {
    return <p className="cc-info">Rien à relire dans cette famille pour le moment.</p>;
  }
  return (
    <ul className="cc-liste cc-relire-liste">
      {fiches.map((f) => (
        <li key={f.jobId} className="cc-ligne">
          <Note note={f.note} seuil={seuil} />
          <div>
            <h3>{f.titre}</h3>
            <Meta fiche={f} seuil={seuil} maintenant={maintenant} />
            {peutEcrire && f.reviewId ? (
              <details className="cc-relire-modifs">
                <summary>Demander des modifications</summary>
                <form action={demanderModifsDepuisConsole}>
                  <input type="hidden" name="id" value={f.reviewId} />
                  <label htmlFor={`consigne-${f.reviewId}`} className="cc-sr">
                    Consigne de modification pour « {f.titre} »
                  </label>
                  <textarea
                    id={`consigne-${f.reviewId}`}
                    name="consigne"
                    required
                    minLength={CONSIGNE_MIN}
                    maxLength={CONSIGNE_MAX}
                    rows={3}
                    placeholder="Ce qu'il faut corriger (obligatoire)"
                    className="cc-relire-motif"
                  />
                  <SubmitButton
                    className="cc-btn cc-btn-s cc-sm cc-relire-btn"
                    pendingLabel="Envoi…"
                    ariaLabel={`Demander des modifications sur « ${f.titre} »`}
                  >
                    Envoyer la demande
                  </SubmitButton>
                </form>
              </details>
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
                <SubmitButton
                  className="cc-btn cc-btn-p cc-sm cc-relire-btn"
                  pendingLabel="Approbation…"
                  ariaLabel={`Approuver « ${f.titre} »`}
                >
                  Approuver
                </SubmitButton>
              </form>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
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
      {message.message}
    </p>
  );
}
