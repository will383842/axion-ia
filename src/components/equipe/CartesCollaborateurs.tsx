import { Link } from "@/i18n/navigation";
import type { CollaborateurZone } from "@/lib/equipe/zone";

import { PortraitCollaborateur } from "./PortraitCollaborateur";

function titreCarte(c: CollaborateurZone): string {
  return c.accord === "f" ? "Collaboratrice" : "Collaborateur";
}

/** Cartes-personnes (photo, prénom, métier, lieu, lien vers la fiche). Composant serveur, aucun JS. */
export function CartesCollaborateurs({ liste }: { liste: ReadonlyArray<CollaborateurZone> }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {liste.map((c) => (
        <li
          key={c.slug}
          className="border-border bg-paper flex items-start gap-4 rounded-2xl border p-4"
        >
          <PortraitCollaborateur
            fiche={c.fiche}
            sizes="96px"
            decoratif
            carre
            className="h-24 w-24 shrink-0 rounded-2xl"
          />
          <div className="min-w-0">
            <p className="text-fg text-lg font-semibold">
              <Link
                href={{ pathname: "/equipe/[slug]", params: { slug: c.slug } }}
                className="underline-offset-2 hover:underline"
              >
                {c.fiche.nom}
              </Link>
            </p>
            <p className="text-fg-soft text-[15px]">{titreCarte(c)}</p>
            {c.intitule ? <p className="text-fg-soft text-[15px]">{c.intitule}</p> : null}
            {c.lieu ? <p className="text-fg-soft text-[15px]">{c.lieu}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
