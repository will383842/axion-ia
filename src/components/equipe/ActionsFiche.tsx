import { ArrowRight } from "lucide-react";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";
import { Cta } from "@/components/marketing/Cta";
import type { ContenuFiche, FichePublique } from "@/lib/equipe";
import { depuisEquipe } from "@/lib/equipe/reponse-courte";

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
}: {
  fiche: FichePublique;
  contenu: ContenuFiche;
  emplacement: "hero" | "cta" | "barre";
  /** Fond sous les boutons : choisit les variantes et l'anneau de focus (jamais le bleu de `Button`). */
  fond?: "clair" | "fonce" | "terracotta";
  /** Collaborateur du réseau : quand la page de contact de la personne existe, le bouton plein y mène. */
  contact?: { href: string; libelle: string };
  /** Classes ajoutées à chaque bouton (la barre collante exige 48 px de haut au moins). */
  classeBouton?: string;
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
  if (fiche.categorie === "apporteur" && contenu.v2) {
    const depuis = depuisEquipe(fiche.slug);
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
          href="/appel"
          variant="outline"
          size="lg"
          className={`${classeEvenementAppel(depuis)} ${classes}`}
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
        {actions.map((a) => (
          <Cta
            key={a.href + a.libelle}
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
