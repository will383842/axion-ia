/**
 * Cadre v2027 de la fiche de Williams : le socle (`.p27`, typographie et jetons) et un fil d'Ariane au gabarit du socle.
 *
 * RÈGLE D'OR : aucun texte n'est écrit ici que le fil d'Ariane. Les composants de la fiche (fondateur v2 ou gabarit
 * collaborateur, section équipe, transparence IA, infographies) arrivent tels quels en `children`, avec leur propre
 * titre de page (un seul h1) et leur propre JSON-LD. Le fil est dessiné ici SANS son JSON-LD : le `BreadcrumbList`
 * est déjà dans le `@graph` de la fiche (`buildGrapheFondateur` / `buildGrapheCollaborateur`), un second le doublerait
 * (le composant `FilAriane` du socle en émet un).
 *
 * Serveur seulement, sans JavaScript client.
 */
import type { ReactNode } from "react";
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

export function CadreWilliams2027({ nom, children }: { nom: string; children: ReactNode }) {
  return (
    <CadrePage2027 cle="equipe-williams">
      <FeuillePage2027 cle="williams" />
      <div className="p27-in" style={{ paddingBlock: "var(--s-2)" }}>
        <nav className="p27-fil" aria-label="Fil d'Ariane">
          <ol>
            <li>
              <Link href="/fr" prefetch={false}>
                Accueil
              </Link>
            </li>
            <li>
              <Link href="/fr/equipe" prefetch={false}>
                Équipe
              </Link>
            </li>
            <li aria-current="page">{nom}</li>
          </ol>
        </nav>
      </div>
      {children}
    </CadrePage2027>
  );
}
