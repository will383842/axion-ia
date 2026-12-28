// Page de démonstration INTERNE de la carte de France de référence (hors index, comme `/fr/design`).
// Elle rend les usages de `CarteFranceUnique` avec des fiches FICTIVES (aucun nom réel, aucune photo), sans base :
// le test Playwright `tests/e2e/carte-reference-zoom.spec.ts` y mesure le zoom (netteté, gestes, débordement).
import type { Metadata } from "next";

import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { CarteHub } from "@/components/equipe/hub-maquette/CarteHub";
import { CarteRegions } from "@/components/recrutement/rejoindre/CarteRegions";
import { HubShell } from "@/components/equipe/hub-maquette/HubShell";
import type { Categorie, FichePublique } from "@/lib/equipe";
import { composerPresenceRegions } from "@/lib/equipe/presence-par-region";

export const metadata: Metadata = {
  title: "Carte de France de référence (démonstration interne)",
  robots: { index: false, follow: false },
};

const fiche = (
  slug: string,
  nom: string,
  departement: string,
  ville: string,
  categorie: Categorie = "apporteur",
  accord: "f" | "m" = "f",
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

/** Fiches fictives : une grande ville à cinq personnes, des villes voisines, des personnes seules. */
const FICHES: FichePublique[] = [
  fiche("demo-ana", "Ana", "69", "Lyon"),
  fiche("demo-bob", "Bob", "69", "Lyon", "developpeur", "m"),
  fiche("demo-cleo", "Cléo", "69", "Lyon", "specialiste-ia"),
  fiche("demo-dan", "Dan", "69", "Lyon", "apporteur", "m"),
  fiche("demo-eve", "Ève", "69", "Lyon"),
  fiche("demo-fred", "Fred", "69", "Villeurbanne", "developpeur", "m"),
  fiche("demo-gaia", "Gaïa", "42", "Saint-Étienne"),
  fiche("demo-hugo", "Hugo", "38", "Grenoble", "specialiste-ia", "m"),
  fiche("demo-ines", "Inès", "75", "Paris"),
  fiche("demo-jean", "Jean", "75", "Paris", "developpeur", "m"),
  fiche("demo-kim", "Kim", "92", "Boulogne-Billancourt"),
  fiche("demo-lea", "Léa", "78", "Versailles", "specialiste-ia"),
  fiche("demo-max", "Max", "13", "Marseille", "apporteur", "m"),
  fiche("demo-nina", "Nina", "13", "Aix-en-Provence"),
  fiche("demo-omar", "Omar", "06", "Nice", "developpeur", "m"),
  fiche("demo-paul", "Paul", "31", "Toulouse", "apporteur", "m"),
  fiche("demo-rose", "Rose", "33", "Bordeaux"),
  fiche("demo-sam", "Sam", "44", "Nantes", "specialiste-ia", "m"),
  fiche("demo-tess", "Tess", "35", "Rennes"),
  fiche("demo-ugo", "Ugo", "59", "Lille", "apporteur", "m"),
  fiche("demo-vera", "Véra", "67", "Strasbourg"),
  fiche("demo-yann", "Yann", "29", "Brest", "developpeur", "m"),
];

const hrefDemo = (slug: string) => `#${slug}`;

/** Les mêmes fiches fictives, comptées par région (carte « Qui est dans votre région ? » des apporteurs). */
const PRESENCE = composerPresenceRegions(
  FICHES.map((f) => ({
    slug: f.slug,
    category: f.categorie,
    showOnMap: true,
    firstName: f.nom,
    departmentCode: f.departement ?? null,
    afficherVille: true,
    citySlug: null,
    locationLabel: f.ville ?? null,
  })),
);

export default function DemoCartePage() {
  return (
    <div className="bg-[var(--color-sand)] py-10" data-demo-carte="">
      <div className="mx-auto grid max-w-[1360px] grid-cols-[minmax(0,1fr)] gap-12 px-4 sm:px-8">
        <header>
          <h1 className="text-fg font-serif text-3xl">Carte de France de référence</h1>
          <p className="text-fg-soft mt-2 text-base">
            Démonstration interne, fiches fictives. Format, gestes et tailles : charte, section «
            Carte de France de référence ».
          </p>
        </header>
        <section aria-label="Carte des personnes" data-demo="personnes">
          <CarteFranceUnique
            usage="collaborateurs"
            fiches={FICHES}
            miniFiches
            hrefFiche={hrefDemo}
          />
        </section>
        <section aria-label="Carte sans personne" data-demo="reference">
          <CarteFranceUnique usage="reference" />
        </section>
        <section aria-label="Carte des régions (apporteurs)" data-demo="apporteurs">
          <CarteRegions presence={PRESENCE} hrefFiche={hrefDemo} />
        </section>
        <section aria-label="Carte des régions" data-demo="regions">
          <CarteFranceUnique usage="regions" sansListes />
        </section>
        <section aria-label="Carte du hub" data-demo="hub">
          <HubShell type="general">
            <section className="carte-sec">
              <CarteHub
                fiches={FICHES}
                miniFiches
                hrefFiche={hrefDemo}
                jsonLd={false}
                idListe="demo-hub"
              />
            </section>
          </HubShell>
        </section>
      </div>
    </div>
  );
}
