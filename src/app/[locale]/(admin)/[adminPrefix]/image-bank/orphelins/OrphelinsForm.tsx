"use client";
// use-client: formulaire à état (useActionState) pour l'essai et le retrait des orphelins

import { useActionState } from "react";

import { AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import {
  orphelinsEpinglesAction,
  type OrphelinsEpinglesEtat,
} from "@/server/actions/image-bank/orphelins-epingles.action";

export function OrphelinsForm({ retraitActif }: { retraitActif: boolean }): React.ReactElement {
  const [etat, action, enCours] = useActionState<OrphelinsEpinglesEtat, FormData>(
    orphelinsEpinglesAction,
    { ok: null },
  );
  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Orphelins des épingles"
        description="Images d'épingle désactivées depuis plus de 30 jours et dossiers du volume sans ligne. Rien n'est supprimé seul : lancez d'abord un essai."
      />
      <AdminCard>
        <form action={action} className="flex flex-col gap-3">
          <button type="submit" name="mode" value="essai" disabled={enCours}>
            Lancer un essai (ne supprime rien)
          </button>
          {retraitActif ? (
            <>
              <label>
                <input type="checkbox" name="confirmer" value="oui" /> Je confirme le retrait
                définitif des orphelins listés par l&apos;essai.
              </label>
              <button type="submit" name="mode" value="retirer" disabled={enCours}>
                Retirer les orphelins
              </button>
            </>
          ) : (
            <p>
              Le retrait réel est désactivé (interrupteur éteint) : seul l&apos;essai est possible.
            </p>
          )}
        </form>
        {etat.ok === false && <p role="alert">{etat.error}</p>}
        {etat.ok === true && (
          <div aria-live="polite">
            <p>
              {etat.rapport.essai ? "Essai : rien n'a été supprimé. " : "Retrait effectué. "}
              {etat.rapport.assets.length} image(s), {etat.rapport.dossiers.length} dossier(s)
              orphelin(s), {etat.rapport.ignores.length} ignoré(s).
            </p>
            {!etat.rapport.essai && (
              <p>
                Retirés : {etat.rapport.retires.assets} image(s), {etat.rapport.retires.lignes}{" "}
                ligne(s) d&apos;épingle, {etat.rapport.retires.dossiers} dossier(s).
              </p>
            )}
            <ul>
              {etat.rapport.ignores.map((i) => (
                <li key={i.cible}>
                  {i.cible} — {i.motif}
                </li>
              ))}
            </ul>
          </div>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
