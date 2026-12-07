import Link from "next/link";
import type { FichePublique } from "@/lib/equipe";
import { libelleRole, paletteCarte } from "./libelle-role";
import { PastilleCategorie } from "./PastilleCategorie";
import { PortraitCollaborateur } from "./PortraitCollaborateur";

/**
 * Carte de personne du hub (charte B9) : portrait en arche, rôle (forme + couleur + libellé), prénom,
 * lieu, une phrase, un seul lien sur toute la carte. Composant serveur, aucun JavaScript.
 * La palette de la PERSONNE (`data-palette`) colore le fond et l'accent ; la couleur du RÔLE ne sert
 * qu'à la pastille (forme + libellé), jamais au fond.
 */
const FOND =
  "bg-sand data-[palette=collaboratrice]:bg-[var(--color-pep-framboise-soft)] data-[palette=collaborateur]:bg-[var(--color-pep-mandarine-soft)]";
const ARCHE =
  "bg-paper data-[palette=collaboratrice]:ring-[var(--color-pep-framboise)] data-[palette=collaborateur]:ring-[var(--color-pep-mandarine-deep)] ring-border-strong ring-2";
const ACCENT =
  "text-fg data-[palette=collaboratrice]:text-[var(--color-pep-framboise)] data-[palette=collaborateur]:text-[var(--color-pep-mandarine-deep)]";

export function CarteCollaborateur({
  fiche,
  href,
  niveauTitre = "h3",
}: {
  fiche: FichePublique;
  href: string;
  niveauTitre?: "h2" | "h3" | "h4";
}) {
  const Titre = niveauTitre;
  const palette = paletteCarte(fiche);
  const reseau = fiche.categorie === "apporteur";
  return (
    <article
      data-palette={palette}
      className={`${FOND} has-[:focus-visible]:outline-fg relative flex h-full flex-col gap-3 rounded-3xl p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2`}
    >
      <div className="flex items-center gap-4 min-[600px]:flex-col min-[600px]:items-start">
        <div
          className={`${ARCHE} h-24 w-24 shrink-0 overflow-hidden rounded-t-[999px] rounded-b-2xl min-[600px]:h-40 min-[600px]:w-32`}
        >
          <PortraitCollaborateur
            fiche={fiche}
            sizes="(min-width: 600px) 128px, 96px"
            decoratif
            carre
            className="h-full w-full"
          />
        </div>
        <div className="min-w-0">
          <PastilleCategorie categorie={fiche.categorie} />
          <Titre className={`${ACCENT} mt-1 text-xl font-semibold`}>{fiche.nom}</Titre>
        </div>
      </div>
      {reseau ? (
        <p className="text-fg text-[15px] leading-snug font-medium">{libelleRole(fiche)}</p>
      ) : (
        <>
          {fiche.fonction ? (
            <p className="text-fg text-[15px] leading-snug font-medium">{fiche.fonction}</p>
          ) : null}
          {fiche.ville ? <p className="text-fg-soft text-[15px]">{fiche.ville}</p> : null}
        </>
      )}
      {fiche.ligneCarte ? (
        <p className="text-fg-soft text-[15px] leading-snug">{fiche.ligneCarte}</p>
      ) : null}
      <Link
        href={href}
        className="text-fg mt-auto inline-flex min-h-11 items-center gap-1 pt-1 text-[15px] font-semibold underline underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-3xl"
      >
        Voir la page<span className="sr-only"> de {fiche.nom}</span>
        <span aria-hidden="true">→</span>
      </Link>
    </article>
  );
}
