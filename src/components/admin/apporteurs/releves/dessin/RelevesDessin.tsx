/**
 * Lot 6-H9 — « Relevés mensuels » au nouveau dessin. Mêmes lectures et mêmes chiffres que la page
 * actuelle : graphique et cartes lisent les montants déjà calculés, aucun n'est recalculé ici.
 */
import Link from "next/link";
import { FileText, Send } from "lucide-react";

import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { EtatVide } from "@/components/admin/ui/console/Etats";
import { Histogramme } from "@/components/admin/ui/console/Histogramme";
import { Ligne, ListeLignes } from "@/components/admin/ui/console/Listes";
import { Repli } from "@/components/admin/ui/console/Repli";
import type {
  LignePeriode,
  VueStatistiques,
} from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { CartesRelevesV10 } from "../../v10/argent/CartesRelevesV10";
import { deMois, eur, moisLisible } from "../format";
import { SerieDouzeMois } from "../SerieDouzeMois";

const majuscule = (s: string): string => s.charAt(0).toLocaleUpperCase("fr-FR") + s.slice(1);

/** Les mois montrés dans le petit graphique ; les douze restent dans le repli. */
const MOIS_DU_GRAPHIQUE = 6;

/** « 13 750 » : le montant écrit par `eur`, sans l'unité (dite dans le titre) ni les centimes nuls. */
const compact = (cents: number): string => eur(cents).replace(/(,00)? €$/, "");

const moisCourt = (periode: string): string =>
  new Date(`${periode}-15T12:00:00Z`).toLocaleDateString("fr-FR", {
    month: "short",
    timeZone: "UTC",
  });

/** Pastille de document et part envoyée : la couleur redit le mot de `etatPeriode`. */
function teinte(p: LignePeriode): string {
  if (p.echecs > 0) return "bg-[color:var(--cd-brique-doux)] text-[color:var(--cd-brique-fonce)]";
  if (p.prepares > 0) return "bg-[color:var(--cd-ambre-doux)]";
  if (p.envoyes > 0) return "bg-[color:var(--cd-vert-doux)] text-[color:var(--cd-vert)]";
  return "bg-[color:var(--cd-sable)]";
}

function etatPeriode(p: LignePeriode): React.ReactElement {
  if (p.echecs > 0)
    return (
      <AdminBadge plein tone="destructive">
        {p.echecs} échec{p.echecs > 1 ? "s" : ""}
      </AdminBadge>
    );
  if (p.prepares > 0)
    return (
      <AdminBadge plein tone="warning">
        À envoyer
      </AdminBadge>
    );
  if (p.envoyes > 0)
    return (
      <AdminBadge plein tone="success">
        Envoyés
      </AdminBadge>
    );
  return (
    <AdminBadge plein tone="neutral">
      Écartés
    </AdminBadge>
  );
}

export function RelevesDessin({
  base,
  vue,
  peutPreparer,
}: {
  /** `/fr/<adminPrefix>` */
  base: string;
  vue: VueStatistiques;
  peutPreparer: boolean;
}): React.ReactElement {
  const derniere = vue.cartes.periode;
  const ligne = vue.periodes.find((p) => p.periode === derniere);
  const serie = vue.serie.slice(-MOIS_DU_GRAPHIQUE);
  const lien = (periode: string) => `${base}/apporteurs/releves/${periode}`;
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link href={`${base}/apporteurs`} className="inline-flex min-h-[44px] items-center underline">
        ← Apporteurs
      </Link>
      <AdminPageHeader
        title="Relevés mensuels des apporteurs"
        titreSurPlusieursLignes
        description="Un relevé d'information par apporteur et par mois (ce n'est pas une facture). Écran de lecture : pour préparer ou envoyer, ouvrez une période."
      />
      {ligne && ligne.prepares > 0 ? (
        <Bandeau
          icone={Send}
          titre={`${majuscule(moisLisible(derniere))} : ${ligne.prepares} à envoyer`}
          geste={
            <Link href={lien(derniere)} className="admin-button max-sm:w-full!">
              Vérifier
            </Link>
          }
        />
      ) : null}
      {vue.periodes.length === 0 ? (
        <EtatVide
          icone={FileText}
          mot="Aucun relevé préparé pour l'instant."
          geste={
            <Link href={lien(derniere)} className="admin-button">
              {peutPreparer ? "Préparer" : "Ouvrir"} {moisLisible(derniere)}
            </Link>
          }
        />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Carte aria-label="Facturé HT par mois">
            <h2 className="mb-5">Facturé HT</h2>
            <Histogramme
              dit="Facturé HT par mois, en euros"
              hauteur={150}
              format={compact}
              points={serie.map((p) => ({
                libelle: moisCourt(p.periode),
                valeur: p.facturesHtCents,
              }))}
              courant={moisCourt(derniere)}
            />
          </Carte>
          <ListeLignes nom="Périodes">
            {vue.periodes.map((p) => {
              const total = p.prepares + p.envoyes + p.echecs;
              return (
                <Ligne
                  key={p.periode}
                  href={lien(p.periode)}
                  debut={
                    <span
                      aria-hidden="true"
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] ${teinte(p)}`}
                    >
                      <FileText size={20} />
                    </span>
                  }
                  titre={majuscule(moisLisible(p.periode))}
                  sous={
                    <>
                      {`Préparés : ${p.prepares} · Envoyés : ${p.envoyes} · Échecs : ${p.echecs} · Écartés : ${p.ecartes}`}
                      {total > 0 ? (
                        <span
                          aria-hidden="true"
                          className="mt-1 block h-3 max-w-[260px] overflow-hidden rounded-full bg-[color:var(--cd-trait)]"
                        >
                          <span
                            className="block h-full bg-[color:var(--cd-vert)]"
                            style={{ width: `${(100 * p.envoyes) / total}%` }}
                          />
                        </span>
                      ) : null}
                    </>
                  }
                  bout={etatPeriode(p)}
                />
              );
            })}
          </ListeLignes>
        </div>
      )}
      <Repli titre={`Chiffres ${deMois(derniere)}`}>
        <CartesRelevesV10 cartes={vue.cartes} />
      </Repli>
      <Repli titre="Évolution sur 12 mois">
        <div className="[&_summary]:flex [&_summary]:min-h-[44px] [&_summary]:items-center">
          <SerieDouzeMois points={vue.serie} />
        </div>
      </Repli>
    </div>
  );
}
