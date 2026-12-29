/**
 * Lot 6-H9 — « Relevés mensuels » au nouveau dessin. Mêmes lectures et mêmes chiffres que la page
 * actuelle : les cartes et la série sont les composants existants, aucun montant n'est recalculé ici.
 */
import Link from "next/link";
import { FileText, Send } from "lucide-react";

import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { EtatVide } from "@/components/admin/ui/console/Etats";
import { Ligne, ListeLignes } from "@/components/admin/ui/console/Listes";
import { Repli } from "@/components/admin/ui/console/Repli";
import { Segments } from "@/components/admin/ui/console/Segments";
import type {
  LignePeriode,
  VueStatistiques,
} from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { CartesRelevesV10 } from "../../v10/argent/CartesRelevesV10";
import { deMois, moisLisible } from "../format";
import { SerieDouzeMois } from "../SerieDouzeMois";

const majuscule = (s: string): string => s.charAt(0).toLocaleUpperCase("fr-FR") + s.slice(1);

/** Au-delà, les cases de la jauge ne se lisent plus : le texte suffit. */
const CASES_MAX = 24;

function etatPeriode(p: LignePeriode): React.ReactElement {
  if (p.echecs > 0)
    return (
      <AdminBadge tone="destructive">
        {p.echecs} échec{p.echecs > 1 ? "s" : ""}
      </AdminBadge>
    );
  if (p.prepares > 0) return <AdminBadge tone="warning">À envoyer</AdminBadge>;
  if (p.envoyes > 0) return <AdminBadge tone="success">Envoyés</AdminBadge>;
  return <AdminBadge tone="neutral">Écartés</AdminBadge>;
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
            <Link href={lien(derniere)} className="admin-button">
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
        <ListeLignes nom="Périodes">
          {vue.periodes.map((p) => {
            const total = p.prepares + p.envoyes + p.echecs;
            return (
              <Ligne
                key={p.periode}
                href={lien(p.periode)}
                titre={majuscule(moisLisible(p.periode))}
                sous={
                  <>
                    {`Préparés : ${p.prepares} · Envoyés : ${p.envoyes} · Échecs : ${p.echecs} · Écartés : ${p.ecartes}`}
                    {total > 0 && total <= CASES_MAX ? (
                      <span className="mt-1 block max-w-[240px]">
                        <Segments
                          valeur={p.envoyes}
                          total={total}
                          dit={`Envoyés : ${p.envoyes} sur ${total}`}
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
      )}
      <Repli titre={`Chiffres ${deMois(derniere)}`} ouvert>
        <CartesRelevesV10 cartes={vue.cartes} />
      </Repli>
      <Carte
        aria-label="Évolution sur 12 mois"
        className="[&_summary]:flex [&_summary]:min-h-[44px] [&_summary]:items-center"
      >
        <h2 className="mb-[var(--space-admin-3)]">Évolution sur 12 mois</h2>
        <SerieDouzeMois points={vue.serie} />
      </Carte>
    </div>
  );
}
