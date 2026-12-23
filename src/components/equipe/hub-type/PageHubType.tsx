/**
 * F2 (lot L4) : page d'un hub par type (`/fr/equipe/<hub_slug>`), fidèle à la maquette validée
 * (gabarit/v10b/maquette-hub-type.html, copie de gabarit/final/maquette-hub.html ; décision de Will du 08/12/2026).
 *
 * C'est la page `/fr/equipe` filtrée sur UN type : même héros, même carte sombre (filtre déjà coché sur le rôle
 * du type), mêmes cartes de personnes, même bloc « Qui dirige », mêmes sections. Seules les données changent
 * (titre, phrase de tête et Q/R du type ; personnes du type). Composants de `hub-maquette` partagés avec le hub.
 * Server Component, aucun JavaScript client neuf. En-tête et pied de page : ceux du site.
 */
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { HubShell } from "@/components/equipe/hub-maquette/HubShell";
import { CarteHub } from "@/components/equipe/hub-maquette/CarteHub";
import { ROLE_DE } from "@/components/equipe/hub-maquette/roles";
import {
  HeroHub,
  SectionCarte,
  SectionDirection,
  SectionFaq,
  SectionPersonnes,
  SectionPrestations,
  SectionRejoindre,
  Transparence,
  type GroupePersonnes,
} from "@/components/equipe/hub-maquette/SectionsHub";
import { preparerCarte } from "@/components/equipe/carte-donnees";
import { CATEGORIES, categoriesOrdonnees } from "@/lib/equipe/categories";
import type { HubType } from "@/lib/equipe/hub-type";
import { HUB_STATUT_LIGNE, HUB_TRANSPARENCE_TEXTE } from "@/content/equipe/hub";
import {
  HUB_TYPE_CARTE_TITRE,
  HUB_TYPE_FAQ_TITRE,
  HUB_TYPE_LISTE_TITRE,
  HUB_TYPE_REJOINDRE_HREF,
  HUB_TYPE_REJOINDRE_LIEN,
  HUB_TYPE_REJOINDRE_TEXTE,
  HUB_TYPE_REJOINDRE_TITRE,
} from "@/content/equipe/hub-type";

export function PageHubType({
  hub,
  miniFiches = false,
}: {
  hub: HubType;
  /** Interrupteur `equipe.mini_fiche_carte`, lu par la route. */
  miniFiches?: boolean;
}) {
  const { type, hubSlug, fiches, fichesCarte, derniereMaj } = hub;
  const appel = `/fr/appel?depuis=equipe-${hubSlug}`;
  const carte = preparerCarte(fichesCarte, [], { avecDirigeant: false });
  const pointsCarte = carte.total;
  const nbVilles = carte.regions.reduce((n, r) => n + r.villes.length, 0);
  const groupes: GroupePersonnes[] = categoriesOrdonnees()
    .map((c) => ({
      categorie: { id: c.id, libellePluriel: CATEGORIES[c.id].libellePluriel },
      fiches: fiches.filter((f) => f.categorie === c.id),
      libelle: type.libellePublic,
    }))
    .filter((g) => g.fiches.length > 0);
  const premiere = fiches[0];
  const filtre = premiere ? ROLE_DE[premiere.categorie] : "tous";

  return (
    <HubShell type={type.slug}>
      <HeroHub
        idTitre="titre-hub"
        ariane={
          <Breadcrumbs
            emitJsonLd={false}
            items={[
              { href: "/equipe", label: "Équipe" },
              { href: `/equipe/${hubSlug}`, label: type.libellePublic },
            ]}
          />
        }
        titre={type.titreHub}
        motAccent={type.libellePublic}
        reponse={type.phraseHub ?? null}
        majIso={derniereMaj ? derniereMaj.toISOString().slice(0, 10) : null}
        nbCollaborateurs={hub.total}
        accordsCollaborateurs={hub.fiches.map((f) => f.accord)}
        nbVilles={nbVilles}
        carteDispo={pointsCarte > 0}
        carteHref="#hub-type-carte"
        appelHref={appel}
      />

      {pointsCarte > 0 ? (
        <SectionCarte
          idSection="hub-type-carte"
          idTitre="hub-type-carte-titre"
          titre={HUB_TYPE_CARTE_TITRE}
          motAccent="collaborateurs"
        >
          <CarteHub
            fiches={fichesCarte}
            miniFiches={miniFiches}
            hrefFiche={(slug) => `/fr/equipe/${slug}`}
            filtreInitial={filtre}
            appelHref={appel}
            taille="grande"
            avecListe
            idListe="carte-hub-type"
            // Cette page émet déjà son propre ItemList : jamais deux sur la même page.
            jsonLd={false}
          />
        </SectionCarte>
      ) : null}

      <SectionPersonnes
        groupes={groupes}
        titre={HUB_TYPE_LISTE_TITRE}
        motAccent="collaborateurs"
        appelHref={appel}
      />

      <SectionDirection />

      <SectionPrestations />

      <SectionRejoindre
        titre={HUB_TYPE_REJOINDRE_TITRE}
        motAccent="équipe"
        texte={HUB_TYPE_REJOINDRE_TEXTE}
        lien={HUB_TYPE_REJOINDRE_LIEN}
        href={HUB_TYPE_REJOINDRE_HREF}
      />

      <SectionFaq
        titre={HUB_TYPE_FAQ_TITRE}
        motAccent="questions"
        items={type.faq.map((qr) => ({ question: qr.question, answer: qr.reponse }))}
      />

      <Transparence texte={HUB_TRANSPARENCE_TEXTE} statut={HUB_STATUT_LIGNE} />
    </HubShell>
  );
}
