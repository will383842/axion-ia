"use client";
// use-client: état local (lien émis, erreurs) + appels Server Actions.

/**
 * Panneau de signature d'une PIÈCE contractuelle, dans la console.
 *
 * 🔴 Sans cet écran, `emettreLienSignatureAction` et `contresignerPieceAction`
 * n'étaient appelables par personne — les cinq circuits contractuels seraient
 * restés exactement là où ils étaient : du code de signature écrit, testé, et
 * inatteignable. C'est le défaut que ce chantier a déjà trouvé trois fois.
 *
 * ## Ce qu'il montre, et ce qu'il refuse de montrer
 *
 * · Les signatures RÉELLEMENT apposées, avec identité figée, horodatage et
 *   empreinte ENTIÈRE — jamais un simple « signé ».
 * · Un bouton d'émission par partie qui n'a pas encore signé, SAUF `axionia`
 *   qui signe authentifiée depuis ici même.
 * · Le lien émis n'est affiché QU'UNE FOIS, sans être stocké : seul son hash
 *   l'est. Un lien vaut signature.
 *
 * ⚠️ Le lien n'est pas rendu cliquable. C'est le jeton PERSONNEL du signataire :
 * un admin qui l'ouvre pourrait signer à sa place, et le faisceau de preuve
 * enregistrerait l'adresse IP de l'organisme sous la signature d'un tiers. On
 * copie, on ne clique pas.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MentionAvantSignature } from "@/components/admin/qualiopi/MentionAvantSignature";
import { SignaturePad } from "@/components/portail/SignaturePad";
// ⚠️ Import de TYPE uniquement : effacé au build, aucun code serveur ne part
// dans le bundle client. `components/admin/qualiopi/` est une zone autorisée du
// cloisonnement, donc ce n'est pas une fuite.
import type { PartieSignataire } from "@/server/qualiopi/documents/signature/document-signature-hash";
import type { MentionASigner } from "@/server/qualiopi/documents/signature/mention-contresignature";
import { TriangleAlert } from "lucide-react";
import { nomPartie, complementPartie } from "@/server/qualiopi/documents/signature/parties-labels";

export interface SignatureApposeeVue {
  id: string;
  partie: PartieSignataire;
  signataireNom: string;
  signataireQualite: string | null;
  signeAtLisible: string;
  empreinte: string;
  methode: string;
}

export interface PieceSignaturePanelProps {
  documentGenereId: string;
  numero: string;
  /** Type de la pièce : sur un devis, notre partie se nomme « Axion-IA.com ». */
  pieceType: string;
  pieceLibelle: string;
  /** Parties requises, DANS L'ORDRE du SSOT. */
  parties: readonly PartieSignataire[];
  signatures: readonly SignatureApposeeVue[];
  emettreAction: (input: {
    documentGenereId: string;
    partie: PartieSignataire;
  }) => Promise<
    { data: { url: string; expiresAt: Date; reemission: boolean } } | { error: string }
  >;
  /** Mention scellée par la signature de l'organisme ; `null` si la pièce ne l'appelle pas. */
  mentionOrganisme: MentionASigner | null;
  contresignerAction: (input: {
    documentGenereId: string;
    methode: "trace" | "confirmation_accessible";
    imageDataUrl?: string;
    mentionVersionAffichee?: string;
  }) => Promise<
    | { ok: true; signatureId: string; statutSignature: string; activationRefusee?: string }
    | { ok: false; message: string }
  >;
  /**
   * Émet le lien ET l'envoie au signataire, à l'adresse de sa fiche.
   *
   * 🔴 Sans ce chemin, l'admin copiait l'URL brute et la collait à la main dans
   * sa messagerie, à chaque pièce. Le lien n'est PAS retourné ici : il part par
   * e-mail, l'écran n'a donc aucune raison de l'afficher — et une URL qu'on ne
   * montre pas est une URL qu'on ne risque pas de coller au mauvais endroit.
   */
  envoyerParEmailAction: (input: {
    documentGenereId: string;
    partie: PartieSignataire;
  }) => Promise<
    | { data: { destinataire: string; garePourValidation: boolean; reemission: boolean } }
    | { error: string }
  >;
  /**
   * 🔴 `D3-3-06` (2026-08-21) — CETTE ACTION N'ÉTAIT APPELÉE DE NULLE PART.
   *
   * `revoquerLiensSignatureAction` était écrite, gardée, et nommait elle-même
   * ses cas d'usage : « erreur de destinataire, pièce retirée, demande RGPD ».
   * Aucun écran ne l'offrait. Un lien de signature parti à la mauvaise adresse
   * restait donc VIVANT jusqu'à son expiration, et il n'existait aucun moyen de
   * le couper — pas même sur demande d'effacement.
   *
   * ⚠️ Réémettre ne suffit pas : l'émission révoque le lien de la MÊME partie,
   * pas celui envoyé par erreur à quelqu'un d'autre.
   */
  revoquerLiensAction: (input: {
    documentGenereId: string;
    partie?: PartieSignataire;
    motif: string;
  }) => Promise<{ data: { revoques: number } } | { error: string }>;
}

export function PieceSignaturePanel({
  documentGenereId,
  numero,
  pieceType,
  pieceLibelle,
  parties,
  signatures,
  emettreAction,
  mentionOrganisme: mention,
  contresignerAction,
  envoyerParEmailAction,
  revoquerLiensAction,
}: PieceSignaturePanelProps): React.ReactElement {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  // Étape 3 du C4 — contrat-cadre contresigné, espace du formateur NON ouvert : pourquoi.
  const [activationRefusee, setActivationRefusee] = useState<string | null>(null);
  const [lien, setLien] = useState<{ partie: string; url: string; reemission: boolean } | null>(
    null,
  );
  const [envoi, setEnvoi] = useState<{
    destinataire: string;
    garePourValidation: boolean;
    reemission: boolean;
  } | null>(null);
  const [contresigneOuvert, setContresigneOuvert] = useState(false);
  const [trace, setTrace] = useState<string | null>(null);
  const [modeAccessible, setModeAccessible] = useState(false);
  const [coupureOuverte, setCoupureOuverte] = useState(false);
  const [motifCoupure, setMotifCoupure] = useState("");
  const [coupureFaite, setCoupureFaite] = useState<number | null>(null);

  const signees = new Set(signatures.map((s) => s.partie));

  function emettre(partie: PartieSignataire) {
    setErreur(null);
    setLien(null);
    startTransition(async () => {
      const res = await emettreAction({ documentGenereId, partie });
      if ("error" in res) setErreur(res.error);
      else setLien({ partie, url: res.data.url, reemission: res.data.reemission });
    });
  }

  function envoyer(partie: PartieSignataire) {
    setErreur(null);
    setLien(null);
    setEnvoi(null);
    startTransition(async () => {
      const res = await envoyerParEmailAction({ documentGenereId, partie });
      if ("error" in res) setErreur(res.error);
      else setEnvoi(res.data);
    });
  }

  function contresigner() {
    setErreur(null);
    setActivationRefusee(null);
    startTransition(async () => {
      const res = await contresignerAction({
        documentGenereId,
        methode: modeAccessible ? "confirmation_accessible" : "trace",
        ...(modeAccessible || trace === null ? {} : { imageDataUrl: trace }),
        ...(mention === null ? {} : { mentionVersionAffichee: mention.version }),
      });
      if (res.ok) {
        setContresigneOuvert(false);
        if (res.activationRefusee) setActivationRefusee(res.activationRefusee);
        router.refresh();
      } else setErreur(res.message);
    });
  }

  const labelCls =
    "text-[length:var(--text-admin-xs)] uppercase tracking-wide text-[color:var(--color-admin-fg-muted)]";

  return (
    <div className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)]">
      <p className="text-[length:var(--text-admin-sm)] font-semibold">
        {`${pieceLibelle} ${numero}`}
      </p>

      {/* Signatures réellement apposées */}
      {signatures.length > 0 && (
        <ul className="mt-[var(--space-admin-3)] space-y-[var(--space-admin-2)]">
          {signatures.map((s) => (
            <li key={s.id} className="text-[length:var(--text-admin-sm)]">
              <span className={labelCls}>{nomPartie(s.partie, pieceType)}</span>
              <span className="block">
                {s.signataireNom}
                {s.signataireQualite !== null ? ` — ${s.signataireQualite}` : ""}
              </span>
              <span className="block text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                {`Signé le ${s.signeAtLisible}`}
                {s.methode === "confirmation_accessible"
                  ? " — confirmation nominative, sans tracé"
                  : ""}
              </span>
              {/* Empreinte ENTIÈRE : une empreinte tronquée ne se vérifie pas. */}
              <code className="block text-[length:var(--text-admin-xs)] break-all text-[color:var(--color-admin-fg-muted)]">
                {s.empreinte}
              </code>
            </li>
          ))}
        </ul>
      )}

      {/* Parties restant à signer */}
      <div className="mt-[var(--space-admin-3)] flex flex-wrap items-center gap-[var(--space-admin-3)]">
        {parties
          .filter((p) => !signees.has(p))
          .map((p) =>
            p === "axionia" ? (
              <button
                key={p}
                type="button"
                onClick={() => setContresigneOuvert(true)}
                disabled={enCours}
                className="rounded-[var(--radius-admin-sm)] bg-[color:var(--color-admin-fg)] px-[var(--space-admin-3)] py-[var(--space-admin-1)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-paper)] disabled:opacity-40"
              >
                Signer pour l&apos;organisme
              </button>
            ) : (
              // Deux voies pour la même émission. « Envoyer » est le chemin
              // normal — l'adresse vient de la fiche, le lien part sous un
              // bouton, l'URL n'est jamais montrée. « Copier le lien » reste
              // pour les cas où l'e-mail ne convient pas (client qui préfère
              // WhatsApp, adresse en cours de correction, remise en main
              // propre) : le retirer supprimerait un recours réel.
              <span key={p} className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                <button
                  type="button"
                  onClick={() => envoyer(p)}
                  disabled={enCours}
                  className="rounded-[var(--radius-admin-sm)] bg-[color:var(--color-admin-accent)] px-[var(--space-admin-3)] py-[var(--space-admin-1)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-paper)] disabled:opacity-40"
                >
                  {enCours ? "Envoi…" : `Envoyer ${complementPartie(p, pieceType)}`}
                </button>
                <button
                  type="button"
                  onClick={() => emettre(p)}
                  disabled={enCours}
                  className="rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-3)] py-[var(--space-admin-1)] text-[length:var(--text-admin-sm)] disabled:opacity-40"
                >
                  Copier le lien
                </button>
              </span>
            ),
          )}
        {parties.every((p) => signees.has(p)) && (
          <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]">
            Pièce intégralement signée.
          </span>
        )}
      </div>

      {/* L'exemplaire signé — sans lui, la preuve n'existait QU'en base : le
          document remis au signataire et vu par l'auditeur continuait d'afficher
          des cadres vides, alors que la signature était enregistrée et chaînée.

          ⚠️ Rendu à la volée. Ce n'est PAS la pièce du registre, dont
          l'empreinte est scellée et ne doit jamais être réécrite. */}
      {signatures.length > 0 && (
        <p className="mt-[var(--space-admin-3)]">
          <a
            href={`/api/qualiopi/pieces/${documentGenereId}/exemplaire-signe`}
            className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-accent)] underline underline-offset-4"
          >
            Ouvrir l&apos;exemplaire signé (PDF)
          </a>
          <span className="block text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
            La pièce d&apos;origine, scellée, reste inchangée.
          </span>
        </p>
      )}

      {/* Envoi par e-mail — on confirme À QUI, jamais le lien lui-même */}
      {envoi !== null && (
        <p
          role="status"
          className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-success)]"
        >
          {envoi.garePourValidation
            ? `Préparé pour ${envoi.destinataire} — à relire et approuver dans « E-mails à valider » avant départ.`
            : `Envoyé à ${envoi.destinataire}.`}
          {envoi.reemission && (
            <span className="block text-[color:var(--color-admin-fg-muted)]">
              <TriangleAlert
                size={14}
                aria-hidden="true"
                className="inline-block shrink-0 align-[-0.125em]"
              />{" "}
              Ce lien remplace le précédent, qui ne fonctionne plus.
            </span>
          )}
        </p>
      )}

      {/* Lien émis — affiché UNE fois, non cliquable */}
      {lien !== null && (
        <div className="mt-[var(--space-admin-3)] rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-3)]">
          <p
            className={labelCls}
          >{`Lien ${complementPartie(lien.partie, pieceType)} — à transmettre`}</p>
          <input
            aria-label="Lien de signature (lecture seule)"
            readOnly
            value={lien.url}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-[var(--space-admin-1)] w-full bg-transparent text-[length:var(--text-admin-xs)]"
          />
          <p className="mt-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
            {lien.reemission
              ? "Attention : ce lien REMPLACE le précédent, qui ne fonctionne plus. Il n'est affiché qu'une fois."
              : "Il n'est affiché qu'une fois : seule son empreinte est conservée."}
          </p>
        </div>
      )}

      {/* Contresignature de l'organisme */}
      {contresigneOuvert && (
        <div className="mt-[var(--space-admin-3)]">
          {!modeAccessible ? (
            <SignaturePad
              onChange={setTrace}
              disabled={enCours}
              label="Signature de l'organisme"
              onBasculerAccessible={() => {
                setModeAccessible(true);
                setTrace(null);
              }}
            />
          ) : (
            <p className="text-[length:var(--text-admin-sm)]">
              Signature sans tracé manuscrit. Elle sera mentionnée comme telle sur le document.
            </p>
          )}
          <MentionAvantSignature mention={mention} />
          <div className="mt-[var(--space-admin-2)] flex gap-[var(--space-admin-3)]">
            <button
              type="button"
              onClick={contresigner}
              disabled={enCours || (!modeAccessible && trace === null)}
              className="rounded-[var(--radius-admin-sm)] bg-[color:var(--color-admin-fg)] px-[var(--space-admin-3)] py-[var(--space-admin-1)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-paper)] disabled:opacity-40"
            >
              {enCours ? "Enregistrement…" : "Signer"}
            </button>
            <button
              type="button"
              onClick={() => setContresigneOuvert(false)}
              disabled={enCours}
              className="text-[length:var(--text-admin-sm)] underline underline-offset-4"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* ── Couper les liens en circulation ──────────────────────────────
          🔴 `D3-3-06` — ce bloc n'existait pas, et l'action non plus n'était
          appelée nulle part. Un lien envoyé à la mauvaise adresse ne pouvait
          pas être coupé.
          ⚠️ Il coupe TOUTES les parties. C'est le geste qu'appellent les trois
          cas d'usage réels (mauvais destinataire, pièce retirée, demande
          d'effacement) : couper une seule partie laisserait circuler les
          autres, ce qui est presque toujours l'inverse de l'intention. */}
      {coupureFaite !== null ? (
        <p role="status" className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]">
          {coupureFaite === 0
            ? "Aucun lien n'était en circulation pour cette pièce."
            : `${coupureFaite} lien${coupureFaite > 1 ? "s" : ""} coupé${coupureFaite > 1 ? "s" : ""}. Les signatures déjà apposées sont intactes : couper un lien n'efface aucune preuve.`}
        </p>
      ) : coupureOuverte ? (
        <div className="mt-[var(--space-admin-3)] space-y-[var(--space-admin-2)]">
          <label
            htmlFor={`motif-coupure-${documentGenereId}`}
            className="block text-[length:var(--text-admin-sm)]"
          >
            Motif — il est inscrit au registre et lu par l&apos;auditeur.
          </label>
          <input
            id={`motif-coupure-${documentGenereId}`}
            type="text"
            value={motifCoupure}
            onChange={(e) => setMotifCoupure(e.target.value)}
            maxLength={500}
            className="w-full rounded border border-[color:var(--color-admin-border)] px-2 py-1 text-[length:var(--text-admin-sm)]"
          />
          <div className="flex gap-[var(--space-admin-2)]">
            <button
              type="button"
              disabled={enCours || motifCoupure.trim() === ""}
              onClick={() => {
                setErreur(null);
                startTransition(() => {
                  void revoquerLiensAction({
                    documentGenereId,
                    motif: motifCoupure.trim(),
                  }).then((res) => {
                    if ("error" in res) {
                      setErreur(res.error);
                      return;
                    }
                    setCoupureFaite(res.data.revoques);
                    setCoupureOuverte(false);
                    router.refresh();
                  });
                });
              }}
              className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] disabled:opacity-50"
            >
              {enCours ? "Coupure…" : "Confirmer la coupure"}
            </button>
            <button
              type="button"
              onClick={() => setCoupureOuverte(false)}
              disabled={enCours}
              className="text-[length:var(--text-admin-sm)] underline underline-offset-4"
            >
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setCoupureOuverte(true)}
          className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] underline underline-offset-4"
        >
          Couper les liens en circulation
        </button>
      )}

      {erreur !== null && (
        <p
          role="alert"
          className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-error)]"
        >
          {erreur}
        </p>
      )}

      {activationRefusee !== null && (
        <p
          role="alert"
          className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-error)]"
        >
          {activationRefusee}
        </p>
      )}
    </div>
  );
}
