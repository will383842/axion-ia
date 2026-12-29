"use client";
// use-client: édition de modèles d'e-mails (état local des brouillons, Server Actions)

// Console : modèles d'e-mails modifiables des apporteurs. Un modèle est une surcharge de l'objet
// et du texte ; « Revenir au modèle d'origine » supprime la surcharge. Aperçu EXACT sur une charge
// d'exemple (rien n'est envoyé). Aucune adresse n'est jamais saisie ici : {lien} place le bouton.

import {
  Ban,
  Building2,
  FileCheck2,
  Handshake,
  Mail,
  Pencil,
  PenLine,
  Phone,
  Send,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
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

/** Une icône par gabarit, dessin seulement. */
const ICONES: Readonly<Record<string, LucideIcon>> = {
  "apporteur-dossier-lien": Send,
  "apporteur-dossier-a-completer": PenLine,
  "apporteur-pieces-a-renvoyer": FileCheck2,
  "apporteur-dossier-refuse": X,
  "apporteur-contrat-signe": Handshake,
  "apporteur-presentation-recue": Building2,
  "apporteur-presentation-refusee": Ban,
  "entreprise-prise-de-contact-apporteur": Phone,
  "apporteur-kbis-a-deposer": Upload,
};

export interface ModeleAffiche {
  gabarit: string;
  libelle: string;
  objetDefaut: string;
  texteDefaut: string;
  /** Modèle enregistré (null = défaut du code). */
  objet: string | null;
  texte: string | null;
  /** Le texte d'origine a changé : la version enregistrée ne part plus. */
  aRelire?: boolean;
  /** Ce qu'il faut signaler sur la version enregistrée. */
  signalements?: string[];
  /** Variables admises pour cet e-mail, écrites `{nom}`. */
  variables: string[];
}

function Modele({ m, dessin }: { m: ModeleAffiche; dessin?: boolean }) {
  const [enregistre, setEnregistre] = useState(m.objet !== null && m.texte !== null);
  const [objet, setObjet] = useState(m.objet ?? m.objetDefaut);
  const [texte, setTexte] = useState(m.texte ?? m.texteDefaut);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [apercu, setApercu] = useState<{ sujet: string; apercu: ApercuLecteur } | null>(null);
  // Empreinte du texte montré par l'aperçu ; toute retouche l'efface.
  const [empreinte, setEmpreinte] = useState<string | null>(null);
  const [aRelire, setARelire] = useState(m.aRelire === true);
  const [signalements, setSignalements] = useState(m.signalements ?? []);
  const [enCours, demarrer] = useTransition();

  const voir = () =>
    demarrer(async () => {
      const r = await appelSur(() => apercuModeleAction({ gabarit: m.gabarit, objet, texte }));
      if (r.ok) {
        setApercu({ sujet: r.sujet, apercu: r.apercu });
        setEmpreinte(r.empreinte);
        setRetour(null);
      } else setRetour({ ok: false, message: r.message });
    });
  const sauver = () =>
    demarrer(async () => {
      const r = await appelSur(() =>
        enregistrerModeleAction({ gabarit: m.gabarit, objet, texte, empreinte: empreinte ?? "" }),
      );
      setRetour(r);
      if (r.ok) {
        setEnregistre(true);
        setARelire(false);
        setSignalements([]);
      }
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
        setEmpreinte(null);
        setARelire(false);
        setSignalements([]);
      }
    });

  const Icone = ICONES[m.gabarit] ?? Mail;
  const corps = (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      {dessin ? null : (
        <div className="flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
          <h2 className="text-[length:var(--text-admin-lg)] font-semibold">{m.libelle}</h2>
          {enregistre ? <AdminBadge tone="warning">Modèle modifié</AdminBadge> : null}
        </div>
      )}
      {aRelire ? (
        <div role="alert" className="admin-alert admin-alert-error">
          <p>
            À relire : le texte d&apos;origine a changé. Le texte d&apos;origine part à la place de
            votre version, gardée ci-dessous.
          </p>
          <details>
            <summary className="cursor-pointer">Lire le texte d&apos;origine</summary>
            <p>Objet : {m.objetDefaut}</p>
            <pre className="whitespace-pre-wrap">{m.texteDefaut}</pre>
          </details>
        </div>
      ) : null}
      {signalements.map((s) => (
        <p key={s} className="admin-alert admin-alert-error">
          {s}
        </p>
      ))}
      <label className="flex flex-col gap-[var(--space-admin-1)]">
        <span className="text-[length:var(--text-admin-sm)]">Objet</span>
        <input
          className="admin-input"
          value={objet}
          disabled={enCours}
          onChange={(e) => {
            setObjet(e.target.value);
            setEmpreinte(null);
          }}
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
          disabled={enCours}
          onChange={(e) => {
            setTexte(e.target.value);
            setEmpreinte(null);
          }}
        />
      </label>
      <div className="flex flex-wrap gap-[var(--space-admin-2)]">
        <AdminButton
          type="button"
          variant="primary"
          disabled={enCours || empreinte === null}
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
      {empreinte === null ? (
        <p className="text-[length:var(--text-admin-sm)]">
          Ouvrez l&apos;aperçu pour pouvoir enregistrer.
        </p>
      ) : null}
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
  );
  if (!dessin)
    return (
      <AdminCard as="section" aria-label={m.libelle}>
        {corps}
      </AdminCard>
    );
  return (
    <details
      className="carte group open:col-span-full"
      {...(aRelire || signalements.length > 0 ? { open: true } : {})}
    >
      <summary className="flex min-h-[84px] items-center gap-3 rounded-[var(--radius-admin-md)] px-4">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--cd-sable)]"
        >
          <Icone size={20} />
        </span>
        <span className="flex flex-1 flex-col items-start gap-1">
          <h2>{m.libelle}</h2>
          {aRelire ? <AdminBadge tone="destructive">À relire</AdminBadge> : null}
          {enregistre ? <AdminBadge tone="warning">Modèle modifié</AdminBadge> : null}
        </span>
        <Pencil size={18} aria-hidden="true" className="shrink-0" />
      </summary>
      <section aria-label={m.libelle} className="px-4 pb-4">
        {corps}
      </section>
    </details>
  );
}

export function ModelesEmails({
  modeles,
  dessin,
}: {
  modeles: ModeleAffiche[];
  /** Nouveau dessin : une carte par e-mail, l'éditeur s'ouvre au clic. */
  dessin?: boolean;
}) {
  return (
    <div
      className={
        dessin
          ? "grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3"
          : "flex flex-col gap-[var(--space-admin-4)]"
      }
    >
      {modeles.map((m) => (
        <Modele key={m.gabarit} m={m} {...(dessin ? { dessin } : {})} />
      ))}
    </div>
  );
}
