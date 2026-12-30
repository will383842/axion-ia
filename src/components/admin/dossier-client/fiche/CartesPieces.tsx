/**
 * Devis et factures en cartes (lot B7). Affichage seul : « Envoyer un rappel » est un LIEN vers la page
 * de la facture, où le rappel existe déjà ; rien n'est envoyé depuis la fiche.
 */

import Link from "next/link";
import { Bell } from "lucide-react";

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import { BadgeEmailDevis } from "@/components/admin/qualiopi/BadgeEmailDevis";
import { PastilleAContresigner } from "@/components/admin/qualiopi/PastilleAContresigner";
import { htEtTtc } from "./montants";
import {
  dateCourte,
  echeanceDepassee,
  estFactureOuverte,
  statutAffiche,
  encaisseCents,
  factureEteinteParAvoir,
  resteDuNetCents,
  resteReclamableCents,
  montantHt,
  montantTtc,
  montantTtcNonRenseigne,
  paiementPartiel,
  resteMelangeHtTtc,
  type FacturePourArgent,
} from "@/features/dossier-client/fiche/argent-de-la-fiche";

export type TonStatut = "neutral" | "info" | "success" | "warning" | "destructive";
export type CorrespondanceStatut = Record<string, { label: string; tone: TonStatut }>;

const carteCls =
  "rounded-[var(--radius-admin-md,8px)] border border-[color:var(--color-admin-border)] bg-white p-[var(--space-admin-4)]";
const lienNumeroCls =
  "inline-flex min-h-[44px] items-center font-mono text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-accent)] underline-offset-2 hover:underline";
const petitCls = "text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]";

function Statut({
  map,
  statut,
}: {
  map: CorrespondanceStatut;
  statut: string;
}): React.ReactElement {
  const e = map[statut];
  return (
    <AdminBadge tone={e?.tone ?? "neutral"} dot>
      {e?.label ?? statut.replace(/_/g, " ")}
    </AdminBadge>
  );
}

export function CartesDevis({
  devis,
  qBase,
  statuts,
  emailsEnAttente,
  piecesAContresigner,
}: {
  devis: ReadonlyArray<{
    id: string;
    numero: string;
    statut: string;
    montantTotalHtCents: number;
    createdAt: Date;
    documentGenereId?: string | null;
  }>;
  qBase: string;
  statuts: CorrespondanceStatut;
  /** Devis dont un e-mail d'envoi attend : badge « E-mail à valider » (lecture seule). */
  emailsEnAttente?: ReadonlySet<string>;
  /** Pièces de devis signées du client, pas de l'organisme : pastille « À contresigner ». */
  piecesAContresigner?: ReadonlySet<string>;
}): React.ReactElement {
  return (
    <ul className="grid grid-cols-1 gap-[var(--space-admin-3)] lg:grid-cols-2">
      {devis.map((d) => {
        const m = htEtTtc(d.montantTotalHtCents);
        return (
          <li key={d.id} className={carteCls}>
            <div className="flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
              <Link href={`${qBase}/devis/${d.id}`} className={lienNumeroCls}>
                {d.numero}
              </Link>
              <span className="inline-flex flex-wrap items-center gap-[var(--space-admin-2)]">
                <Statut map={statuts} statut={d.statut} />
                {piecesAContresigner ? (
                  <PastilleAContresigner devis={d} pieces={piecesAContresigner} />
                ) : null}
                <BadgeEmailDevis
                  statut={d.statut}
                  enAttente={emailsEnAttente?.has(d.id) ?? false}
                  href={`${qBase}/emails`}
                />
              </span>
            </div>
            <p className="mt-[var(--space-admin-2)] font-semibold tabular-nums">{m.ht}</p>
            <p className={`${petitCls} tabular-nums`}>{m.ttc}</p>
            <p className={petitCls}>Devis du {dateCourte(d.createdAt)}</p>
          </li>
        );
      })}
    </ul>
  );
}

type FactureCarte = FacturePourArgent & {
  id: string;
  numero: string;
  emiseAt: Date | null;
  createdAt: Date;
  echeanceAt: Date | null;
};

export function CartesFactures({
  factures,
  qBase,
  statuts,
}: {
  factures: readonly FactureCarte[];
  qBase: string;
  statuts: CorrespondanceStatut;
}): React.ReactElement {
  return (
    <ul className="grid grid-cols-1 gap-[var(--space-admin-3)] lg:grid-cols-2">
      {factures.map((f) => {
        const estAvoir = f.avoirDeId !== null;
        const ttcConnu = f.montantTtcCents !== null;
        const reste = resteDuNetCents(f);
        const aReclamer = !estAvoir && estFactureOuverte(f.statut) && resteReclamableCents(f) > 0;
        const partiel = aReclamer ? paiementPartiel(f) : null;
        const ouverteDue = aReclamer && reste > 0;
        // Le statut stocké reste « en_retard » ; l'affichage ne le réclame plus.
        const plusEnRetard = !estAvoir && f.statut === "en_retard" && !aReclamer;
        const tropPercu = !estAvoir && estFactureOuverte(f.statut) && reste < 0;
        const enRetardParDate = echeanceDepassee(f.echeanceAt, new Date());
        const statut = estAvoir ? f.statut : statutAffiche(f, new Date());
        const avant = f.echeanceAt
          ? `${enRetardParDate ? ", en retard depuis le" : " avant le"} ${dateCourte(f.echeanceAt)}`
          : "";
        // Sans TTC en base, le chiffre est reconstitué (HT + TVA) : on le signale à côté du montant.
        const somme = (c: number): string =>
          resteMelangeHtTtc(f) ? montantTtcNonRenseigne(c) : montantTtc(c);
        return (
          <li key={f.id} className={carteCls}>
            <div className="flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
              <span className="flex items-center gap-[var(--space-admin-2)]">
                <Link href={`${qBase}/facturation/${f.id}`} className={lienNumeroCls}>
                  {f.numero}
                </Link>
                {estAvoir ? <AdminBadge tone="outline">Avoir</AdminBadge> : null}
              </span>
              {plusEnRetard ? (
                factureEteinteParAvoir(f) ? (
                  <AdminBadge tone="neutral" dot>
                    Annulée par avoir
                  </AdminBadge>
                ) : (
                  <AdminBadge tone="neutral" dot>
                    Rien à réclamer
                  </AdminBadge>
                )
              ) : (
                <Statut map={statuts} statut={statut} />
              )}
            </div>
            <p className="mt-[var(--space-admin-2)] font-semibold tabular-nums">
              {montantHt(f.montantHtCents)}
            </p>
            <p className={`${petitCls} tabular-nums`}>
              {ttcConnu ? montantTtc(f.montantTtcCents as number) : "TTC non renseigné"}
            </p>
            <p className={petitCls}>
              {estAvoir ? "Avoir" : "Facture"} du {dateCourte(f.emiseAt ?? f.createdAt)}
            </p>
            {partiel ? (
              <p className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] tabular-nums">
                Payée en partie : {somme(partiel.recuCents)} reçus, {somme(partiel.resteCents)}{" "}
                restent à encaisser{avant}.
              </p>
            ) : ouverteDue && encaisseCents(f) === 0 ? (
              <p className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] tabular-nums">
                {somme(reste)} restent à encaisser{avant}.
              </p>
            ) : tropPercu ? (
              <p className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] tabular-nums">
                Trop-perçu : {somme(-reste)}.
              </p>
            ) : null}
            {ouverteDue && (partiel !== null || statut === "en_retard") ? (
              <div className="mt-[var(--space-admin-3)]">
                <AdminButton
                  href={`${qBase}/facturation/${f.id}`}
                  variant="secondary"
                  size="md"
                  icon={Bell}
                >
                  Envoyer un rappel
                </AdminButton>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
