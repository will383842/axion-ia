"use client";
// use-client: édition de modèles d'e-mails (état local des brouillons, Server Actions)

// Console : modèles d'e-mails modifiables des apporteurs. Un modèle est une surcharge de l'objet
// et du texte ; « Revenir au modèle d'origine » supprime la surcharge. Aperçu EXACT sur une charge
// d'exemple (rien n'est envoyé). Aucune adresse n'est jamais saisie ici : {lien} place le bouton.

import { useState, useTransition } from "react";

import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import { AdminBadge, AdminButton, AdminCard } from "@/components/admin/ui";
import type { ApercuLecteur } from "@/lib/email/apercu-lecteur";
import {
  apercuModeleAction,
  enregistrerModeleAction,
  reinitialiserModeleAction,
} from "@/features/apporteurs-reseau/actions-modeles-emails";
import { appelSur } from "@/features/apporteurs-reseau/appel-sur";

export interface ModeleAffiche {
  gabarit: string;
  libelle: string;
  objetDefaut: string;
  texteDefaut: string;
  /** Modèle enregistré (null = défaut du code). */
  objet: string | null;
  texte: string | null;
  /** Variables admises pour cet e-mail, écrites `{nom}`. */
  variables: string[];
}

function Modele({ m }: { m: ModeleAffiche }) {
  const [enregistre, setEnregistre] = useState(m.objet !== null && m.texte !== null);
  const [objet, setObjet] = useState(m.objet ?? m.objetDefaut);
  const [texte, setTexte] = useState(m.texte ?? m.texteDefaut);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [apercu, setApercu] = useState<{ sujet: string; apercu: ApercuLecteur } | null>(null);
  const [enCours, demarrer] = useTransition();

  const voir = () =>
    demarrer(async () => {
      const r = await appelSur(() => apercuModeleAction({ gabarit: m.gabarit, objet, texte }));
      if (r.ok) {
        setApercu({ sujet: r.sujet, apercu: r.apercu });
        setRetour(null);
      } else setRetour({ ok: false, message: r.message });
    });
  const sauver = () =>
    demarrer(async () => {
      const r = await appelSur(() => enregistrerModeleAction({ gabarit: m.gabarit, objet, texte }));
      setRetour(r);
      if (r.ok) setEnregistre(true);
    });
  const revenir = () =>
    demarrer(async () => {
      const r = await appelSur(() => reinitialiserModeleAction({ gabarit: m.gabarit }));
      setRetour(r);
      if (r.ok) {
        setEnregistre(false);
        setObjet(m.objetDefaut);
        setTexte(m.texteDefaut);
        setApercu(null);
      }
    });

  return (
    <AdminCard as="section" aria-label={m.libelle}>
      <div className="flex flex-col gap-[var(--space-admin-3)]">
        <div className="flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
          <h2 className="text-[length:var(--text-admin-lg)] font-semibold">{m.libelle}</h2>
          {enregistre ? <AdminBadge tone="warning">Modèle modifié</AdminBadge> : null}
        </div>
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          <span className="text-[length:var(--text-admin-sm)]">Objet</span>
          <input
            className="admin-input"
            value={objet}
            maxLength={150}
            disabled={enCours}
            onChange={(e) => setObjet(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          <span className="text-[length:var(--text-admin-sm)]">
            Texte (une ligne vide sépare deux paragraphes ; variables : {m.variables.join(", ")}
            {m.variables.includes("{lien}") ? " — {lien} = le bouton, seul sur sa ligne" : ""})
          </span>
          <textarea
            className="admin-textarea min-h-[200px]"
            value={texte}
            maxLength={4000}
            disabled={enCours}
            onChange={(e) => setTexte(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-[var(--space-admin-2)]">
          <AdminButton
            type="button"
            variant="primary"
            disabled={enCours || objet.trim() === "" || texte.trim() === ""}
            onClick={sauver}
          >
            Enregistrer
          </AdminButton>
          <AdminButton type="button" variant="secondary" disabled={enCours} onClick={voir}>
            Voir l&apos;aperçu
          </AdminButton>
          <AdminButton
            type="button"
            variant="secondary"
            disabled={enCours || !enregistre}
            onClick={revenir}
          >
            Revenir au modèle d&apos;origine
          </AdminButton>
        </div>
        {m.gabarit === "apporteur-contrat-signe" ? (
          <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]">
            Ce texte part seulement aux contrats à la règle du rendez-vous.
          </p>
        ) : null}
        {retour ? (
          <p
            role={retour.ok ? "status" : "alert"}
            className={`admin-alert ${retour.ok ? "admin-alert-success" : "admin-alert-error"}`}
          >
            {retour.message}
          </p>
        ) : null}
        {apercu ? (
          <LecteurEmail apercu={apercu.apercu} titre={`Aperçu : ${apercu.sujet}`} liensInertes />
        ) : null}
      </div>
    </AdminCard>
  );
}

export function ModelesEmails({ modeles }: { modeles: ModeleAffiche[] }) {
  return (
    <div className="flex flex-col gap-[var(--space-admin-4)]">
      {modeles.map((m) => (
        <Modele key={m.gabarit} m={m} />
      ))}
    </div>
  );
}
