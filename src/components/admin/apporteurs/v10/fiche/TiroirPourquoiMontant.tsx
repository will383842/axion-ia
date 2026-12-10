/**
 * Console V10 — tiroir « Pourquoi ce montant ? » d'une commission (lot DS-24).
 * Composant SERVEUR, zéro JavaScript : un <details> natif. Texte 15 px (`--text-admin-md`),
 * cible de 44 px. N'affiche que le FIGÉ reçu en propriété ; ne calcule rien.
 */
import type { PourquoiMontantConsole } from "@/features/apporteurs-reseau/pourquoi-montant";
import { euros } from "@/features/apporteurs-reseau/regles";

import { TEXTES_POURQUOI_MONTANT as T } from "./textes-pourquoi-montant";

const jour = (d: Date): string =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

function Ligne({
  libelle,
  children,
}: {
  libelle: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="grid gap-x-[var(--space-admin-3)] gap-y-0.5 py-1.5 sm:grid-cols-[14rem_1fr]">
      <dt className="text-[color:var(--color-admin-fg-muted)]">{libelle}</dt>
      <dd className="min-w-0 break-words text-[color:var(--color-admin-fg-soft)]">{children}</dd>
    </div>
  );
}

export function TiroirPourquoiMontant({
  explication: e,
}: {
  explication: PourquoiMontantConsole;
}): React.ReactElement {
  const a = e.autofacture;
  return (
    <details className="w-full text-[length:var(--text-admin-md)]">
      <summary className="flex min-h-[44px] cursor-pointer items-center font-medium text-[color:var(--color-admin-accent)] focus-visible:ring-2 focus-visible:ring-[color:var(--color-admin-ring)] focus-visible:outline-none">
        {T.titre}
      </summary>
      <div className="mt-1 rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-white px-[var(--space-admin-3)] py-[var(--space-admin-2)]">
        <dl className="divide-y divide-[color:var(--color-admin-border)]">
          {e.commande ? <Ligne libelle={T.commande}>{e.commande}</Ligne> : null}
          <Ligne libelle={T.produit}>{e.produit}</Ligne>
          <Ligne libelle={T.prixHt}>{euros(e.prixHtCents)}</Ligne>
          {e.prixPublicHtCents !== null ? (
            <Ligne libelle={T.prixPublicHt}>{euros(e.prixPublicHtCents)}</Ligne>
          ) : null}
          <Ligne libelle={T.paiement}>
            {e.paiementIntegral.regle && e.paiementIntegral.le
              ? `${T.paiementRecu} le ${jour(e.paiementIntegral.le)}`
              : T.paiementNonRecu}
          </Ligne>
          <Ligne libelle={T.regle}>{e.regle.libelle}</Ligne>
          <Ligne libelle={T.version}>
            {e.regle.versionContrat ? `Version ${e.regle.versionContrat}` : T.versionAbsente}
          </Ligne>
          {e.taux ? <Ligne libelle={T.taux}>{e.taux}</Ligne> : null}
          <Ligne libelle={T.montant}>
            <strong>{e.montantCents !== null ? euros(e.montantCents) : T.montantAbsent}</strong>
          </Ligne>
          {e.motif ? <Ligne libelle={T.motif}>{e.motif}</Ligne> : null}
          <Ligne libelle={T.origine}>{e.origine}</Ligne>
          <Ligne libelle={T.autofacture}>
            {a.etat === "emise"
              ? `${a.numero ?? ""}${a.emiseLe ? `, ${T.autofactureEmise} ${jour(a.emiseLe)}` : ""}`
              : a.etat === "en_attente"
                ? `${T.autofactureAttente} ${a.attenteMotif ?? ""}`.trim()
                : T.autofacturePasEncore}
          </Ligne>
          {e.avoirNumero ? <Ligne libelle={T.avoir}>{e.avoirNumero}</Ligne> : null}
          <Ligne libelle={T.virement}>
            {e.virement
              ? `${T.virementFait} ${jour(e.virement.verseLe)}${e.virement.ibanFin4 ? `, ${T.compteFin} ${e.virement.ibanFin4}` : ""}`
              : T.virementPasFait}
          </Ligne>
        </dl>
        <p className="pt-1.5 text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          {T.note}
        </p>
      </div>
    </details>
  );
}
