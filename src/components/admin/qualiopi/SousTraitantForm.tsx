"use client";
// use-client: formulaire interactif (création sous-traitant + vérification data.gouv) + useTransition pour les server actions.

/**
 * SousTraitantForm — Formulaire de création d'un sous-traitant OF.
 * SousTraitantVerifButton — Bouton de marquage vérification data.gouv.fr.
 *
 * "use client" : interactivité locale + appel Server Actions.
 * Zéro appel DB côté client.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AdminBlocRepliable } from "@/components/admin/ui/AdminBlocRepliable";
import type {
  creerSousTraitantAction,
  verifierSousTraitantOfAction,
} from "@/server/actions/qualiopi/sous-traitants";
import type {
  genererContratSousTraitanceAction,
  genererProcedureSousTraitanceAction,
  remplacerProcedureSousTraitanceAction,
} from "@/server/actions/qualiopi/documents";

const inputCls =
  "w-full rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)] focus:outline-none focus:ring-2 focus:ring-[color:var(--color-admin-accent)]";
const labelCls =
  "block text-[length:var(--text-admin-xs)] font-medium uppercase tracking-wide text-[color:var(--color-admin-fg-muted)] mb-1";
const fieldCls = "flex flex-col gap-1";

// ─────────────────────────────────────────────────────────────────────────────
// Formulaire création
// ─────────────────────────────────────────────────────────────────────────────

export interface SousTraitantFormProps {
  creerAction: typeof creerSousTraitantAction;
}

export function SousTraitantForm({ creerAction }: SousTraitantFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [nom, setNom] = useState("");
  const [siret, setSiret] = useState("");
  const [nda, setNda] = useState("");
  const [objetPrestation, setObjetPrestation] = useState("");
  const [contratSigneAt, setContratSigneAt] = useState("");
  const [contactNom, setContactNom] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactFonction, setContactFonction] = useState("");
  const [actif, setActif] = useState(true);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const result = await creerAction({
        nom,
        ...(siret.trim() ? { siret } : {}),
        ...(nda.trim() ? { nda } : {}),
        objetPrestation,
        // ⚠️ Omis quand vides : le schéma refuse `""` sur `contactEmail`
        // (`.email()`), et écrire une chaîne vide en base ne serait pas
        // « pas de contact » — la résolution d'identité teste `null`.
        ...(contactNom.trim() !== "" ? { contactNom: contactNom.trim() } : {}),
        ...(contactEmail.trim() !== "" ? { contactEmail: contactEmail.trim() } : {}),
        ...(contactFonction.trim() !== "" ? { contactFonction: contactFonction.trim() } : {}),
        ...(contratSigneAt ? { contratSigneAt: new Date(contratSigneAt) } : {}),
        actif,
      });

      if ("error" in result) {
        setError(result.error);
      } else {
        setSuccessMsg("Sous-traitant enregistré.");
        setNom("");
        setSiret("");
        setNda("");
        setObjetPrestation("");
        setContratSigneAt("");
        setActif(true);
        router.refresh();
      }
    });
  }

  return (
    // Replié par défaut, comme Réclamations, Veille, Moyens et Appréciations :
    // le registre s'ouvre sur ce qui est ENREGISTRÉ — c'est ce que lit
    // l'auditeur —, pas sur un formulaire vide. Cf. AdminBlocRepliable.
    <AdminBlocRepliable titre="+ Nouveau sous-traitant">
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-[var(--space-admin-4)] sm:grid-cols-2">
          {/* Nom */}
          <div className={fieldCls}>
            <label htmlFor="soustraitantform-nom-de-lorganisme" className={labelCls}>
              Nom de l&apos;organisme
            </label>
            <input
              id="soustraitantform-nom-de-lorganisme"
              type="text"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              disabled={isPending}
              required
              maxLength={250}
              placeholder="Dénomination sociale"
              className={inputCls}
            />
          </div>

          {/* SIRET */}
          <div className={fieldCls}>
            <label htmlFor="soustraitantform-siret-facultatif" className={labelCls}>
              SIRET (facultatif)
            </label>
            {/* 17 : forme espacée d'un Kbis tolérée, normalisée à 14 côté serveur. */}
            <input
              id="soustraitantform-siret-facultatif"
              type="text"
              value={siret}
              onChange={(e) => setSiret(e.target.value)}
              disabled={isPending}
              inputMode="numeric"
              maxLength={17}
              placeholder="14 chiffres"
              className={inputCls}
            />
          </div>

          {/* NDA */}
          <div className={fieldCls}>
            <label htmlFor="soustraitantform-nda-facultatif" className={labelCls}>
              NDA (facultatif)
            </label>
            <input
              id="soustraitantform-nda-facultatif"
              type="text"
              value={nda}
              onChange={(e) => setNda(e.target.value)}
              disabled={isPending}
              maxLength={20}
              placeholder="Numéro de déclaration d'activité"
              className={inputCls}
            />
          </div>

          {/* ── Contact SIGNATAIRE ──

            Sans adresse, aucun lien de signature n'est émissible pour le
            contrat de sous-traitance — que l'indicateur 27 du RNQ exige signé.
            Le contrat reste signable sur papier, mais l'écran doit le dire ici,
            là où l'admin peut agir. */}
          <div className={fieldCls}>
            <label htmlFor="soustraitantform-nom-du-contact-signataire-facult" className={labelCls}>
              Nom du contact signataire (facultatif)
            </label>
            <input
              id="soustraitantform-nom-du-contact-signataire-facult"
              type="text"
              value={contactNom}
              onChange={(e) => setContactNom(e.target.value)}
              disabled={isPending}
              maxLength={200}
              placeholder="Personne physique qui signera le contrat"
              className={inputCls}
            />
          </div>

          <div className={fieldCls}>
            <label htmlFor="soustraitantform-e-mail-du-contact-signataire" className={labelCls}>
              E-mail du contact signataire
            </label>
            <input
              id="soustraitantform-e-mail-du-contact-signataire"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              disabled={isPending}
              maxLength={320}
              placeholder="adresse@prestataire.fr"
              className={inputCls}
            />
            <p className="mt-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
              Sans elle, le contrat de sous-traitance ne peut être signé qu&apos;au stylo : aucun
              lien de signature ne pourra être émis.
            </p>
          </div>

          <div className={fieldCls}>
            <label htmlFor="soustraitantform-fonction-du-contact-facultatif" className={labelCls}>
              Fonction du contact (facultatif)
            </label>
            <input
              id="soustraitantform-fonction-du-contact-facultatif"
              type="text"
              value={contactFonction}
              onChange={(e) => setContactFonction(e.target.value)}
              disabled={isPending}
              maxLength={200}
              placeholder="Gérant, dirigeant…"
              className={inputCls}
            />
            <p className="mt-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
              Figée comme qualité du signataire — c&apos;est elle qui atteste le pouvoir
              d&apos;engager la structure.
            </p>
          </div>

          {/* Date signature contrat */}
          <div className={fieldCls}>
            <label htmlFor="soustraitantform-contrat-signe-le-facultatif" className={labelCls}>
              Contrat signé le (facultatif)
            </label>
            <input
              id="soustraitantform-contrat-signe-le-facultatif"
              type="date"
              value={contratSigneAt}
              onChange={(e) => setContratSigneAt(e.target.value)}
              disabled={isPending}
              className={inputCls}
            />
          </div>
        </div>

        {/* Objet prestation */}
        <div className={`mt-[var(--space-admin-4)] ${fieldCls}`}>
          <label htmlFor="soustraitantform-objet-de-la-prestation-sous-trai" className={labelCls}>
            Objet de la prestation sous-traitée
          </label>
          <textarea
            id="soustraitantform-objet-de-la-prestation-sous-trai"
            value={objetPrestation}
            onChange={(e) => setObjetPrestation(e.target.value)}
            disabled={isPending}
            required
            rows={3}
            placeholder="Décrire la partie des formations sous-traitée…"
            className={inputCls}
          />
        </div>

        {/* Actif */}
        <div className="mt-[var(--space-admin-4)] flex items-center gap-[var(--space-admin-2)]">
          <input
            type="checkbox"
            id="sous-traitant-actif"
            checked={actif}
            onChange={(e) => setActif(e.target.checked)}
            disabled={isPending}
            className="h-4 w-4 accent-[color:var(--color-admin-accent)]"
          />
          <label
            htmlFor="sous-traitant-actif"
            className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]"
          >
            Sous-traitant actif
          </label>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-error)]"
          >
            Erreur : {error}
          </p>
        )}
        {successMsg && (
          <p
            role="status"
            className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-success)]"
          >
            {successMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="admin-button mt-[var(--space-admin-4)]"
        >
          {isPending ? "Enregistrement…" : "Enregistrer le sous-traitant"}
        </button>
      </form>
    </AdminBlocRepliable>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Bouton vérification data.gouv
// ─────────────────────────────────────────────────────────────────────────────

export interface SousTraitantVerifButtonProps {
  sousTraitantId: string;
  verifierAction: typeof verifierSousTraitantOfAction;
}

export function SousTraitantVerifButton({
  sousTraitantId,
  verifierAction,
}: SousTraitantVerifButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function handleVerif() {
    setError(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const result = await verifierAction({ id: sousTraitantId });
      if ("error" in result) {
        setError(result.error);
      } else {
        setSuccessMsg(
          `Consultation attestée le ${result.data.verifieDataGouvAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}.`,
        );
        router.refresh();
      }
    });
  }

  return (
    <span className="inline-flex flex-col gap-1">
      {/* Libellé HONNÊTE : le système ne « vérifie » rien (aucun appel data.gouv.fr).
          Un administrateur ATTESTE avoir consulté la source — l'auteur est tracé
          dans ActivityLog. Ne jamais réintroduire « vérifié » ici : ce serait
          affirmer, dans une pièce d'audit, un contrôle qui n'a pas eu lieu. */}
      <button
        type="button"
        onClick={handleVerif}
        disabled={isPending}
        className="admin-button-secondary"
        title="Enregistre votre attestation de consultation de data.gouv.fr à la date du jour. Joignez une capture datée dans la fiche pour une preuve opposable."
      >
        {isPending ? "Enregistrement…" : "J'atteste avoir consulté data.gouv.fr"}
      </button>
      {error && (
        <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-error)]">
          {error}
        </span>
      )}
      {successMsg && (
        <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-success)]">
          {successMsg}
        </span>
      )}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Bouton génération contrat de sous-traitance (indicateur 27 — L.6316-3)
// ─────────────────────────────────────────────────────────────────────────────

export interface SousTraitantContratButtonProps {
  sousTraitantId: string;
  genererAction: typeof genererContratSousTraitanceAction;
}

export function SousTraitantContratButton({
  sousTraitantId,
  genererAction,
}: SousTraitantContratButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function handleGenerer() {
    setError(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const result = await genererAction({ sousTraitantId });
      if ("error" in result) {
        setError(result.error);
      } else {
        setSuccessMsg(`Contrat n° ${result.data.numero} généré.`);
        router.refresh();
      }
    });
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={handleGenerer}
        disabled={isPending}
        className="admin-button-secondary"
      >
        {isPending ? "Génération…" : "Générer le contrat de sous-traitance"}
      </button>
      {error && (
        <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-error)]">
          {error}
        </span>
      )}
      {successMsg && (
        <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-success)]">
          {successMsg}
        </span>
      )}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Génération de la PROCÉDURE de sous-traitance (indicateur 27)
// ─────────────────────────────────────────────────────────────────────────────

export interface ProcedureSousTraitanceButtonProps {
  genererAction: typeof genererProcedureSousTraitanceAction;
}

/**
 * 🔴 Ce bouton n'attend AUCUN sous-traitant, et c'est tout son intérêt.
 *
 * L'indicateur 27 exige une règle écrite AVANT le premier recours : un organisme
 * qui n'a encore aucun sous-traitant doit pouvoir produire ses dispositions. Le
 * rattacher à une ligne du registre l'aurait rendu inaccessible tant que le
 * registre est vide — c'est-à-dire exactement au moment où on en a besoin.
 */
export function ProcedureSousTraitanceButton({ genererAction }: ProcedureSousTraitanceButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function handleGenerer() {
    setError(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const result = await genererAction();
      if ("error" in result) {
        setError(result.error);
      } else {
        setSuccessMsg(`Procédure n° ${result.data.numero} générée et versée au registre.`);
        router.refresh();
      }
    });
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={handleGenerer}
        disabled={isPending}
        className="admin-button-secondary"
      >
        {isPending ? "Génération…" : "Générer la procédure de sous-traitance"}
      </button>
      {error && (
        <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-error)]">
          {error}
        </span>
      )}
      {successMsg && (
        <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-success)]">
          {successMsg}
        </span>
      )}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Remplacement de la procédure par la v2.0 (lot L14)
// ─────────────────────────────────────────────────────────────────────────────

export interface RemplacerProcedureSousTraitanceProps {
  remplacerAction: typeof remplacerProcedureSousTraitanceAction;
}

/**
 * Saisit les numéros des pièces (celle que la v2.0 remplace, et l'éventuelle
 * ancienne à annuler) et le motif. Tant que le texte de la v2.0 n'est pas
 * rédigé, l'action répond par un refus explicite : rien n'est créé ni annulé.
 */
export function RemplacerProcedureSousTraitance({
  remplacerAction,
}: RemplacerProcedureSousTraitanceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [numeroRemplacee, setNumeroRemplacee] = useState("");
  const [numeroAAnnuler, setNumeroAAnnuler] = useState("");
  const [motif, setMotif] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function handleRemplacer() {
    setError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const result = await remplacerAction({
        numeroRemplacee,
        ...(numeroAAnnuler.trim() !== "" ? { numeroAAnnuler } : {}),
        motif,
      });
      if ("error" in result) {
        setError(result.error);
      } else {
        setSuccessMsg(
          `Procédure v2.0 n° ${result.data.numero} versée ; elle remplace ${result.data.remplacee}.`,
        );
        router.refresh();
      }
    });
  }

  return (
    <details className="inline-block">
      <summary className="admin-button-secondary cursor-pointer">
        Remplacer par la procédure v2.0
      </summary>
      <div className="mt-2 flex flex-col gap-1">
        <input
          aria-label="N° de la procédure remplacée"
          placeholder="N° de la procédure remplacée"
          value={numeroRemplacee}
          onChange={(e) => setNumeroRemplacee(e.target.value)}
          disabled={isPending}
          className={inputCls}
        />
        <input
          aria-label="N° de l'ancienne procédure à annuler (facultatif)"
          placeholder="N° de l'ancienne procédure à annuler (facultatif)"
          value={numeroAAnnuler}
          onChange={(e) => setNumeroAAnnuler(e.target.value)}
          disabled={isPending}
          className={inputCls}
        />
        <input
          aria-label="Motif (10 caractères minimum)"
          placeholder="Motif (10 caractères minimum)"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          disabled={isPending}
          maxLength={500}
          className={inputCls}
        />
        <button
          type="button"
          onClick={handleRemplacer}
          disabled={isPending || numeroRemplacee.trim() === ""}
          className="admin-button-secondary"
        >
          {isPending ? "Remplacement…" : "Remplacer"}
        </button>
        {error && (
          <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-error)]">
            {error}
          </span>
        )}
        {successMsg && (
          <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-success)]">
            {successMsg}
          </span>
        )}
      </div>
    </details>
  );
}
