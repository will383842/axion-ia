/**
 * Console V10, fiche apporteur : le haut de l'onglet « Activité » (écran C-04).
 *
 * La courbe des commissions versées sur douze mois, les chiffres de la personne, puis, seulement si
 * la page donne des étapes, « Bien démarrer » en lecture. Le contenu d'AUJOURD'HUI de l'onglet
 * (entreprises, affectations, commissions, relevés mensuels, page équipe) est passé en `children`
 * et rendu dessous TEL QUEL : aucun de ces blocs n'est copié ni modifié. Aucune prime du mois,
 * aucune comparaison, aucun pourcentage. Composant serveur.
 */
import type { FicheApporteur } from "@/features/apporteurs-reseau/requetes-console";
import { euros } from "@/features/apporteurs-reseau/regles";
import { DEFINITION_VERSE_CONSOLE } from "@/features/apporteurs-reseau/totaux-commissions";

import { BienDemarrerLecture, type EtapeLecture } from "./BienDemarrerLecture";
import { douzeDerniersMois } from "@/features/apporteurs-reseau/design-v10/douze-derniers-mois";

import { CourbeDouzeMois } from "./CourbeDouzeMois";

function Tuile({ libelle, valeur }: { libelle: string; valeur: string }): React.ReactElement {
  return (
    <div className="rounded-[var(--radius-admin-xl,16px)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)]">
      <dt className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
        {libelle}
      </dt>
      <dd className="mt-1 text-[length:var(--text-admin-lg)] font-semibold">{valeur}</dd>
    </div>
  );
}

export function OngletActiviteV10({
  fiche,
  children,
  bienDemarrer,
  maintenant = new Date(),
}: {
  fiche: FicheApporteur;
  children: React.ReactNode;
  bienDemarrer?: ReadonlyArray<EtapeLecture>;
  maintenant?: Date;
}): React.ReactElement {
  const protegees = fiche.entreprises.filter((e) => e.statut === "confirmee").length;
  const terminees = fiche.entreprises.filter((e) => e.statut === "terminee").length;
  const mois = douzeDerniersMois(fiche.commissions, fiche.creeAt, maintenant);
  const titre = "Commissions versées sur douze mois (HT)";
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <section className="rounded-[var(--radius-admin-xl,16px)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
        <h2 className="font-semibold">{titre}</h2>
        <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
          Par mois de versement, déductions faites.
        </p>
        <CourbeDouzeMois titre={titre} mois={mois} />
      </section>
      <dl className="grid grid-cols-2 gap-[var(--space-admin-3)] lg:grid-cols-5">
        <Tuile libelle="Entreprises présentées" valeur={String(fiche.entreprises.length)} />
        <Tuile libelle="Protégées" valeur={String(protegees)} />
        <Tuile libelle="Terminées" valeur={String(terminees)} />
        <Tuile libelle="Versé (HT)" valeur={euros(fiche.commissionsVerseesCents)} />
        <Tuile libelle="À verser (dues et suspendues)" valeur={euros(fiche.commissionsDuesCents)} />
      </dl>
      <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
        {DEFINITION_VERSE_CONSOLE}
      </p>
      {bienDemarrer ? <BienDemarrerLecture etapes={bienDemarrer} /> : null}
      {children}
    </div>
  );
}
