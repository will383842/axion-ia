import { Link } from "@/i18n/navigation";
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import {
  aVille,
  collaborateursDeLaZone,
  enRegion,
  nomRegion,
  type CollaborateurZone,
} from "@/lib/equipe/zone";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { PortraitCollaborateur } from "./PortraitCollaborateur";

const TEXTE_ENTETE =
  "Des collaboratrices et collaborateurs d'Axion-IA.com présentent Axion-IA.com aux dirigeants près de chez eux. Le travail est réalisé par Axion-IA.com.";

function titreCarte(c: CollaborateurZone): string {
  return c.accord === "f" ? "Collaboratrice" : "Collaborateur";
}

/**
 * Bloc « Les collaborateurs d'Axion-IA.com … » des pages de région et de ville (L-REG).
 * Composant SERVEUR, aucun JS. Éteint par défaut (`equipe.bloc_regions`) ; liste vide ou lecture en
 * échec : rien. Aucun JSON-LD de personne ici : liste HTML seulement.
 */
export async function CollaborateursProches({
  regionSlug,
  citySlug,
}: {
  regionSlug: string;
  citySlug?: string;
}) {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.blocRegions))) return null;
  const lieu = citySlug ? aVille(citySlug) : nomRegionPhrase(regionSlug);
  if (!lieu) return null;
  let resultat: { liste: CollaborateurZone[]; total: number };
  try {
    resultat = collaborateursDeLaZone(
      await listPublishedMembers(),
      { regionSlug, ...(citySlug ? { citySlug } : {}) },
      { avecTotal: true },
    );
  } catch {
    return null;
  }
  const { liste, total } = resultat;
  if (liste.length === 0) return null;
  return (
    <section
      aria-labelledby="collaborateurs-proches-titre"
      className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6"
    >
      <h2 id="collaborateurs-proches-titre" className="text-fg text-2xl font-semibold">
        Les collaborateurs d&apos;<span className="whitespace-nowrap">Axion-IA.com</span> {lieu}
      </h2>
      <p className="text-fg-soft mt-2 max-w-3xl text-base">{TEXTE_ENTETE}</p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
              {c.zoneVoisine ? (
                <p className="text-fg-soft text-[15px]">{c.zoneVoisine}</p>
              ) : c.lieu ? (
                <p className="text-fg-soft text-[15px]">{c.lieu}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {!citySlug && total > liste.length ? (
        <p className="mt-6">
          <Link href="/equipe" className="text-fg font-medium underline underline-offset-2">
            Voir tous les collaborateurs
          </Link>
        </p>
      ) : null}
    </section>
  );
}

function nomRegionPhrase(regionSlug: string): string | null {
  const nom = nomRegion(regionSlug);
  return nom ? enRegion(nom) : null;
}
