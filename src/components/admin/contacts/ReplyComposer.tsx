"use client";
// use-client: composeur modal interactif (états locaux, éditeur, aperçu, brouillon navigateur).
// L'éditeur est chargé à l'ouverture (`next/dynamic`) : il n'alourdit pas le reste de la console.

import { useEffect, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { JSONContent } from "@tiptap/react";
import {
  replyToSubmissionAction,
  retryFailedReplyAction,
  getReplyDeliveryStatusAction,
  apercuReponseAction,
} from "@/features/admin-submissions/reply-actions";
import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import { analyserCorps, corpsEstVide } from "@/lib/email/corps-reponse";
import { estIssueInconnue, PREFIXE_ISSUE_INCONNUE } from "@/lib/email/reponse-manuelle-etat";
import {
  ecrireBrouillon,
  effacerBrouillon,
  lireBrouillon,
  type BrouillonReponse,
} from "./brouillon-reponse";
import { MODELES_REPONSE, type ValeurModele } from "./modeles-reponse";
import { LIBELLES_REFUS_ENVOI } from "@/features/admin-submissions/libelles-renvoi";

const EditeurReponse = dynamic(() => import("./EditeurReponse"), {
  ssr: false,
  loading: () => (
    <p role="status" className="text-sm text-[color:var(--color-admin-fg-muted)]">
      Chargement de l&apos;éditeur…
    </p>
  ),
});

/** Machine d'états de l'envoi d'une réponse (feedback honnête à l'admin). */
type ReplyUiState =
  | { phase: "idle" }
  | { phase: "sending" }
  | { phase: "queued"; replyId: string; background?: boolean }
  | { phase: "sent" }
  | { phase: "failed"; replyId?: string; message: string };

/** Codes d'erreur bruts → messages FR lisibles. */
const REPLY_ERROR_LABELS: Record<string, string> = {
  // Refus du pré-vol (adresse morte, personne mise à l'écart, vérification) : mots partagés.
  adresse_en_rebond_dur: LIBELLES_REFUS_ENVOI["adresse_en_rebond_dur"] as string,
  personne_ecartee: LIBELLES_REFUS_ENVOI["personne_ecartee"] as string,
  submission_not_found: "Demande introuvable.",
  render_failed: "Erreur de génération de l'email.",
  db_failed: "Échec d'enregistrement en base.",
  enqueue_failed: "File d'envoi indisponible — réessayez dans un instant.",
  invalid_recipient: "Adresse du destinataire illisible (à vérifier avec l'admin).",
  unauthorized: "Session expirée — reconnectez-vous.",
  forbidden: "Droits insuffisants.",
  not_found: "Réponse introuvable.",
  not_retryable: "Cette réponse n'est pas rejouable.",
  corps_vide: "Le message est vide.",
  corps_invalide: "Le message contient une mise en forme que l'envoi ne sait pas rendre.",
};
function replyErrorLabel(code: string): string {
  return REPLY_ERROR_LABELS[code] ?? `Échec de l'envoi (${code}).`;
}

/**
 * Message de l'aperçu en échec. Un message refusé par le serveur (mise en forme, texte vide)
 * serait refusé de la même façon à l'envoi : on ne dit alors JAMAIS « l'envoi reste possible ».
 */
function messageApercuEnErreur(code: string | null): string {
  if (code === "corps_invalide" || code === "corps_vide") {
    return `${replyErrorLabel(code)} Corrigez le message avant d'envoyer.`;
  }
  return "Aperçu indisponible pour le moment. Vous pouvez réessayer en modifiant le message.";
}

const dateParis = (ms: number): string =>
  new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(ms));

/** Vrai si le document de l'éditeur contient du texte. */
function aDuTexte(doc: JSONContent | null): boolean {
  if (!doc) return false;
  const r = analyserCorps(doc);
  return r.ok ? !corpsEstVide(r.corps) : true;
}

const MESSAGE_PERTE_BROUILLON = "Fermer sans envoyer ? Le message en cours sera perdu.";

interface Props {
  readonly submissionId: string;
  readonly contactName: string;
  readonly contactEmail: string;
  /** Sujet initial suggéré (ex: "Re: <subject de la submission>"). */
  readonly defaultSubject?: string;
}

export function ReplyComposer({
  submissionId,
  contactName,
  contactEmail,
  defaultSubject,
}: Props): React.ReactElement {
  const router = useRouter();
  const sujetParDefaut = defaultSubject ?? "Re: votre demande Axion-IA";
  const [open, setOpen] = useState(false);
  const [template, setTemplate] = useState<ValeurModele>("default");
  const [subject, setSubject] = useState(sujetParDefaut);
  const [body, setBody] = useState<JSONContent | null>(null);
  /** Change à chaque remplacement du contenu depuis l'extérieur (modèle, brouillon repris). */
  const [versionEditeur, setVersionEditeur] = useState(0);
  const [internalNote, setInternalNote] = useState("");
  const [brouillonRepris, setBrouillonRepris] = useState<number | null>(null);
  // Résultat de l'aperçu, avec la saisie (`cle`) qu'il a servie : si la saisie a changé depuis,
  // l'aperçu affiché est « en préparation » (calculé au rendu, sans état à resynchroniser).
  const [apercuRendu, setApercuRendu] = useState<{
    cle: string;
    html: string | null;
    /** Code d'erreur du serveur quand l'aperçu a échoué (sinon `null`). */
    erreur: string | null;
  } | null>(null);
  const [, startTransition] = useTransition();
  const [state, setState] = useState<ReplyUiState>({ phase: "idle" });
  const dernierEnvoiAccepte = useRef(false);

  // Le vrai « Partie » vient du worker (envoi asynchrone). Tant qu'on est « queued », on
  // interroge le statut réel toutes les 2 s (max ~12 s) jusqu'à sent/delivered (succès) ou
  // failed/bounced (erreur). Au-delà → « en arrière-plan ».
  useEffect(() => {
    if (state.phase !== "queued" || state.background) return;
    const replyId = state.replyId;
    let attempts = 0;
    let cancelled = false;
    const timer = setInterval(async () => {
      attempts += 1;
      const st = await getReplyDeliveryStatusAction(replyId).catch(() => null);
      if (cancelled) return;
      if (st && (st.status === "sent" || st.status === "delivered")) {
        clearInterval(timer);
        setState({ phase: "sent" });
        router.refresh();
      } else if (st && (st.status === "failed" || st.status === "bounced")) {
        clearInterval(timer);
        setState({ phase: "failed", replyId, message: st.errorMsg ?? "L'envoi a échoué." });
        router.refresh();
      } else if (attempts >= 6) {
        clearInterval(timer);
        setState({ phase: "queued", replyId, background: true });
      }
    }, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [state, router]);

  // Brouillon : repris à l'ouverture, réécrit à chaque frappe tant que rien n'est parti.
  function ouvrir() {
    const b = lireBrouillon(submissionId);
    if (b && (aDuTexte(b.corps as JSONContent | null) || b.note.trim() !== "")) {
      setBody((b.corps as JSONContent | null) ?? null);
      setSubject(b.sujet || sujetParDefaut);
      setInternalNote(b.note);
      setTemplate((b.modele as ValeurModele) ?? "default");
      setBrouillonRepris(b.enregistreLe);
      setVersionEditeur((v) => v + 1);
    }
    setOpen(true);
  }

  useEffect(() => {
    if (!open || dernierEnvoiAccepte.current) return;
    if (state.phase !== "idle" && state.phase !== "failed") return;
    if (!aDuTexte(body) && internalNote.trim() === "") {
      effacerBrouillon(submissionId);
      return;
    }
    const b: BrouillonReponse = {
      corps: body,
      sujet: subject,
      note: internalNote,
      modele: template,
      enregistreLe: Date.now(),
    };
    ecrireBrouillon(submissionId, b);
  }, [open, body, subject, internalNote, template, state.phase, submissionId]);

  // Aperçu : le HTML est fabriqué par le serveur, avec la fonction même de l'envoi.
  const cleApercu = JSON.stringify([body, subject]);
  const apercuVide = !aDuTexte(body);
  useEffect(() => {
    if (!open || apercuVide) return;
    let annule = false;
    const minuterie = setTimeout(async () => {
      const r = await apercuReponseAction({ submissionId, subject, corps: body }).catch(() => null);
      if (annule) return;
      setApercuRendu({
        cle: cleApercu,
        html: r && r.ok ? r.html : null,
        erreur: r && !r.ok ? r.error : null,
      });
    }, 600);
    return () => {
      annule = true;
      clearTimeout(minuterie);
    };
  }, [open, apercuVide, cleApercu, body, subject, submissionId]);
  const apercu:
    | { etat: "vide" | "calcul" }
    | { etat: "erreur"; code: string | null }
    | { etat: "pret"; html: string } = apercuVide
    ? { etat: "vide" }
    : apercuRendu && apercuRendu.cle === cleApercu
      ? apercuRendu.html === null
        ? { etat: "erreur", code: apercuRendu.erreur }
        : { etat: "pret", html: apercuRendu.html }
      : { etat: "calcul" };

  const inputsDisabled =
    state.phase === "sending" || state.phase === "queued" || state.phase === "sent";

  function onTemplateChange(value: ValeurModele) {
    const modele = MODELES_REPONSE.find((x) => x.value === value);
    if (!modele) return;
    // Jamais d'écrasement silencieux d'un texte tapé.
    if (
      modele.corps &&
      aDuTexte(body) &&
      !window.confirm("Remplacer le texte déjà écrit par ce modèle ?")
    ) {
      return;
    }
    setTemplate(value);
    if (modele.corps) {
      setBody(modele.corps);
      setVersionEditeur((v) => v + 1);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!aDuTexte(body)) {
      setState({ phase: "failed", message: replyErrorLabel("corps_vide") });
      return;
    }
    setState({ phase: "sending" });
    startTransition(async () => {
      const r = await replyToSubmissionAction({
        submissionId,
        subject,
        corps: body,
        template,
        ...(internalNote ? { internalNote } : {}),
      });
      if (r.ok) {
        // Le brouillon n'est effacé qu'ici : jamais avant que le serveur ait accepté.
        dernierEnvoiAccepte.current = true;
        effacerBrouillon(submissionId);
        setState({ phase: "queued", replyId: r.replyId });
        router.refresh();
      } else {
        setState({
          phase: "failed",
          ...(r.replyId ? { replyId: r.replyId } : {}),
          message: replyErrorLabel(r.error),
        });
      }
    });
  }

  function onRetry(replyId: string) {
    setState({ phase: "sending" });
    startTransition(async () => {
      const r = await retryFailedReplyAction(replyId);
      if (r.ok) {
        setState({ phase: "queued", replyId });
        router.refresh();
      } else {
        setState({
          phase: "failed",
          replyId,
          message: replyErrorLabel(r.error ?? "enqueue_failed"),
        });
      }
    });
  }

  /** Fermeture demandée par l'utilisateur : confirme avant de perdre un brouillon. */
  function demanderFermeture() {
    const brouillonEnCours =
      (state.phase === "idle" || state.phase === "failed") &&
      (aDuTexte(body) || internalNote.trim() !== "");
    if (brouillonEnCours && !window.confirm(MESSAGE_PERTE_BROUILLON)) return;
    onClose();
  }

  function onClose() {
    // 🔴 Fermer VIDE le brouillon : la confirmation dit « le message sera perdu », et un
    // message envoyé ne doit pas réapparaître prérempli (il partirait une seconde fois). Les
    // seuls appels à `onClose` sont la fermeture confirmée et la fermeture après envoi.
    effacerBrouillon(submissionId);
    dernierEnvoiAccepte.current = false;
    setBody(null);
    setVersionEditeur((v) => v + 1);
    setInternalNote("");
    setSubject(sujetParDefaut);
    setTemplate("default");
    setBrouillonRepris(null);
    setState({ phase: "idle" });
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" onClick={ouvrir} className="admin-button">
        Répondre
      </button>
    );
  }

  const incertain = state.phase === "failed" && estIssueInconnue(state.message);
  // Le préfixe technique `[issue-inconnue]` sert à la détection, jamais à l'affichage.
  const messageAffiche =
    state.phase === "failed" ? state.message.replace(PREFIXE_ISSUE_INCONNUE, "") : "";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reply-composer-title"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-12 sm:items-center sm:pt-4"
    >
      <div className="bg-paper relative max-h-[calc(100dvh-4rem)] w-full max-w-4xl overflow-y-auto rounded-lg border border-[color:var(--color-admin-border-default)] p-6 shadow-2xl">
        <button
          type="button"
          onClick={demanderFermeture}
          disabled={state.phase === "sending"}
          aria-label="Fermer"
          className="absolute top-3 right-3 text-2xl leading-none text-[color:var(--color-admin-fg-muted)] hover:text-[color:var(--color-admin-fg-default)] disabled:opacity-40"
        >
          ×
        </button>
        <h2 id="reply-composer-title" className="admin-h2">
          Répondre à {contactName}
        </h2>
        <p className="mt-1 text-sm text-[color:var(--color-admin-fg-muted)]">{contactEmail}</p>

        {brouillonRepris !== null && (
          <p role="status" className="admin-alert admin-alert-info mt-3">
            Brouillon du {dateParis(brouillonRepris)} repris.
          </p>
        )}

        <form onSubmit={onSubmit} className="admin-form mt-4 space-y-4">
          <div className="admin-field">
            <label htmlFor="reply-template" className="admin-label">
              Modèle de réponse
            </label>
            <select
              id="reply-template"
              value={template}
              onChange={(e) => onTemplateChange(e.target.value as ValeurModele)}
              className="admin-input"
              disabled={inputsDisabled}
            >
              {MODELES_REPONSE.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="reply-subject" className="admin-label">
              Sujet
            </label>
            <input
              id="reply-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={500}
              required
              className="admin-input"
              disabled={inputsDisabled}
            />
          </div>

          <div className="admin-field">
            <span id="reply-body-label" className="admin-label">
              Message
            </span>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <EditeurReponse
                key={versionEditeur}
                id="reply-body"
                contenuInitial={body}
                onChange={setBody}
                disabled={inputsDisabled}
              />
              <div
                id="reply-body-preview"
                aria-label="Aperçu du message"
                className="rounded-lg border border-[color:var(--color-admin-border-default)] bg-[color:var(--color-admin-bg-subtle)] p-2 text-sm"
              >
                {apercu.etat === "pret" ? (
                  <LecteurEmail html={apercu.html} liensOuvrables titre="Aperçu du message" />
                ) : (
                  <p className="p-2 text-[color:var(--color-admin-fg-muted)] italic">
                    {apercu.etat === "calcul"
                      ? "Préparation de l'aperçu…"
                      : apercu.etat === "erreur"
                        ? messageApercuEnErreur(apercu.code)
                        : "L'aperçu apparaîtra ici : c'est l'e-mail tel que la personne le recevra."}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="reply-note" className="admin-label">
              Note interne <span className="text-xs">(privée, jamais envoyée)</span>
            </label>
            <textarea
              id="reply-note"
              value={internalNote}
              onChange={(e) => setInternalNote(e.target.value)}
              rows={2}
              maxLength={2000}
              className="admin-input admin-textarea"
              disabled={inputsDisabled}
            />
          </div>

          {state.phase === "queued" && (
            <p role="status" aria-live="polite" className="admin-alert admin-alert-info">
              {state.background
                ? "Réponse enregistrée. L'envoi se poursuit en arrière-plan — voir l'historique ci-dessous."
                : "En attente d'envoi : la réponse est enregistrée."}
            </p>
          )}
          {state.phase === "sent" && (
            <p role="status" aria-live="polite" className="admin-alert admin-alert-success">
              Partie : la réponse à {contactName} a été acceptée par notre service d&apos;envoi.
              Cela ne prouve pas encore qu&apos;elle est arrivée.
            </p>
          )}
          {state.phase === "failed" && (
            <p role="alert" className="admin-alert admin-alert-error">
              {incertain ? "Envoi incertain : à vérifier dans ZeptoMail avant de renvoyer. " : ""}
              {messageAffiche}
            </p>
          )}

          {/* Pied collant : sur un écran peu haut, « Envoyer » reste toujours visible. */}
          <div className="bg-paper sticky bottom-0 -mx-6 flex justify-end gap-2 border-t border-[color:var(--color-admin-border-default)] px-6 py-3">
            {state.phase === "queued" || state.phase === "sent" ? (
              <button type="button" onClick={onClose} className="admin-button">
                Fermer
              </button>
            ) : state.phase === "failed" ? (
              <>
                <button type="button" onClick={demanderFermeture} className="admin-button-ghost">
                  Fermer
                </button>
                {incertain ? null : state.replyId ? (
                  <button
                    type="button"
                    onClick={() => onRetry(state.replyId as string)}
                    className="admin-button"
                  >
                    Réessayer
                  </button>
                ) : (
                  <button type="submit" className="admin-button">
                    Renvoyer
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={demanderFermeture}
                  className="admin-button-ghost"
                  disabled={state.phase === "sending"}
                >
                  Annuler
                </button>
                <button type="submit" className="admin-button" disabled={state.phase === "sending"}>
                  {state.phase === "sending" ? "Envoi…" : "Envoyer"}
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
