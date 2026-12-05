"use client";
// use-client: jugement des pièces (état local, useTransition + Server Actions)

// Les pièces d'un apporteur : ouvrir, puis « conforme » ou « à retransmettre » avec un motif.

import dynamic from "next/dynamic";
import { useState, useTransition } from "react";

import {
  apercuDemandePiecesAction,
  envoyerDemandePiecesAction,
  jugerPieceAction,
} from "@/features/apporteurs-reseau/actions-apporteurs";
import { appelSur } from "@/features/apporteurs-reseau/appel-sur";
import {
  LIBELLE_PIECE,
  MOTIFS_A_RETRANSMETTRE,
  type TypePiece,
} from "@/features/apporteurs-reseau/regles-dossier";

import type { CibleDepot } from "./DeposerPieceAdmin";
import { ApercuEmail, MessageRetour, type EmailApercu } from "./ApercuEmail";
import { useSignalerReussite } from "./BlocDecision";
// Chargée à la demande : la visionneuse n'est utile qu'au clic sur « Ouvrir » (budget console).
const VisionneusePiece = dynamic(
  () => import("./VisionneusePiece").then((m) => ({ default: m.VisionneusePiece })),
  { ssr: false },
);

const DeposerPieceAdmin = dynamic(
  () => import("./DeposerPieceAdmin").then((m) => ({ default: m.DeposerPieceAdmin })),
  { ssr: false },
);

export interface PieceAffichee {
  id: string;
  type: TypePiece;
  libelle?: string | null;
  statut: "deposee" | "conforme" | "a_retransmettre";
  motif: string | null;
  nomFichier: string;
  deposeeLe: string;
  /** Le fichier a été effacé après vérification : pas de lien, pas de bouton. */
  purgee?: boolean;
  lienOuvrir: string | null;
}

const PASTILLE: Record<PieceAffichee["statut"], { texte: string; classe: string }> = {
  deposee: {
    texte: "À vérifier",
    classe: "bg-[color:var(--color-admin-warning-soft)] text-[color:var(--color-admin-warning-fg)]",
  },
  conforme: {
    texte: "Conforme",
    classe: "bg-[color:var(--color-admin-success-soft)] text-[color:var(--color-admin-success-fg)]",
  },
  a_retransmettre: {
    texte: "À retransmettre",
    classe:
      "bg-[color:var(--color-admin-destructive-soft)] text-[color:var(--color-admin-destructive-fg)]",
  },
};

function LignePiece({
  apporteurId,
  piece,
  modifiable,
  onRemplacer,
}: {
  apporteurId: string;
  piece: PieceAffichee;
  /** Jugement possible (dossier modifiable ET droit de juger). */
  modifiable: boolean;
  onRemplacer?: ((cible: CibleDepot) => void) | undefined;
}) {
  const [motif, setMotif] = useState<string>(piece.motif ?? "illisible");
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  const juger = (verdict: "conforme" | "a_retransmettre") =>
    demarrer(async () => {
      setRetour(
        await appelSur(() =>
          jugerPieceAction({
            apporteurId,
            pieceId: piece.id,
            verdict,
            motif: verdict === "conforme" ? null : motif,
          }),
        ),
      );
    });
  const p = PASTILLE[piece.statut];
  const nomPiece = `${LIBELLE_PIECE[piece.type]}${piece.type === "autre" && piece.libelle ? ` : ${piece.libelle}` : ""}`;
  return (
    <li className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
        <div>
          <strong>
            {LIBELLE_PIECE[piece.type]}
            {piece.type === "autre" && piece.libelle ? ` : ${piece.libelle}` : ""}
          </strong>
          <div className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            {piece.nomFichier} · déposée le {piece.deposeeLe}
          </div>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-[length:var(--text-admin-sm)] font-semibold ${p.classe}`}
        >
          {p.texte}
          {piece.statut === "a_retransmettre" && piece.motif
            ? ` (${MOTIFS_A_RETRANSMETTRE.find((m) => m.valeur === piece.motif)?.libelle ?? piece.motif})`
            : ""}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
        {piece.purgee ? (
          <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            Fichier effacé après vérification
          </span>
        ) : piece.lienOuvrir ? (
          <VisionneusePiece
            lien={piece.lienOuvrir}
            nomFichier={piece.nomFichier}
            libelle={LIBELLE_PIECE[piece.type]}
          />
        ) : (
          <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            Fichier effacé après vérification
          </span>
        )}
        {modifiable && !piece.purgee ? (
          <>
            {piece.statut !== "conforme" ? (
              <button
                type="button"
                className="admin-button"
                disabled={enCours}
                aria-label={`Marquer conforme : ${nomPiece}`}
                onClick={() => juger("conforme")}
              >
                {enCours ? "Enregistrement…" : "Conforme"}
              </button>
            ) : null}
            <label className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
              Motif du renvoi{" "}
              <select
                aria-label={`Motif du renvoi : ${nomPiece}`}
                className="admin-select"
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
                disabled={enCours}
              >
                {MOTIFS_A_RETRANSMETTRE.map((m) => (
                  <option key={m.valeur} value={m.valeur}>
                    {m.libelle}
                  </option>
                ))}
              </select>
            </label>
            {piece.type === "rib" && motif === "mauvais_nom" ? (
              <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                Un RIB au mauvais nom se corrige par « À compléter » : il n&apos;est pas redemandé
                ici.
              </span>
            ) : null}
            <button
              type="button"
              className="admin-button-secondary"
              disabled={enCours}
              aria-label={`Demander de renvoyer : ${nomPiece}`}
              onClick={() => juger("a_retransmettre")}
            >
              Demander de renvoyer
            </button>
          </>
        ) : null}
        {onRemplacer && !piece.purgee ? (
          <button
            type="button"
            className="admin-button-ghost"
            aria-label={`Remplacer : ${nomPiece}`}
            onClick={() =>
              onRemplacer({
                type: piece.type,
                ...(piece.type === "autre" ? { remplaceId: piece.id } : {}),
                ...(piece.libelle ? { libelle: piece.libelle } : {}),
              })
            }
          >
            Remplacer
          </button>
        ) : null}
      </div>
      <MessageRetour retour={retour} />
    </li>
  );
}

/** Ce que la fiche sait de la demande de pièces : la liste, et ce qui est déjà parti. */
export interface DemandePiecesAffichee {
  /** Lignes de l'e-mail unique (pièces à retransmettre + Kbis si le registre est muet). */
  lignes: string[];
  /** Dernier envoi lu au journal des e-mails : « Demande envoyée le … » ou « Échec ». */
  suivi: {
    etat: "envoyee" | "echec" | "rejetee" | "annulee" | "en_attente";
    le: string;
    emailLogId?: string | null;
  } | null;
  /** La MÊME liste est déjà partie : un nouvel envoi demande confirmation. */
  dejaEnvoyee: boolean;
}

function DemandePieces({
  apporteurId,
  demande,
  baseEmailsEnvoyes = null,
}: {
  apporteurId: string;
  demande: DemandePiecesAffichee;
  baseEmailsEnvoyes?: string | null;
}) {
  const onReussite = useSignalerReussite();
  const [email, setEmail] = useState<EmailApercu | null>(null);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  const [dejaLe, setDejaLe] = useState<string | null>(null);
  // Mot personnel et texte réécrit (null = texte d'origine) : appliqués à l'aperçu ET à l'envoi.
  const [mot, setMot] = useState("");
  const [texte, setTexte] = useState<string | null>(null);
  const fermer = () => {
    setEmail(null);
    setTexte(null);
  };
  const preparer = () =>
    demarrer(async () => {
      setRetour(null);
      const r = await appelSur(() => apercuDemandePiecesAction({ apporteurId, note: mot }));
      if (r.ok) {
        setTexte(null);
        setEmail(r.email);
        setDejaLe(r.dejaEnvoyeLe ?? null);
      } else setRetour(r);
    });
  const actualiser = (t: string | null) =>
    demarrer(async () => {
      setRetour(null);
      const r = await appelSur(() =>
        apercuDemandePiecesAction({ apporteurId, note: mot, texte: t }),
      );
      if (r.ok) {
        setTexte(t);
        setEmail(r.email);
      } else setRetour(r);
    });
  const envoyer = () =>
    demarrer(async () => {
      const r = await appelSur(() =>
        envoyerDemandePiecesAction({
          apporteurId,
          confirmerRenvoi: dejaLe !== null,
          note: mot,
          texte,
        }),
      );
      if (r.ok) {
        fermer();
        onReussite(r.message);
      } else setRetour(r);
    });
  return (
    <section
      aria-label="Demander les pièces à l'apporteur"
      className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
    >
      <h3 className="font-semibold">Demander les pièces à l&apos;apporteur</h3>
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        Un e-mail qui liste seulement les pièces à retransmettre. Pour renvoyer tout le dossier avec
        une note, utilisez « À compléter » dans la décision.
      </p>
      {demande.lignes.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Aucune pièce à demander pour l&apos;instant.
        </p>
      ) : (
        <>
          <ul className="list-disc pl-[var(--space-admin-4)]">
            {demande.lignes.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          {demande.suivi ? (
            <p
              className={
                demande.suivi.etat === "echec" || demande.suivi.etat === "rejetee"
                  ? "font-semibold text-[color:var(--color-admin-destructive-fg)]"
                  : "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]"
              }
            >
              {demande.suivi.etat === "echec"
                ? "Échec : réessayer."
                : demande.suivi.etat === "rejetee"
                  ? "Demande rejetée par la messagerie du destinataire : réessayer."
                  : demande.suivi.etat === "annulee"
                    ? `Envoi annulé (enregistré le ${demande.suivi.le}).`
                    : demande.suivi.etat === "en_attente"
                      ? `Demande en attente d'envoi (enregistrée le ${demande.suivi.le}).`
                      : `Demande envoyée le ${demande.suivi.le}.`}
              {demande.suivi.emailLogId && baseEmailsEnvoyes ? (
                <>
                  {" "}
                  <a
                    className="underline"
                    href={`${baseEmailsEnvoyes}/${demande.suivi.emailLogId}`}
                  >
                    {demande.suivi.etat === "envoyee" ? "Voir l'e-mail envoyé" : "Voir l'e-mail"}
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
          {!email ? (
            <div className="flex flex-col gap-[var(--space-admin-2)]">
              <label className="flex flex-col gap-[var(--space-admin-1)]">
                <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                  Mot personnel (facultatif ; ajouté dans l&apos;e-mail)
                </span>
                <textarea
                  className="admin-textarea min-h-[70px]"
                  value={mot}
                  maxLength={1000}
                  onChange={(e) => setMot(e.target.value)}
                  disabled={enCours}
                />
              </label>
              <div>
                <button
                  type="button"
                  className="admin-button"
                  disabled={enCours}
                  onClick={preparer}
                >
                  {demande.dejaEnvoyee ? "Renvoyer la demande" : "Demander les pièces"}
                </button>
              </div>
            </div>
          ) : (
            <ApercuEmail
              email={email}
              libelleEnvoyer={dejaLe ? `Renvoyer (déjà envoyé le ${dejaLe})` : "Envoyer"}
              occupe={enCours}
              onEnvoyer={envoyer}
              texte={texte}
              onActualiserTexte={actualiser}
              onAnnuler={fermer}
            />
          )}
        </>
      )}
      <MessageRetour retour={retour} />
    </section>
  );
}

export function PiecesVerification({
  apporteurId,
  pieces,
  modifiable,
  demande,
  baseEmailsEnvoyes = null,
  peutJuger = true,
  peutDeposer = true,
}: {
  apporteurId: string;
  pieces: PieceAffichee[];
  modifiable: boolean;
  /** Droit de juger (même garde que le serveur) : faux = ni Conforme ni renvoi. */
  peutJuger?: boolean;
  /** Droit de déposer et dossier encore ouvert : faux = ni « Déposer » ni « Remplacer ». */
  peutDeposer?: boolean;
  /** Dossier « à vérifier » seulement : bloc « Demander les pièces à l'apporteur ». */
  demande?: DemandePiecesAffichee | undefined;
  /** Base du journal des e-mails envoyés (rôles autorisés) : lien « Voir l'e-mail envoyé ». */
  baseEmailsEnvoyes?: string | null;
}) {
  const [cible, setCible] = useState<CibleDepot | null>(null);
  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      {pieces.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Aucune pièce déposée pour l&apos;instant.
        </p>
      ) : (
        <ul className="flex flex-col gap-[var(--space-admin-2)]">
          {pieces.map((p) => (
            <LignePiece
              key={p.id}
              apporteurId={apporteurId}
              piece={p}
              modifiable={modifiable && peutJuger}
              onRemplacer={peutDeposer ? setCible : undefined}
            />
          ))}
        </ul>
      )}
      {peutDeposer ? (
        <DeposerPieceAdmin
          key={cible ? `${cible.type}-${cible.remplaceId ?? ""}` : "libre"}
          apporteurId={apporteurId}
          cible={cible}
        />
      ) : null}
      {demande ? (
        <DemandePieces
          apporteurId={apporteurId}
          demande={demande}
          baseEmailsEnvoyes={baseEmailsEnvoyes}
        />
      ) : null}
    </div>
  );
}
