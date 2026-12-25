import { Link } from "@/i18n/navigation";
import type { LienFiche } from "@/lib/equipe";
import { Fleche } from "./SectionPersonne";
import { dateLisible } from "./HeroCollaborateur";
import { Container } from "@/components/layout/Container";
import { enRegion } from "@/content/villes/journee-ia-locale";

const LIEN_PIED =
  "border-border-strong bg-paper text-fg hover:text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2";
/** Ligne légale (décision n° 63) : le statut est dit une seule fois par page, en petit. */
export const LIGNE_STATUT =
  "Les collaborateurs d'Axion-IA.com exercent sous leur propre statut professionnel.";

/** Rattachement à l'équipe (décision de Will, 13/12/2026) : dans le HTML initial de chaque fiche. */
export const LIGNE_EQUIPE = "Fait partie de l'équipe Axion-IA.com.";

/** Présentation de la page (jamais « Axion-IA » seul) et lien de retrait : formulaire de contact du site. */
export const LIGNE_PRESENTEE = "Page présentée par Axion-IA.com.";
export const LIBELLE_RETRAIT = "Demander la modification ou le retrait de cette page";

/** Liens du pied de fiche quand la fiche n'en déclare pas (chaque href existe dans le routage). */
export const LIENS_PIED_PAR_DEFAUT: ReadonlyArray<LienFiche> = [
  { href: "/equipe", libelle: "Toute l'équipe" },
  { href: "/journee-ia", libelle: "La Journée IA" },
  { href: "/implementation", libelle: "Les implémentations IA" },
  { href: "/formations", libelle: "Les formations" },
];

/**
 * Pied de fiche : maillage interne vers les pages d'offre et le hub de l'équipe. La date
 * « Mis à jour le » est dans le héros (`<time>`), pas répétée ici. Aucun titre : un `nav` nommé.
 */
export function PiedFiche({
  liens,
  v2,
}: {
  liens?: ReadonlyArray<LienFiche> | undefined;
  /** Fiche v2 (GAB-9) : trois liens fixes, lien discret de réseau, ligne légale du statut. */
  v2?:
    | {
        region?: { slug: string; nom: string } | undefined;
        /** Page du fondateur : le lien discret invite à rejoindre « l'équipe », sans le mot « réseau ». */
        fondateur?: boolean | undefined;
        /** Le lien de recrutement est ailleurs (`BandeauDevenirCollaborateur`, fiche des collaborateurs). */
        sansRecrutement?: boolean | undefined;
        /** Date de mise à jour de la page (ISO) : une ligne discrète dans le bandeau de fin (maquettes : rien dans le héros). */
        miseAJour?: string | undefined;
        /** Formulaire de contact du site (jamais une adresse personnelle) : demande de modification ou de retrait. */
        hrefRetrait?: string | undefined;
        /** Page d'un collaborateur : aucun lien « Nous écrire » vers Axion-IA.com (l'entreprise n'écrit qu'à la personne). */
        sansContactDirect?: boolean | undefined;
      }
    | undefined;
}) {
  if (v2?.sansRecrutement) {
    // Fiche d'un collaborateur : bandeau de fin (maquette), les liens vont dans « Devenir collaborateur ».
    return (
      <footer data-fond="fonce" className="ps arc">
        <div className="w">
          <span>
            <span>
              <span className="nw">Axion-IA.com</span>, entreprise française.
            </span>
          </span>
          <Link href="/mentions-legales">Mentions légales</Link>
          <Link href="/politique-confidentialite">Confidentialité</Link>
          {v2.sansContactDirect ? null : <Link href="/contact">Nous écrire</Link>}
          <span className="ps-statut">{LIGNE_PRESENTEE}</span>
          <span className="ps-statut">{LIGNE_EQUIPE}</span>
          <span className="ps-statut">{LIGNE_STATUT}</span>
          {v2.hrefRetrait ? <Link href={v2.hrefRetrait as never}>{LIBELLE_RETRAIT}</Link> : null}
          {v2.miseAJour ? (
            <span className="ps-statut">
              Page mise à jour le <time dateTime={v2.miseAJour}>{dateLisible(v2.miseAJour)}</time>.
            </span>
          ) : null}
          <label className="calme">
            <input type="checkbox" id="calme" /> Couper les animations
          </label>
        </div>
      </footer>
    );
  }
  if (v2) {
    return (
      <nav
        aria-label="Pour aller plus loin"
        data-fond="fonce"
        className="s noir rej arc pied-fiche"
      >
        <div className="w">
          <ul role="list" className="pf-l">
            <li>
              <Link href="/equipe">Toute l&apos;équipe</Link>
            </li>
            <li>
              <Link href="/journee-ia">La Journée IA</Link>
            </li>
            {v2.region ? (
              <li>
                <Link
                  href={{ pathname: "/implantations/[region]", params: { region: v2.region.slug } }}
                >
                  Axion-IA.com {enRegion({ slug: v2.region.slug, nameFr: v2.region.nom })}
                </Link>
              </li>
            ) : null}
          </ul>
          {v2.sansRecrutement ? null : (
            <p className="rej-l">
              <Link href={"/devenir-commercial-ia" as never} className="lt">
                {"Rejoindre l'équipe Axion-IA.com"}
                <Fleche />
              </Link>
            </p>
          )}
          {v2.fondateur ? null : <p className="legal">{LIGNE_EQUIPE}</p>}
          <p className="legal">{LIGNE_STATUT}</p>
        </div>
      </nav>
    );
  }
  const utiles = (liens && liens.length > 0 ? liens : LIENS_PIED_PAR_DEFAUT).filter(
    (l) => l.href !== "/appel" && l.href !== "/contact",
  );
  if (utiles.length === 0) return null;
  return (
    <nav aria-label="Pour aller plus loin" data-fond="clair" className="bg-bg py-10">
      <Container>
        <ul role="list" className="flex flex-wrap gap-3">
          {utiles.map((l) => (
            <li key={l.href}>
              <Link href={l.href as never} className={LIEN_PIED}>
                {l.libelle}
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </nav>
  );
}
