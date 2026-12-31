/**
 * Page prestation × ville v2027 (`/fr/<prestation>/par-ville/<ville>`, 5 familles, UN gabarit) : composant SERVEUR,
 * aucun JavaScript client. Source : maquette `maquette-prestation-ville.html` (37-implantations).
 *
 * Mobile et ordinateur sont deux mises en page distinctes (feuille `prestation-ville.css`) : sur téléphone, un
 * bandeau-visuel, des étapes en cartes empilées, une barre d'appel fixe en bas ; sur ordinateur, un héros en deux
 * colonnes, trois cartes d'étapes côte à côte et des tâches en grille.
 *
 * Règles : un seul h1 ; pas de FAQPage (les questions restent visibles) ; aucun prix hors Journée IA (« sur devis
 * écrit ») ; aucune fausse présence locale ; le texte local n'est rendu que s'il existe pour ce couple et passe le
 * registre ; aucune donnée de ville sans source (INSEE : population, code géographique).
 */
import Link from "next/link";
import { classeEvenementAppel, repereAppel } from "@/lib/appel/evenement-appel";

import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { Maillage2027 } from "@/components/pages-2027/maillage/Maillage2027";
import { lienVille, villesVoisines } from "@/components/pages-2027/maillage/villes-par-ville";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { RDV } from "@/components/nav/v2027/nav-registre";
import { lienPageVille } from "@/components/sections/lien-page-ville";
import { REGLE_REMBOURSEMENT, remplacerJetons } from "@/content/journee-ia-commun";
import { getRegion } from "@/content/regions";
import type { Ville } from "@/content/villes";
import {
  FORMULE_TARIF_OUTRE_MER,
  aVille,
  estOutreMer,
  libelleDepartement,
} from "@/content/villes/journee-ia-locale";
import { estCitableDansLeMaillage } from "@/content/villes/villes-indexees";
import { fmtPopulation } from "@/lib/intl";

import { FAMILLES, avecVille, type FamillePrestation } from "./contenu";
import { aContenuLocal, copieDeLaFamille, insecable, localReel } from "./donnees";
import { jsonLdPrestationVille } from "./jsonld";
import { Cachet, Fleche, Picto, PictoEtape } from "./Pictos";

export const CLE_FEUILLE = "prestation-ville";
const adresse = (href: string): string => `/fr${href === "/" ? "" : href}`;
const ORDRE: ReadonlyArray<FamillePrestation> = [
  "interventions",
  "audit",
  "implementation",
  "un-a-un",
  "sites-web-augmentes",
];

export function CorpsPrestationVille2027({
  ville,
  famille,
}: {
  ville: Ville;
  famille: FamillePrestation;
}) {
  const region = getRegion(ville.region);
  if (!region) return null;
  const f = FAMILLES[famille];
  const a = aVille(ville.nameFr);
  const outreMer = estOutreMer(region.slug);
  const local = localReel(ville, famille);
  const questions = [
    ...f.faq.map((x) => ({ q: avecVille(x.q, a), r: avecVille(x.r, a) })),
    ...local.faq,
  ];
  const chemin = `${f.cheminVille}/${ville.slug}`;
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Implantations", href: "/implantations" },
    { nom: f.nom, href: f.chemin },
    { nom: ville.nameFr, href: chemin },
  ];
  const autres = ORDRE.filter((o) => o !== famille && copieDeLaFamille(ville, o) !== undefined);
  const lienJourneeIa = estCitableDansLeMaillage(ville.slug)
    ? `/implantations/${region.slug}/${ville.slug}`
    : "/journee-ia";
  const appel = `/fr${RDV.href}`;
  const pageVille = lienPageVille(ville);
  const voisines = villesVoisines(ville).map((v) => lienVille(famille, v));
  const depuisBarre = `pv-${famille}-${ville.slug}`.slice(0, 60);
  return (
    <CadrePage2027 cle="prestation-ville">
      <FeuillePage2027 cle={CLE_FEUILLE} />
      <JsonLd graphe={jsonLdPrestationVille(ville, famille)} />
      <div className="pv-pg" data-famille={famille}>
        <Section fond="peche" etiquette="pv-h1">
          <nav className="p27-fil" aria-label="Fil d'Ariane">
            <ol>
              {fil.map((it, i) => (
                <li key={it.href} aria-current={i === fil.length - 1 ? "page" : undefined}>
                  {i === fil.length - 1 ? (
                    it.nom
                  ) : (
                    <Link href={adresse(it.href)} prefetch={false}>
                      {it.nom}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </nav>
          <div className="pv-hero">
            <div className="pv-hero-tx">
              <p className="pv-chip">{`${ville.nameFr} · ${f.nom}`}</p>
              <Titre
                niveau={1}
                id="pv-h1"
                texte={{
                  avant: f.h1.avant,
                  accent: a,
                  ...(f.h1.apres ? { apres: f.h1.apres } : {}),
                }}
              />
              <p className="pv-appui">{avecVille(f.appui, a)}</p>
              <div className="pv-actions">
                <BoutonAppel depuis={`pv-${famille}-${ville.slug}-haut`.slice(0, 60)} micro />
              </div>
            </div>
            <div className="pv-carte" role="img" aria-label={`${f.nom} ${a}`}>
              <Cachet />
              <span className="pv-carte-picto">
                <Picto nom={f.picto} />
              </span>
              <p className="pv-carte-n">{f.nom}</p>
              <p className="pv-carte-s">{`${ville.nameFr} · ${region.nameFr}`}</p>
              <p className="pv-carte-r">
                {`${fmtPopulation(ville.population, "fr")} habitants (INSEE) · ${libelleDepartement(ville)}`}
              </p>
            </div>
          </div>
        </Section>

        <Section etiquette="pv-etapes">
          <Titre niveau={2} id="pv-etapes" texte={{ avant: "Comment ça ", accent: "se passe" }} />
          <p className="pv-sous">{f.etapesSousTitre}</p>
          <ol className="pv-etapes">
            {f.etapes.map((e, i) => (
              <li key={e.titre}>
                <span className="pv-num" aria-hidden="true">
                  <PictoEtape nom={f.picto} rang={i} />
                </span>
                <strong>{e.titre}</strong>
                <span>{e.texte}</span>
              </li>
            ))}
          </ol>
        </Section>

        <Section fond="mocha" etiquette="pv-taches">
          <Titre
            niveau={2}
            id="pv-taches"
            texte={{ avant: "Des tâches ", accent: "que nous regardons" }}
          />
          <ul className="pv-taches">
            {f.taches.map((t) => (
              <li key={t}>
                <span className="pv-tache-i">
                  <Picto nom={f.picto} />
                </span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </Section>

        {local.raisons.length > 0 ? (
          <Section etiquette="pv-local">
            <Titre niveau={2} id="pv-local" texte={{ avant: "Ce qui compte ", accent: a }} />
            <ul className="pv-local">
              {local.raisons.map((r) => (
                <li key={r.texte}>
                  {r.texte}{" "}
                  <a href={r.source} rel="noopener nofollow" target="_blank" className="pv-lien">
                    {new URL(r.source).hostname.replace(/^www\./, "")}
                  </a>
                </li>
              ))}
            </ul>
            <p className="p27-micro">Chaque fait renvoie à sa source publique.</p>
          </Section>
        ) : null}

        <Section fond="sable" etiquette="pv-journee">
          <div className="pv-passerelle">
            <div>
              <Titre
                niveau={2}
                id="pv-journee"
                texte={{ avant: "Pour commencer\u00a0: la ", accent: "Journée IA" }}
              />
              <p className="pv-prix">
                {outreMer ? FORMULE_TARIF_OUTRE_MER : remplacerJetons("{{PRIX}}")}
              </p>
              <p className="pv-regle">
                Dans vos locaux, partout en France. Au moins{" "}
                {REGLE_REMBOURSEMENT.seuilGainsEur.toLocaleString("fr-FR")} € HT de gains identifiés
                par an. Sinon, la journée est remboursée intégralement.{" "}
                {insecable(REGLE_REMBOURSEMENT.condition)}{" "}
                <Link
                  href={adresse("/conditions-generales#article-47")}
                  prefetch={false}
                  className="pv-lien"
                >
                  CGV art. 47
                </Link>
                .
              </p>
            </div>
            <Link href={adresse(lienJourneeIa)} prefetch={false} className="p27-btn">
              {estCitableDansLeMaillage(ville.slug) ? `La Journée IA ${a}` : "La Journée IA"}
            </Link>
          </div>
        </Section>

        <Section etiquette="pv-faq">
          <div className="pv-faq-g">
            <div>
              <Titre niveau={2} id="pv-faq" texte={{ avant: "Vos ", accent: "questions" }} />
              <p data-en-bref className="pv-bref">
                <strong>En bref.</strong> {avecVille(f.enBref, a)} Prix sur devis écrit, après un
                premier échange gratuit.
              </p>
            </div>
            <Faq id={`faq-${famille}`} questions={questions} jsonLd={false} premiereOuverte />
          </div>
        </Section>

        {autres.length > 0 ? (
          <Section fond="sable" etiquette="pv-autres">
            <Titre niveau={2} id="pv-autres" texte={{ avant: "Autres prestations ", accent: a }} />
            <ul className="pv-autres">
              {autres.map((o) => (
                <li key={o}>
                  <Link href={adresse(`${FAMILLES[o].cheminVille}/${ville.slug}`)} prefetch={false}>
                    <span className="pv-autre-i">
                      <Picto nom={FAMILLES[o].picto} />
                    </span>
                    <strong>{FAMILLES[o].nom}</strong>
                    <span>{a}</span>
                    <Fleche />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Maillage2027
          id="pv-voisines"
          liens={voisines}
          titreLiens="La même prestation dans les villes proches"
        />

        <BandeauNuit
          etiquette="pv-appel"
          titre={{ avant: "Une prestation ", accent: a, apres: "\u00a0: parlons-en\u00a0?" }}
          appui="Un échange, en visio ou par téléphone, gratuit et sans engagement."
        >
          <BoutonAppel depuis={`pv-${famille}-${ville.slug}-bas`.slice(0, 60)} />
          <Link href={adresse("/contact")} prefetch={false}>
            {"Une question\u00a0? Nous écrire"}
          </Link>
          {pageVille ? (
            <Link href={adresse(pageVille.href)} prefetch={false}>
              {pageVille.ancre}
            </Link>
          ) : null}
        </BandeauNuit>

        <div className="pv-barre">
          <Link
            href={appel}
            prefetch={false}
            className={`p27-btn ${classeEvenementAppel(repereAppel(depuisBarre))}`.trim()}
          >
            {RDV.fr}
          </Link>
        </div>
      </div>
    </CadrePage2027>
  );
}

export { aContenuLocal };
