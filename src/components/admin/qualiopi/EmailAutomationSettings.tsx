"use client";
// use-client: formulaire de réglage + suppression via useTransition + Server Actions.
/**
 * EmailAutomationSettings — règles d'envoi automatique (F60).
 *
 * 🔴 Vérification E2E 2026-07-26. `definirReglageEmailAction` et
 * `supprimerReglageEmailAction` existaient, testées, **sans aucune interface qui
 * les appelle** : l'écran affichait les règles en lecture seule. Le réglage
 * « en automatique par client ou en général », demandé explicitement, n'était
 * donc pas atteignable.
 *
 * Deux partis pris :
 *
 *   - **Passer un email en automatique se confirme.** Retenir un email de trop
 *     est réparable ; en laisser partir un qu'on voulait relire ne l'est pas.
 *     Le sens « validation » ne demande rien.
 *   - **Une règle se retire, elle ne s'inverse pas.** Supprimer fait retomber le
 *     périmètre sur la règle plus générale — c'est le comportement attendu, et
 *     il est plus lisible qu'un « mode = défaut » qui serait un troisième état.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { estEmailQualiopiAutomatique } from "@/server/email/outbox-policy";
import { TEMPLATES_AJOUTES, libelleEmailReglable } from "@/server/email/templates-reglables";
import { usePeutOuvrirPdf } from "@/components/admin/qualiopi/droits-pieces-emails";
import {
  PHRASE_REGLAGE_PIECE_PDF,
  reglageToucheUnPdfReserve,
} from "@/server/qualiopi/emails/outbox-piece-pdf";
import { useConfirmation } from "@/components/admin/ui/useConfirmation";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminBlocRepliable } from "@/components/admin/ui/AdminBlocRepliable";

type ActionResult<T> = { data: T } | { error: string };

export interface ReglageAffiche {
  id: string;
  scope: "global" | "client";
  clientNom: string | null;
  template: string | null;
  mode: "auto" | "validation";
}

export interface EmailAutomationSettingsProps {
  reglages: readonly ReglageAffiche[];
  clients: readonly { id: string; raisonSociale: string }[];
  /** Natures d'email réglables — tirées des noms de jobs réels. */
  templates: readonly string[];
  definirAction: (input: {
    scope: "global" | "client";
    clientId?: string | null;
    template?: string | null;
    mode: "auto" | "validation";
  }) => Promise<ActionResult<{ id: string }>>;
  supprimerAction: (input: { id: string }) => Promise<ActionResult<{ id: string }>>;
}

// Champs de 44 px, recopiés de l'assistant devis (pas d'import croisé entre composants).
const champ =
  "min-h-[44px] w-full rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border-strong)] bg-[color:var(--color-admin-paper)] px-3 text-[length:var(--text-admin-base)] focus-visible:ring-2 focus-visible:ring-[color:var(--color-admin-ring)] focus-visible:outline-none";
const label =
  "mb-[var(--space-admin-1)] block text-[length:var(--text-admin-xs)] font-medium text-[color:var(--color-admin-fg-muted)]";
const colonne =
  "px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-left text-[length:var(--text-admin-xs)] font-semibold text-[color:var(--color-admin-fg-muted)]";
const cellule =
  "px-[var(--space-admin-3)] py-[var(--space-admin-2)] align-middle text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]";

export function EmailAutomationSettings({
  reglages,
  clients,
  templates,
  definirAction,
  supprimerAction,
}: EmailAutomationSettingsProps) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);

  const [scope, setScope] = useState<"global" | "client">("global");
  const [clientId, setClientId] = useState<string>("");
  const [template, setTemplate] = useState<string>("");
  const [mode, setMode] = useState<"auto" | "validation">("validation");
  const { demander, dialogue } = useConfirmation();
  const peutOuvrirPdf = usePeutOuvrirPdf();
  // Les émetteurs des ajouts ne transmettent pas le client : une règle « client » serait sans effet.
  const proposes =
    scope === "client" ? templates.filter((t) => !TEMPLATES_AJOUTES.includes(t)) : templates;
  const saisieReservee =
    !peutOuvrirPdf && reglageToucheUnPdfReserve(template === "" ? null : template, mode === "auto");

  function enregistrer() {
    setErreur(null);
    if (scope === "client" && clientId === "") {
      setErreur("Choisissez le client concerné.");
      return;
    }
    if (mode === "auto") {
      const cible = scope === "global" ? "TOUS les clients" : "ce client";
      const nature =
        template === "" ? "toutes les natures d'email" : libelleEmailReglable(template);
      demander(
        {
          titre: `Passer ${nature} en envoi AUTOMATIQUE pour ${cible} ?`,
          // ⚠️ La conséquence, pas la question. C'est le seul réglage de la
          // console qui retire un humain de la boucle : le dire en toutes
          // lettres est ce qui distingue un choix d'un clic réflexe.
          description:
            "Ces e-mails partiront SANS passer par votre relecture. Un e-mail envoyé ne se rappelle pas.",
          destructif: true,
          libelleConfirmer: "Activer l'envoi automatique",
        },
        () => enregistrerVraiment(),
      );
      return;
    }
    // S5 (2026-08-26) — geler une nature RÉGLEMENTAIRE (convocation,
    // attestation…) reste permis : une règle qui la NOMME est souveraine
    // (`outbox-policy.ts`). Mais le geste doit être CONSCIENT : ces envois ne
    // partiront plus qu'après validation manuelle, et un oubli en corbeille
    // prive un stagiaire de sa convocation. Le même avertissement reste
    // affiché en bandeau sur la page tant que la règle est active.
    if (mode === "validation" && template !== "" && estEmailQualiopiAutomatique(template)) {
      demander(
        {
          titre: `Soumettre « ${libelleEmailReglable(template)} » à validation manuelle ?`,
          description:
            "Cette règle retient des envois réglementaires (convocations, attestations…) : ils partiront seulement après validation manuelle. Un envoi oublié en corbeille prive le stagiaire d'une pièce due.",
          destructif: true,
          libelleConfirmer: "Retenir ces envois pour relecture",
        },
        () => enregistrerVraiment(),
      );
      return;
    }
    enregistrerVraiment();
  }

  function enregistrerVraiment() {
    startTransition(async () => {
      const r = await definirAction({
        scope,
        clientId: scope === "client" ? clientId : null,
        template: template === "" ? null : template,
        mode,
      });
      if ("error" in r) {
        setErreur(r.error);
        return;
      }
      setClientId("");
      setTemplate("");
      router.refresh();
    });
  }

  function supprimer(id: string) {
    setErreur(null);
    startTransition(async () => {
      const r = await supprimerAction({ id });
      if ("error" in r) {
        setErreur(r.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-4)]">
      {dialogue}
      {reglages.length === 0 ? (
        <p
          role="status"
          className="m-0 text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]"
        >
          <span className="font-semibold text-[color:var(--color-admin-fg)]">
            Aucune règle personnalisée
          </span>{" "}
          <span>: le comportement par défaut s&apos;applique.</span>
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-collapse">
            <thead>
              <tr>
                <th scope="col" className={colonne}>
                  Portée
                </th>
                <th scope="col" className={colonne}>
                  Nature
                </th>
                <th scope="col" className={colonne}>
                  Mode
                </th>
                <th scope="col" className={colonne}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {reglages.map((r) => {
                const portee = r.scope === "global" ? "Tous les clients" : (r.clientNom ?? "—");
                const nature =
                  r.template === null ? "toutes natures d'email" : libelleEmailReglable(r.template);
                return (
                  <tr key={r.id} className="border-t border-[color:var(--color-admin-border)]">
                    <td className={cellule}>
                      <AdminBadge tone="neutral">{portee}</AdminBadge>
                    </td>
                    <td className={cellule}>{nature}</td>
                    <td className={cellule}>
                      <AdminBadge tone={r.mode === "auto" ? "success" : "warning"} plein>
                        {r.mode === "auto" ? "Envoi automatique" : "Relecture requise"}
                      </AdminBadge>
                    </td>
                    <td className={cellule}>
                      <button
                        type="button"
                        onClick={() => supprimer(r.id)}
                        disabled={
                          enCours ||
                          (!peutOuvrirPdf &&
                            reglageToucheUnPdfReserve(r.template, r.mode === "validation"))
                        }
                        aria-label={`Retirer la règle ${portee} · ${nature}`}
                        className="min-h-[44px] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] px-[var(--space-admin-4)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)] disabled:opacity-50"
                      >
                        Retirer
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!peutOuvrirPdf &&
            reglages.some((r) =>
              reglageToucheUnPdfReserve(r.template, r.mode === "validation"),
            ) && (
              <p className="m-0 mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                {PHRASE_REGLAGE_PIECE_PDF}
              </p>
            )}
        </div>
      )}

      {erreur !== null && (
        <p
          role="alert"
          className="m-0 text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-danger)]"
        >
          {erreur}
        </p>
      )}

      <AdminBlocRepliable titre="Ajouter une règle" ouvertParDefaut={reglages.length === 0}>
        <div className="mb-[var(--space-admin-4)] grid grid-cols-1 gap-[var(--space-admin-3)] sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="reglage-scope">
              Portée
            </label>
            <select
              id="reglage-scope"
              className={champ}
              value={scope}
              disabled={enCours}
              onChange={(e) => {
                const portee = e.target.value as "global" | "client";
                setScope(portee);
                if (portee === "client" && TEMPLATES_AJOUTES.includes(template)) setTemplate("");
              }}
            >
              <option value="global">Tous les clients</option>
              <option value="client">Un client précis</option>
            </select>
          </div>

          <div>
            <label className={label} htmlFor="reglage-client">
              Client
            </label>
            <select
              id="reglage-client"
              className={champ}
              value={clientId}
              disabled={enCours || scope === "global"}
              onChange={(e) => setClientId(e.target.value)}
            >
              <option value="">—</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.raisonSociale}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={label} htmlFor="reglage-template">
              Nature d&apos;email
            </label>
            <select
              id="reglage-template"
              className={champ}
              value={template}
              disabled={enCours}
              onChange={(e) => setTemplate(e.target.value)}
            >
              <option value="">Toutes</option>
              {proposes.map((t) => (
                <option key={t} value={t}>
                  {libelleEmailReglable(t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={label} htmlFor="reglage-mode">
              Mode
            </label>
            <select
              id="reglage-mode"
              className={champ}
              value={mode}
              disabled={enCours}
              onChange={(e) => setMode(e.target.value as "auto" | "validation")}
            >
              <option value="validation">Relecture requise</option>
              <option value="auto">Envoi automatique</option>
            </select>
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={enregistrer}
            disabled={enCours || saisieReservee}
            className="min-h-[44px] rounded-[var(--radius-admin-md)] bg-[color:var(--color-admin-accent)] px-[var(--space-admin-4)] text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-accent-fg)] disabled:opacity-50"
          >
            {enCours ? "Enregistrement…" : "Enregistrer la règle"}
          </button>
          {saisieReservee && (
            <p className="m-0 mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
              {PHRASE_REGLAGE_PIECE_PDF}
            </p>
          )}
        </div>
      </AdminBlocRepliable>
    </div>
  );
}
