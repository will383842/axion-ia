// Fiche apporteur : onglet « Fin de contrat » (sorti tel quel de `page.tsx`).
import Link from "next/link";

import { AdminCard } from "@/components/admin/ui";
import { BlocPageProvisoire } from "@/components/admin/apporteurs/fiche/BlocPageProvisoire";
import { RetraitDuReseau } from "@/components/admin/apporteurs/fiche/RetraitDuReseau";
import { etatSuppression, refusSuppression } from "@/features/apporteurs-reseau/retrait";
import { FinDeVie } from "@/components/admin/apporteurs/fiche/FinDeVieEtVigilance";
import { lireResiliationEnCours } from "@/features/apporteurs-reseau/resiliation";
import { jour, type Fiche } from "./communs";
import { FinDessin } from "@/components/admin/apporteurs/v10/fiche/dessin/FinDessin";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

// ───────────────────────── Onglet « Fin de contrat » (zone sensible) ─────────────────────────
export async function OngletFin({
  fiche,
  retireAt,
  nomComplet,
  messages,
  ficheHref,
  resiliationNotifiee,
  effacementHref = null,
}: {
  fiche: Fiche;
  retireAt: Date | null;
  nomComplet: string;
  messages: {
    retour?: string | undefined;
    erreur?: string | undefined;
    retrait?: string | undefined;
    retraitErreur?: string | undefined;
  };
  ficheHref: string;
  /** Lue une seule fois par la page (finEnCours) : non nulle seulement si le dossier est signé. */
  resiliationNotifiee: Awaited<ReturnType<typeof lireResiliationEnCours>>;
  /** Effacer à la demande de la personne ; `null` : réglage éteint ou droit absent. */
  effacementHref?: string | null;
}) {
  const { dossier: d } = fiche;
  // Retirer / supprimer (2026-10-07) : l'état se relit ici, les contrôles se refont au serveur.
  const etatSuppr = await etatSuppression(d.id);
  const refusSuppr = etatSuppr ? refusSuppression(etatSuppr) : "Dossier introuvable.";
  const { retour, erreur, retrait, retraitErreur } = messages;
  const versees = fiche.commissions
    .filter((c) => c.statut === "versee" && (c.montantCents ?? 0) > 0)
    .map((c) => ({
      id: c.id,
      libelle: `${c.verseeAt ? jour(c.verseeAt) : jour(c.creeAt)} · ${c.parrainage ? "Parrainage" : c.activite}`,
      montantCents: c.montantCents ?? 0,
    }));
  const finDeContrat = (
    <FinDeVie
      apporteurId={d.id}
      signe={d.statut === "signe"}
      resiliationNotifiee={resiliationNotifiee}
      retour={retour?.slice(0, 400)}
      erreur={erreur?.slice(0, 400)}
      versees={versees}
    />
  );
  const provisoire = d.statut === "signe" ? <BlocPageProvisoire apporteurId={d.id} /> : null;
  const place = (
    <>
      <RetraitDuReseau
        apporteurId={d.id}
        nomComplet={nomComplet}
        sousContrat={d.statut === "signe" || d.statut === "a_verifier"}
        retireLe={retireAt ? jour(retireAt) : null}
        effaceLe={etatSuppr?.effaceLe ? jour(etatSuppr.effaceLe) : null}
        refusSuppression={refusSuppr}
        // D2 : le lien « Résilier le contrat » ouvre l'onglet qui porte la résiliation.
        resiliationHref={d.statut === "signe" ? `${ficheHref}?onglet=fin#resiliation` : null}
        retour={
          retrait
            ? { ok: true, message: retrait.slice(0, 400) }
            : retraitErreur
              ? { ok: false, message: retraitErreur.slice(0, 400) }
              : null
        }
      />
      {effacementHref ? (
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-3)] font-semibold">Demande d&apos;effacement</h2>
          <p>
            La personne demande l&apos;effacement de ses données ?{" "}
            <Link href={effacementHref} className="underline">
              Voir ce qui serait effacé et gardé
            </Link>
          </p>
        </AdminCard>
      ) : null}
    </>
  );
  // Lot 6-H6 : nouveau dessin, mêmes blocs et mêmes formulaires ; éteint, l'ordre d'aujourd'hui.
  if (consoleDessinActif()) {
    return (
      <FinDessin
        nombreVersees={versees.length}
        signe={d.statut === "signe"}
        contratTermine={d.statut === "resilie"}
        effetNotifie={resiliationNotifiee?.effetLe ?? null}
        dernierJour={resiliationNotifiee?.dernierJourLe}
        effaceLe={etatSuppr?.effaceLe ? jour(etatSuppr.effaceLe) : null}
        refusSuppression={refusSuppr}
        finDeContrat={finDeContrat}
        place={
          <div className="flex flex-col gap-4">
            {provisoire}
            {place}
          </div>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      {finDeContrat}
      {provisoire}
      {place}
    </div>
  );
}
