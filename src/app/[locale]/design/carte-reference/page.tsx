/**
 * Page de démonstration INTERNE de la carte de référence (`CarteFranceUnique`), avec des fiches FICTIVES.
 * Elle sert au contrôle à l'écran (`tests/carte-reference/`, captures 1440 et 390 px, mesures du zoom).
 * Jamais servie en production : sans `CARTE_DEMO=1` dans l'environnement du serveur, elle répond 404.
 * Hors index (`/fr/design` est fermé aux robots), hors plan du site, liée par aucune page.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { CarteStyleApporteurs } from "@/components/carte-france/CarteStyleApporteurs";
import { REGIONS } from "@/content/regions";
import { projeter } from "@/lib/equipe/geo";
import { CarteHub } from "@/components/equipe/hub-maquette/CarteHub";
import { HubShell } from "@/components/equipe/hub-maquette/HubShell";
import { SectionCarte } from "@/components/equipe/hub-maquette/SectionsHub";
import type { FichePublique } from "@/lib/equipe";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Démonstration interne : carte de référence",
  robots: { index: false, follow: false },
};

const fiche = (
  slug: string,
  nom: string,
  departement: string,
  ville: string,
  categorie: FichePublique["categorie"] = "apporteur",
  accord: FichePublique["accord"] = "f",
): FichePublique =>
  ({
    slug,
    nom,
    initiales: nom.slice(0, 1),
    categorie,
    accord,
    fonction: "",
    reponseQui: "",
    estDirigeantPrincipal: false,
    afficherSurCarte: true,
    departement,
    ville,
  }) as FichePublique;

/** Fiches fictives : une couronne à Lyon, des villes voisines autour de Paris, une ville de plus de six personnes. */
const FICHES: FichePublique[] = [
  fiche("demo-lea", "Léa", "69", "Lyon"),
  fiche("demo-marc", "Marc", "69", "Lyon", "developpeur", "m"),
  fiche("demo-nora", "Nora", "69", "Lyon", "specialiste-ia"),
  fiche("demo-ines", "Inès", "42", "Saint-Étienne"),
  fiche("demo-hugo", "Hugo", "01", "Bourg-en-Bresse", "developpeur", "m"),
  fiche("demo-sami", "Sami", "73", "Chambéry", "apporteur", "m"),
  fiche("demo-anna", "Anna", "75", "Paris"),
  fiche("demo-paul", "Paul", "75", "Paris", "specialiste-ia", "m"),
  fiche("demo-zoe", "Zoé", "92", "Nanterre", "developpeur"),
  fiche("demo-yann", "Yann", "93", "Bobigny", "apporteur", "m"),
  fiche("demo-lina", "Lina", "94", "Créteil"),
  fiche("demo-theo", "Théo", "78", "Versailles", "partenaire", "m"),
  ...["Alix", "Bruno", "Chloé", "David", "Emma", "Farid", "Gaëlle"].map((nom, i) =>
    fiche(`demo-nantes-${i}`, nom, "44", "Nantes", i % 2 ? "developpeur" : "apporteur"),
  ),
  fiche("demo-rose", "Rose", "29", "Brest"),
  fiche("demo-noe", "Noé", "33", "Bordeaux", "specialiste-ia", "m"),
  fiche("demo-jade", "Jade", "31", "Toulouse"),
  fiche("demo-omar", "Omar", "13", "Marseille", "developpeur", "m"),
  fiche("demo-elsa", "Elsa", "06", "Nice"),
  fiche("demo-remi", "Rémi", "67", "Strasbourg", "apporteur", "m"),
  fiche("demo-lou", "Lou", "59", "Lille", "specialiste-ia"),
  fiche("demo-maya", "Maya", "974", "Saint-Denis"),
];

export default async function PageDemoCarte({
  searchParams,
}: {
  searchParams: Promise<{ cas?: string }>;
}) {
  if (process.env["CARTE_DEMO"] !== "1") notFound();
  const { cas } = await searchParams;
  return (
    <main
      data-demo-carte={cas ?? "personnes"}
      className="bg-[var(--color-sand)] px-4 py-10 md:px-10 md:py-16"
    >
      <h1 className="mx-auto mb-6 max-w-[80rem] text-2xl font-extrabold">
        Démonstration interne : carte de référence
      </h1>
      {cas === "regions" ? (
        <CarteFranceUnique usage="collaborateurs" fiches={[]} />
      ) : cas === "etroit" ? (
        // Colonne étroite d'une page (520 px) : le même composant passe au format étroit, sans rien déborder.
        <div style={{ maxWidth: 520 }}>
          <CarteFranceUnique usage="collaborateurs" fiches={FICHES} miniFiches />
        </div>
      ) : cas === "tablette" ? (
        <div style={{ maxWidth: 760 }}>
          <CarteFranceUnique usage="collaborateurs" fiches={FICHES} miniFiches />
        </div>
      ) : cas === "fiche" ? (
        // Section sombre d'une fiche collaborateur : fond transparent, « vous êtes ici », compteurs, légende.
        <div className="bg-[var(--color-ink)] p-6 md:p-12">
          <CarteFranceUnique
            titre="Carte de France : les villes où Axion-IA.com intervient"
            fond="transparent"
            reperes={[
              { id: "a", x: 477, y: 240, libelle: "Paris", forme: "losange", taille: 46 },
              { id: "b", x: 225, y: 385, libelle: "Nantes", forme: "carre", taille: 46 },
              { id: "c", x: 682, y: 766, libelle: "Marseille", forme: "triangle", taille: 46 },
            ]}
            ici={{ x: 639, y: 533, etiquette: "Léa · vous êtes ici" }}
            compteurs={[
              { libelle: "personnes", valeur: 27 },
              { libelle: "rôles", valeur: 4 },
              { libelle: "régions", valeur: 10 },
            ]}
            legende={[
              { libelle: "Collaborateurs et collaboratrices", forme: "losange" },
              { libelle: "Formateurs et formatrices", forme: "carre" },
              { libelle: "Vous êtes ici", ici: true },
            ]}
            enPlus={
              <p className="mt-4">
                <span className="font-bold underline">Toutes les implantations d’Axion-IA.com</span>
              </p>
            }
          />
        </div>
      ) : cas === "apporteurs" ? (
        <CarteStyleApporteurs
          ariaLabel="Carte de France : 3 régions avec un collaborateur déjà présent"
          reperes={REGIONS.filter((r) => r.type === "metropole").flatMap((r, i) => {
            const p = projeter(r.geo.lat, r.geo.lon);
            return p
              ? [{ slug: r.slug, x: p.x, y: p.y, present: i % 4 === 0, libelle: r.nameFr }]
              : [];
          })}
          pastilles={REGIONS.filter((r) => r.type === "metropole").map((r, i) => ({
            slug: r.slug,
            nom: r.nameFr,
            etat: i % 4 === 0 ? ("present" as const) : ("libre" as const),
          }))}
          personnes={[{ slug: "demo-lea", texte: "Léa · Lyon", href: "/fr/equipe/demo-lea" }]}
          legende
        />
      ) : cas === "hub" ? (
        // La carte du hub `/fr/equipe` (filtres par rôle) : même calque, même îlot de zoom.
        <HubShell>
          <SectionCarte titre="Où sont les personnes" motAccent="personnes">
            <CarteHub fiches={FICHES} miniFiches jsonLd={false} idListe="demo" />
          </SectionCarte>
        </HubShell>
      ) : (
        <CarteFranceUnique usage="collaborateurs" fiches={FICHES} miniFiches />
      )}
      <p className="mx-auto mt-6 max-w-[80rem] text-base">
        Fiches fictives. Cette page n’existe pas en production.
      </p>
      {/* De quoi faire défiler la page : la molette sans Ctrl doit défiler, jamais zoomer. */}
      <div style={{ height: "120vh" }} aria-hidden="true" />
    </main>
  );
}
