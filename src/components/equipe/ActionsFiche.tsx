import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Cta } from "@/components/marketing/Cta";
import { prefetchPourHref } from "@/lib/prefetch-appel";
import type { ContenuFiche, FichePublique } from "@/lib/equipe";
import { depuisEquipe } from "@/lib/equipe/reponse-courte";
import { PortraitCollaborateur } from "./PortraitCollaborateur";

/**
 * Boutons d'action de la fiche (héros et appel final). Une catégorie qui déclare ses boutons
 * dans le registre les voit rendus ici ; sinon, les deux boutons par défaut (Williams, inchangés).
 */
export function ActionsFiche({
  fiche,
  contenu,
  emplacement,
  fond = "clair",
  contact,
  classeBouton,
  v4 = false,
}: {
  fiche: FichePublique;
  contenu: ContenuFiche;
  emplacement: "hero" | "cta" | "barre";
  /** Fond sous les boutons : choisit les variantes et l'anneau de focus (jamais le bleu de `Button`). */
  fond?: "clair" | "fonce" | "terracotta";
  /** Collaborateur du réseau : quand la page de contact de la personne existe, le bouton plein y mène. */
  contact?: { href: string; libelle: string; photo?: boolean };
  /** Classes ajoutées à chaque bouton (la barre collante exige 48 px de haut au moins). */
  classeBouton?: string;
  /** Boutons pilules de la maquette v4 (`.btn .b1` / `.btn .b2`, fiches v2 seulement). */
  v4?: boolean;
}) {
  const primaire = fond === "terracotta" ? "secondary" : "terracotta";
  const anneau =
    fond === "clair"
      ? "focus-visible:ring-terracotta"
      : fond === "fonce"
        ? "focus-visible:ring-mocha-fg focus-visible:ring-offset-mocha"
        : "focus-visible:ring-mocha-fg focus-visible:ring-offset-terracotta-deep";
  const classes = classeBouton ? `${anneau} ${classeBouton}` : anneau;
  const { actions, bouton, boutonSecondaire } = contenu.appelFinal;
  const suivi = (suffixe: string) => `equipe-${fiche.slug}-${emplacement}-${suffixe}`;
  if ((contenu.v2 || fiche.categorie === "apporteur") && !fiche.estDirigeantPrincipal) {
    // Collaborateur du réseau (fiche v2) : l'entreprise n'écrit qu'à lui. Un seul bouton, vers le formulaire de sa page
    // (qui alimente aussi Axion-IA.com en coulisses) ; ni réservation de visio, ni lien vers `/contact` ou `/appel`.
    // Page de contact éteinte (`contact` absent) : aucun bouton, jamais un repli vers Axion-IA.com.
    if (!contact) return null;
    const cible = contact;
    if (v4) {
      const photo = contact?.photo && fiche.photo?.src;
      return (
        <Link
          href={cible.href as never}
          prefetch={false}
          className="btn b1"
          data-cta={suivi("contact")}
        >
          {photo ? (
            <span className="mini" aria-hidden="true">
              <PortraitCollaborateur fiche={fiche} carre decoratif sizes="28px" />
            </span>
          ) : null}
          {cible.libelle}
          <svg
            className="ar-i"
            viewBox="0 0 20 20"
            width="20"
            height="20"
            aria-hidden="true"
            focusable="false"
          >
            <use href="#i-fl" />
          </svg>
        </Link>
      );
    }
    return (
      <Cta
        href={cible.href}
        variant={primaire}
        size="lg"
        className={classes}
        track={suivi("contact")}
      >
        {cible.libelle}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Cta>
    );
  }
  if (contenu.v2) {
    const depuis = depuisEquipe(fiche.slug);
    if (v4) {
      const hrefContact = contact?.href ?? `/contact?depuis=${depuis}`;
      const hrefAppel = `/appel?depuis=${depuis}`;
      // Page de contact de la personne allumée (`contact`) : « Écrire à Prénom », avec sa petite photo (maquettes) ;
      // éteinte : « Écrire à Axion-IA.com », vers le formulaire du site (contrat E1b, `liensContactFiche`).
      const photo = contact && !fiche.estDirigeantPrincipal && fiche.photo?.src;
      return (
        <>
          <Link
            href={hrefContact as never}
            prefetch={prefetchPourHref(hrefContact)}
            className="btn b1"
            data-cta={suivi("contact")}
          >
            {photo ? (
              <span className="mini" aria-hidden="true">
                <PortraitCollaborateur fiche={fiche} carre decoratif sizes="28px" />
              </span>
            ) : null}
            {contact?.libelle ?? "Écrire à Axion-IA.com"}
            <svg
              className="ar-i"
              viewBox="0 0 20 20"
              width="20"
              height="20"
              aria-hidden="true"
              focusable="false"
            >
              <use href="#i-fl" />
            </svg>
          </Link>
          <Link
            href={hrefAppel as never}
            prefetch={prefetchPourHref(hrefAppel)}
            className="btn b2"
            data-cta={suivi("appel")}
          >
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
              <use href="#i-cam" />
            </svg>
            <span>
              Réserver un appel avec <span className="nw">Axion-IA.com</span>
            </span>
          </Link>
        </>
      );
    }
    return (
      <>
        <Cta
          href={contact?.href ?? `/contact?depuis=${depuis}`}
          variant={primaire}
          size="lg"
          className={classes}
          track={suivi("contact")}
        >
          {contact?.libelle ?? "Écrire à Axion-IA.com"}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Cta>
        <Cta
          href={`/appel?depuis=${depuis}`}
          variant="outline"
          size="lg"
          className={classes}
          track={suivi("appel")}
        >
          Réserver un appel avec Axion-IA.com
        </Cta>
      </>
    );
  }
  if (actions && actions.length > 0) {
    return (
      <>
        {actions.map((a, idx) => (
          <Cta
            key={`action-${idx}`}
            href={a.href}
            variant={a.variante === "primaire" ? primaire : "outline"}
            size="lg"
            className={anneau}
            track={suivi(a.href.replace(/^\//, "").replace(/\//g, "-") || "accueil")}
          >
            {a.libelle}
            {a.variante === "primaire" ? (
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            ) : null}
          </Cta>
        ))}
      </>
    );
  }
  return (
    <>
      <Cta href="/appel" variant={primaire} size="lg" className={anneau} track={suivi("appel")}>
        {bouton}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Cta>
      <Cta href="/contact" variant="outline" size="lg" className={anneau} track={suivi("contact")}>
        {boutonSecondaire}
      </Cta>
    </>
  );
}
