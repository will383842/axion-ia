"use client";
// use-client: choix de l'issue du dossier (état local, useTransition + Server Actions)

// Les trois issues d'un dossier signé : oui (contresigner), à compléter, non définitif.
// Toujours un aperçu de l'e-mail, puis une confirmation.

import dynamic from "next/dynamic";
import { useState, useTransition } from "react";

import {
  apercuDecisionAction,
  appliquerDecisionAction,
} from "@/features/apporteurs-reseau/actions-apporteurs";
import { appelSur } from "@/features/apporteurs-reseau/appel-sur";
import { LIBELLE_PIECE, type TypePiece } from "@/features/apporteurs-reseau/regles-dossier";
import type { Decision } from "@/features/apporteurs-reseau/verification";

import { casesAContresigner } from "@/features/apporteurs-reseau/cases-a-contresigner";
import { useSignalerReussite } from "./BlocDecision";
import { ApercuEmail, MessageRetour, type EmailApercu } from "./ApercuEmail";

// Même dépôt que l'onglet « Pièces » : chargé seulement au clic (aucun poids ajouté au départ).
const DeposerPieceAdmin = dynamic(
  () => import("./DeposerPieceAdmin").then((m) => ({ default: m.DeposerPieceAdmin })),
  { ssr: false },
);

const LIBELLE: Record<Decision, { bouton: string; envoyer: string }> = {
  contresigner: { bouton: "Oui, contresigner", envoyer: "Contresigner et envoyer le contrat" },
  a_completer: { bouton: "À compléter", envoyer: "Envoyer la demande de complément" },
  refuser: { bouton: "Non, définitif", envoyer: "Envoyer le refus" },
};

/** Case à cocher mise en évidence : encadrée, numérotée (le serveur revérifie). */
const CLASSE_CASE =
  "flex items-start gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border-2 border-[color:var(--color-admin-accent)] p-[var(--space-admin-2)] font-semibold";

export function DecisionDossier({
  apporteurId,
  peutJuger = true,
  piecesManquantes = [],
}: {
  apporteurId: string;
  /** Droit de décider (même garde que le serveur) : faux = aucun bouton de décision. */
  peutJuger?: boolean;
  /** Pièces obligatoires absentes (calculées côté serveur). Le serveur refuse de toute façon. */
  piecesManquantes?: readonly TypePiece[];
}) {
  const [aDeposer, setADeposer] = useState<TypePiece | null>(null);
  const onReussite = useSignalerReussite();
  const [note, setNote] = useState("");
  const [choix, setChoix] = useState<Decision | null>(null);
  const [email, setEmail] = useState<EmailApercu | null>(null);
  // Texte principal réécrit (null = texte d'origine) ; appliqué à l'aperçu ET à l'envoi.
  const [texte, setTexte] = useState<string | null>(null);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  // Contresignature (10/10) : nom absent du registre → alerte + case à cocher, jamais un blocage.
  const [alerteNom, setAlerteNom] = useState<string | null>(null);
  const [nomVerifie, setNomVerifie] = useState(false);
  // Registre muet et Kbis conforme (lot 39) : case « vérifié sur le Kbis », jamais cochée d'avance.
  const [kbisACocher, setKbisACocher] = useState<string | null>(null);
  const [kbisVerifie, setKbisVerifie] = useState(false);
  // Registre pas à jour, justificatif récent jugé Conforme : ligne de contexte (décision du 04/12).
  const [registrePasAJour, setRegistrePasAJour] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  // Cases à cocher à montrer (nom hors registre, Kbis) : numérotées 1 et 2 dans l'ordre d'affichage.
  const nbCases = casesAContresigner({ alerteNom, kbisACocher }).length;
  const fermer = () => {
    setEmail(null);
    setChoix(null);
    setTexte(null);
    setAlerteNom(null);
    setNomVerifie(false);
    setKbisACocher(null);
    setKbisVerifie(false);
    setRegistrePasAJour(null);
  };

  const preparer = (d: Decision) =>
    demarrer(async () => {
      setRetour(null);
      const r = await appelSur(() => apercuDecisionAction({ apporteurId, decision: d, note }));
      if (r.ok) {
        setChoix(d);
        setTexte(null);
        setEmail(r.email);
        setAlerteNom(r.alerteNom ?? null);
        setNomVerifie(false);
        setKbisACocher(r.kbisACocher ?? null);
        setKbisVerifie(false);
        setRegistrePasAJour(r.registrePasAJour ?? null);
      } else {
        setRetour(r);
      }
    });
  const actualiser = (t: string | null) =>
    demarrer(async () => {
      if (!choix) return;
      setRetour(null);
      const r = await appelSur(() =>
        apercuDecisionAction({ apporteurId, decision: choix, note, texte: t }),
      );
      if (r.ok) {
        setTexte(t);
        setEmail(r.email);
        setAlerteNom(r.alerteNom ?? null);
        setKbisACocher(r.kbisACocher ?? null);
        setRegistrePasAJour(r.registrePasAJour ?? null);
      } else {
        setRetour(r);
      }
    });
  const confirmer = () =>
    demarrer(async () => {
      if (!choix) return;
      const r = await appelSur(() =>
        appliquerDecisionAction({
          apporteurId,
          decision: choix,
          note,
          texte,
          nomVerifie,
          kbisVerifie,
        }),
      );
      // Refus compris : un autre administrateur a pu décider, et ce bloc disparaît alors avec le rechargement.
      onReussite(r.message, r.ok);
      // Et au bouton : le message du haut est loin de l'aperçu qu'on vient d'envoyer.
      if (r.ok) fermer();
      else setRetour(r);
    });

  if (!peutJuger) return null;
  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      <label className="flex flex-col gap-[var(--space-admin-1)]">
        <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Note pour l&apos;apporteur (facultative ; reprise dans l&apos;e-mail « à compléter » ou «
          non »)
        </span>
        <textarea
          className="admin-textarea min-h-[90px]"
          value={note}
          maxLength={2000}
          onChange={(e) => setNote(e.target.value)}
          disabled={enCours}
        />
      </label>
      {!email ? (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          « À compléter » passe le dossier en « à compléter » et envoie votre demande (pièces et
          note). Pour ne relancer que des pièces, utilisez « Demander les pièces ».
        </p>
      ) : null}
      {!email ? (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Au clic sur « {LIBELLE.contresigner.bouton} », l&apos;aperçu de l&apos;e-mail
          s&apos;ouvre. Selon le dossier, vous devrez cocher une ou deux cases de vérification (nom
          absent du registre, Kbis) avant de pouvoir envoyer.
        </p>
      ) : null}
      {!email ? (
        <div className="flex flex-wrap gap-[var(--space-admin-2)]">
          <button
            type="button"
            className="admin-button"
            disabled={enCours || piecesManquantes.length > 0}
            aria-describedby={piecesManquantes.length > 0 ? "pieces-manquantes" : undefined}
            onClick={() => preparer("contresigner")}
          >
            {LIBELLE.contresigner.bouton}
          </button>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours}
            onClick={() => preparer("a_completer")}
          >
            {LIBELLE.a_completer.bouton}
          </button>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours}
            onClick={() => preparer("refuser")}
          >
            {LIBELLE.refuser.bouton}
          </button>
        </div>
      ) : (
        <>
          {choix === "contresigner" ? (
            <p className="font-semibold text-[color:var(--color-admin-fg)]">
              {nbCases > 0
                ? `Pour contresigner : cochez ${nbCases > 1 ? "les deux cases" : "la case"} ci-dessous, puis cliquez sur « ${LIBELLE.contresigner.envoyer} ».`
                : `Pour contresigner : cliquez sur « ${LIBELLE.contresigner.envoyer} ».`}
            </p>
          ) : null}
          <ApercuEmail
            email={email}
            libelleEnvoyer={choix ? LIBELLE[choix].envoyer : "Envoyer"}
            occupe={enCours}
            onEnvoyer={confirmer}
            texte={texte}
            onActualiserTexte={actualiser}
            onAnnuler={fermer}
            envoiBloque={
              choix === "contresigner" &&
              ((alerteNom !== null && !nomVerifie) || (kbisACocher !== null && !kbisVerifie))
            }
            aideEnvoiBloque={
              nbCases > 1 ? "Cochez les deux cases ci-dessus." : "Cochez la case ci-dessus."
            }
            avantLecteur={
              choix === "contresigner" && (alerteNom || kbisACocher || registrePasAJour) ? (
                <div
                  role="alert"
                  className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-danger-border)] bg-[color:var(--color-admin-danger-bg)] p-[var(--space-admin-3)] text-[color:var(--color-admin-danger-fg)]"
                >
                  {registrePasAJour ? <p className="font-semibold">{registrePasAJour}</p> : null}
                  {alerteNom ? (
                    <>
                      <p className="font-semibold">⚠️ {alerteNom}</p>
                      <label className={CLASSE_CASE}>
                        <b aria-hidden="true">1.</b>
                        <input
                          type="checkbox"
                          checked={nomVerifie}
                          onChange={(e) => setNomVerifie(e.target.checked)}
                          disabled={enCours}
                        />
                        <span>
                          J&apos;ai vérifié : cette personne a bien le droit d&apos;engager cette
                          entreprise
                        </span>
                      </label>
                    </>
                  ) : null}
                  {kbisACocher ? (
                    <>
                      <p className="font-semibold">
                        ⚠️ Le registre public ne confirme pas ce SIREN : seul le Kbis déposé, jugé
                        conforme, permet de contresigner.
                      </p>
                      <label className={CLASSE_CASE}>
                        <b aria-hidden="true">{alerteNom ? 2 : 1}.</b>
                        <input
                          type="checkbox"
                          checked={kbisVerifie}
                          onChange={(e) => setKbisVerifie(e.target.checked)}
                          disabled={enCours}
                        />
                        <span>{kbisACocher}</span>
                      </label>
                    </>
                  ) : null}
                </div>
              ) : null
            }
          />
        </>
      )}
      {!email && piecesManquantes.length > 0 ? (
        <div
          id="pieces-manquantes"
          role="status"
          className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-danger-border)] bg-[color:var(--color-admin-danger-bg)] p-[var(--space-admin-3)] text-[color:var(--color-admin-danger-fg)]"
        >
          <p className="font-semibold">
            Contresigner est impossible : il manque{" "}
            {piecesManquantes.length > 1 ? "des pièces" : "une pièce"} obligatoire
            {piecesManquantes.length > 1 ? "s" : ""}. Une pièce déposée doit encore être marquée
            conforme.
          </p>
          <ul className="flex flex-col gap-[var(--space-admin-2)]">
            {piecesManquantes.map((t) => (
              <li key={t} className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                <span>{LIBELLE_PIECE[t]}</span>
                <button
                  type="button"
                  className="admin-button-secondary"
                  onClick={() => setADeposer(aDeposer === t ? null : t)}
                >
                  Ajouter cette pièce
                </button>
              </li>
            ))}
          </ul>
          {aDeposer && piecesManquantes.includes(aDeposer) ? (
            <DeposerPieceAdmin
              key={aDeposer}
              apporteurId={apporteurId}
              cible={{ type: aDeposer }}
              typeFige={aDeposer}
            />
          ) : null}
        </div>
      ) : null}
      <MessageRetour retour={retour} />
    </div>
  );
}
