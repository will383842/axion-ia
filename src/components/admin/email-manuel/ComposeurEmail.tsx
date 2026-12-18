"use client";
// use-client: formulaire, aperçu, envoi de fichiers depuis le navigateur.
//
// Parcours E1 — le composeur. Un seul bouton principal à la fois : « Voir l'aperçu », puis
// « Envoyer ». Le destinataire se choisit dans la liste des contacts de la fiche (aucune saisie
// libre). L'aperçu est le rendu FIGÉ que le worker enverra tel quel.

import { useEffect, useRef, useState, useTransition } from "react";

import {
  annoncerPiecesAction,
  apercuAction,
  envoyerAction,
  finaliserPiecesAction,
  ouvrirComposeurAction,
  retirerPieceAction,
} from "@/features/email-manuel/actions";
import type {
  ApercuFige,
  DestinatairePossible,
  PieceMontree,
  VueBrouillon,
} from "@/features/email-manuel/types";
import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import { OBJET_MAX } from "@/lib/email-manuel/composeur";

interface Props {
  clientId: string;
  projetId: string | null;
  onFermer: () => void;
}

const champ =
  "w-full rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] px-3 py-2 text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]";
const etiquette =
  "mb-1 block text-[length:var(--text-admin-xs)] font-medium text-[color:var(--color-admin-fg-muted)]";

function libelleDestinataire(d: DestinatairePossible): string {
  return `${d.nom}${d.fonction ? ` (${d.fonction})` : ""} — ${d.email}`;
}

function cleAleatoire(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

export default function ComposeurEmail({ clientId, projetId, onFermer }: Props) {
  const dialogue = useRef<HTMLDialogElement | null>(null);
  const [cle] = useState(cleAleatoire);
  const [enCours, demarrer] = useTransition();
  const [brouillon, setBrouillon] = useState<VueBrouillon | null>(null);
  const [destinataires, setDestinataires] = useState<ReadonlyArray<DestinatairePossible>>([]);
  const [pieces, setPieces] = useState<ReadonlyArray<PieceMontree>>([]);
  const [adresseId, setAdresseId] = useState("");
  const [objet, setObjet] = useState("");
  const [corps, setCorps] = useState("");
  const [tutoiement, setTutoiement] = useState(false);
  const [apercu, setApercu] = useState<ApercuFige | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [parti, setParti] = useState(false);

  useEffect(() => {
    dialogue.current?.showModal();
    let annule = false;
    void ouvrirComposeurAction({ clientId, projetId, cleIdempotence: cle }).then((r) => {
      if (annule) return;
      if (!r.ok) {
        setErreur(r.message);
        return;
      }
      setBrouillon(r.brouillon);
      setDestinataires(r.destinataires);
      setPieces(r.pieces);
      setAdresseId(r.brouillon.adresseId ?? r.destinataires[0]?.adresseId ?? "");
      setObjet(r.brouillon.objet);
      setCorps(r.brouillon.corpsSource);
      setTutoiement(r.brouillon.tutoiement);
    });
    return () => {
      annule = true;
    };
  }, [clientId, projetId, cle]);

  // Tout changement du texte, du destinataire ou des pièces périme l'aperçu.
  const modifie = (action: () => void) => {
    setApercu(null);
    setErreur(null);
    action();
  };

  const voirApercu = () =>
    demarrer(async () => {
      if (!brouillon) return;
      setErreur(null);
      const r = await apercuAction({
        emailManuelId: brouillon.id,
        adresseId,
        objet,
        corpsSource: corps,
        tutoiement,
      });
      if (!r.ok) {
        setApercu(null);
        setErreur(r.message);
        return;
      }
      setApercu(r);
    });

  const envoyer = () =>
    demarrer(async () => {
      if (!brouillon || !apercu) return;
      const r = await envoyerAction({ emailManuelId: brouillon.id, empreinte: apercu.empreinte });
      if (!r.ok) {
        setErreur(r.message);
        if (/aperçu/i.test(r.message)) setApercu(null);
        return;
      }
      setParti(true);
    });

  const ajouterFichiers = (liste: FileList | null) =>
    demarrer(async () => {
      if (!brouillon || !liste || liste.length === 0) return;
      setErreur(null);
      const fichiers = Array.from(liste);
      const annonce = await annoncerPiecesAction({
        emailManuelId: brouillon.id,
        pieces: fichiers.map((f) => ({ nom: f.name, taille: f.size })),
      });
      if (!annonce.ok) {
        setErreur(annonce.message);
        return;
      }
      try {
        for (const [i, envoi] of annonce.envois.entries()) {
          const f = fichiers[i];
          if (!f) continue;
          const rep = await fetch(envoi.url, { method: "PUT", body: f });
          if (!rep.ok) throw new Error("envoi");
        }
      } catch {
        setErreur("Un fichier n'a pas pu être envoyé. Réessayez.");
      }
      const fin = await finaliserPiecesAction({
        emailManuelId: brouillon.id,
        jeton: annonce.jeton,
      });
      if (!fin.ok) {
        setErreur(fin.message);
        return;
      }
      setApercu(null);
      setPieces(fin.joignables);
      const refuse = fin.pieces.find((p) => p.statut !== "acceptee" && p.message);
      if (refuse?.message) setErreur(refuse.message);
    });

  const retirer = (pieceId: string) =>
    demarrer(async () => {
      if (!brouillon) return;
      const r = await retirerPieceAction({ emailManuelId: brouillon.id, pieceId });
      if (!r.ok) {
        setErreur(r.message);
        return;
      }
      setApercu(null);
      setPieces(r.joignables);
    });

  const choisi = destinataires.find((d) => d.adresseId === adresseId);

  return (
    <dialog
      ref={dialogue}
      aria-label="Envoyer un e-mail"
      onClose={onFermer}
      className="m-auto w-[min(56rem,96vw)] rounded-[var(--radius-admin-lg)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-0 text-[color:var(--color-admin-fg)] backdrop:bg-black/40"
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[length:var(--text-admin-lg)] font-semibold">Envoyer un e-mail</h2>
          <button
            type="button"
            className="admin-button-ghost"
            onClick={() => dialogue.current?.close()}
          >
            Fermer
          </button>
        </div>

        {parti ? (
          <div role="status" className="flex flex-col gap-3">
            <p>
              C&apos;est parti : l&apos;e-mail est en cours d&apos;envoi. Vous le retrouvez dans
              l&apos;historique de la fiche.
            </p>
            <div>
              <button
                type="button"
                className="admin-button"
                onClick={() => dialogue.current?.close()}
              >
                Terminer
              </button>
            </div>
          </div>
        ) : !brouillon ? (
          erreur ? (
            <p role="alert" className="text-[color:var(--color-admin-danger)]">
              {erreur}
            </p>
          ) : (
            <p role="status">Ouverture…</p>
          )
        ) : (
          <>
            <div>
              <label className={etiquette} htmlFor="em-destinataire">
                À qui ?
              </label>
              <select
                id="em-destinataire"
                className={champ}
                value={adresseId}
                onChange={(e) => modifie(() => setAdresseId(e.target.value))}
              >
                {destinataires.map((d) => (
                  <option key={d.adresseId} value={d.adresseId}>
                    {libelleDestinataire(d)}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                Seuls les contacts de cette fiche sont proposés.
              </p>
            </div>

            <div>
              <label className={etiquette} htmlFor="em-objet">
                Objet
              </label>
              <input
                id="em-objet"
                className={champ}
                value={objet}
                maxLength={OBJET_MAX}
                onChange={(e) => modifie(() => setObjet(e.target.value))}
              />
            </div>

            <div>
              <label className={etiquette} htmlFor="em-message">
                Message
              </label>
              <textarea
                id="em-message"
                className={champ}
                rows={10}
                value={corps}
                onChange={(e) => modifie(() => setCorps(e.target.value))}
              />
              <label className="mt-1 flex items-center gap-2 text-[length:var(--text-admin-xs)]">
                <input
                  type="checkbox"
                  checked={tutoiement}
                  onChange={(e) => modifie(() => setTutoiement(e.target.checked))}
                />
                Tutoyer cette personne
              </label>
            </div>

            <div>
              <span className={etiquette}>Fichiers joints (5 au plus, 10 Mo en tout)</span>
              {pieces.length > 0 ? (
                <ul className="mb-2 flex flex-col gap-1">
                  {pieces.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-2 text-[length:var(--text-admin-sm)]"
                    >
                      <span>
                        {p.nomFichier} · {Math.max(1, Math.round(p.tailleOctets / 1024))} Ko
                      </span>
                      <button
                        type="button"
                        className="admin-button-ghost"
                        disabled={enCours}
                        onClick={() => retirer(p.id)}
                      >
                        Retirer
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <input
                type="file"
                multiple
                disabled={enCours}
                accept=".pdf,.docx,.xlsx,.pptx,.txt,.csv,.png,.jpg,.jpeg"
                aria-label="Ajouter un fichier depuis cet ordinateur"
                onChange={(e) => {
                  ajouterFichiers(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            {erreur ? (
              <p role="alert" className="text-[color:var(--color-admin-danger)]">
                {erreur}
              </p>
            ) : null}

            {apercu ? (
              <section aria-label="Aperçu exact" className="flex flex-col gap-3">
                {apercu.avertissement ? (
                  <p
                    role="note"
                    className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-warning)] p-3 text-[length:var(--text-admin-sm)]"
                  >
                    {apercu.avertissement}
                  </p>
                ) : null}
                {apercu.blocage ? (
                  <p role="alert" className="text-[color:var(--color-admin-danger)]">
                    {apercu.blocage}
                  </p>
                ) : null}
                <p className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                  Voici l&apos;e-mail exact qui partira.
                </p>
                <LecteurEmail
                  html={apercu.html}
                  objet={apercu.objet}
                  a={choisi?.email}
                  piecesJointes={apercu.pieces.map((p) => p.nomFichier)}
                  titre="Aperçu exact de l'e-mail"
                />
              </section>
            ) : null}

            <div className="flex justify-end gap-3">
              {apercu ? (
                <>
                  <button
                    type="button"
                    className="admin-button-secondary"
                    disabled={enCours}
                    onClick={voirApercu}
                  >
                    Revoir l&apos;aperçu
                  </button>
                  <button
                    type="button"
                    className="admin-button"
                    disabled={enCours || apercu.blocage !== null}
                    onClick={envoyer}
                  >
                    {enCours ? "Envoi…" : "Envoyer"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="admin-button"
                  disabled={enCours || objet.trim().length < 2 || corps.trim().length < 2}
                  onClick={voirApercu}
                >
                  {enCours ? "Un instant…" : "Voir l'aperçu"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
