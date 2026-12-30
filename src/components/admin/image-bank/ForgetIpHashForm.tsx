"use client";
// use-client: useFormStatus + useState (form interactif RGPD avec feedback live)

import { useState } from "react";
import { useFormStatus } from "react-dom";

import { forgetIpAction } from "@/server/actions/image-bank/forget-ip-hash.action";

interface UsageLogRow {
  id: string;
  action: string;
  imageId: string;
  createdAt: string; // ISO 8601 (sérialisable Server → Client)
}

interface DownloadLogRow {
  id: string;
  variant: string;
  imageId: string;
  downloadedAt: string;
}

interface Props {
  /** Adresse IP en clair déjà recherchée (query `?ip=…`) — jamais un hash :
   * correctif P0 audit UX 2026-08, un dirigeant ne peut pas produire un
   * SHA-256 mais peut coller l'IP qu'un demandeur lui a communiquée. */
  initialIp?: string;
  usageLogs: UsageLogRow[];
  downloadLogs: DownloadLogRow[];
}

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="admin-button-danger">
      {pending ? "Suppression…" : "Supprimer définitivement"}
    </button>
  );
}

/**
 * 🔴 LE REGISTRE RGPD PARLAIT MACHINE. Chaque trace se lisait
 * « 2026-08-01T09:14:22.481Z — view — image 3f2a91c0… » : horodatage ISO en
 * UTC et code d'action anglais, sur l'écran qu'on ouvre pour répondre à une
 * demande d'effacement. Rien n'y est technique du point de vue de la personne
 * concernée.
 */
const LIBELLE_ACTION: Record<string, string> = {
  view: "Consultation",
  download: "Téléchargement",
  embed: "Intégration sur un site",
  share: "Partage",
};

function dateFr(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return String(d);
  return date.toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function ForgetIpHashForm({ initialIp, usageLogs, downloadLogs }: Props) {
  // 🔴 BUG CORRIGÉ 2026-08-02 — la tonalité du message se décidait en
  // RENIFLANT le texte : `feedback.startsWith("✅")`. Or l'emoji avait déjà été
  // retiré du message de succès, si bien que la branche « succès » n'était
  // plus jamais prise : un effacement RGPD RÉUSSI s'affichait en rouge, avec
  // `role="alert"`, et se faisait annoncer comme une erreur à la synthèse
  // vocale. Le résultat de l'action portait pourtant déjà l'information.
  //
  // Leçon générale : ne jamais dériver un état d'affichage d'une sous-chaîne
  // d'un texte destiné à l'humain — ce texte change, le test reste.
  const [feedback, setFeedback] = useState<{ ton: "succes" | "erreur"; texte: string } | null>(
    null,
  );
  const totalLogs = usageLogs.length + downloadLogs.length;

  async function handleSubmit(formData: FormData): Promise<void> {
    const result = await forgetIpAction(formData);
    if (result.success) {
      setFeedback({
        ton: "succes",
        texte: `Effacement effectué — ${result.deleted.usageLogs} entrée${result.deleted.usageLogs > 1 ? "s" : ""} d'usage + ${result.deleted.downloadLogs} téléchargement${result.deleted.downloadLogs > 1 ? "s" : ""} supprimés. Recharge la page pour vérifier.`,
      });
    } else {
      setFeedback({ ton: "erreur", texte: `Erreur : ${result.error}` });
    }
  }

  return (
    <div className="space-y-6">
      <form method="get" className="flex gap-2">
        <input
          type="text"
          name="ip"
          defaultValue={initialIp ?? ""}
          placeholder="Adresse IP (ex. 203.0.113.42)"
          aria-label="Adresse IP à rechercher"
          className="admin-input flex-1"
          required
        />
        <button type="submit" className="admin-button-ghost">
          Rechercher
        </button>
      </form>

      {initialIp && (
        <section className="space-y-4">
          <h2 className="admin-h2">
            Résultats pour l&apos;IP <code className="font-mono text-sm">{initialIp}</code>
          </h2>
          <p className="admin-meta-small">
            {totalLogs} trace{totalLogs > 1 ? "s" : ""} trouvée{totalLogs > 1 ? "s" : ""} (
            {usageLogs.length} consultation{usageLogs.length > 1 ? "s" : ""} + {downloadLogs.length}{" "}
            téléchargement{downloadLogs.length > 1 ? "s" : ""}).
          </p>

          {usageLogs.length > 0 && (
            <div>
              <h3 className="admin-meta-strong">Consultations ({usageLogs.length})</h3>
              <ul className="mt-2 space-y-1 font-mono text-xs">
                {usageLogs.map((r) => (
                  <li key={r.id} className="admin-meta-small">
                    {dateFr(r.createdAt)} — {LIBELLE_ACTION[r.action] ?? r.action} — image{" "}
                    <span title={r.imageId}>{r.imageId.slice(0, 8)}…</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {downloadLogs.length > 0 && (
            <div>
              <h3 className="admin-meta-strong">Téléchargements ({downloadLogs.length})</h3>
              <ul className="mt-2 space-y-1 font-mono text-xs">
                {downloadLogs.map((r) => (
                  <li key={r.id} className="admin-meta-small">
                    {dateFr(r.downloadedAt)} — variante {r.variant} — image{" "}
                    <span title={r.imageId}>{r.imageId.slice(0, 8)}…</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {totalLogs > 0 && (
            <form
              action={handleSubmit}
              className="border-t border-[color:var(--color-admin-border)] pt-4"
            >
              <input type="hidden" name="ip" value={initialIp} />
              <p className="admin-meta-small mb-3">
                Cette action est <strong>irréversible</strong>. Elle répond à une demande de
                suppression (art. 17 RGPD) — une trace de la demande reste conservée (sans l&apos;IP
                en clair), voir « Détails techniques » ci-dessous.
              </p>
              <ConfirmButton />
            </form>
          )}

          {totalLogs === 0 && (
            <p className="admin-meta-small">
              Aucune trace trouvée pour cette IP. Rien à supprimer.
            </p>
          )}

          {feedback && (
            <p
              role={feedback.ton === "succes" ? "status" : "alert"}
              className={`admin-alert ${
                feedback.ton === "succes" ? "admin-alert-success" : "admin-alert-error"
              }`}
            >
              {feedback.texte}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
