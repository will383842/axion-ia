/**
 * `/implementation/par-fonction/<slug>` v2027 (gabarit des huit fonctions). Idée visuelle propre à la page : LA
 * CORBEILLE DU MATIN. Le héros est un bloc-notes à spirale posé de biais, les premières tâches de la fonction déjà
 * cochées ; l'aplat du héros suit la teinte de la fonction ; le nombre de tâches est écrit en géant.
 * Serveur seulement. Feuille : `implementation-fonction.css`.
 */
import Link from "next/link";
import { notFound } from "next/navigation";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  CHEMIN_FONCTION,
  CHEMIN_HUB,
  FONCTIONS,
  HUB,
  LIEN_DEVIS,
  LIENS_OFFRES,
  PHRASE_AUTRE_TACHE,
  faqFonction,
  fonctionParSlug,
  type FonctionV2027,
} from "../../../_v2027/contenu-2027";
import { cheminFonction, grapheFonction } from "../../../_v2027/jsonld-2027";
import { Picto } from "../../../_v2027/pictos";
import {
  CartesImp,
  EnBref,
  FaqImp,
  FeuillesImp,
  FinImp,
  HeroImp,
  Raccord,
  VoisinesImp,
} from "../../../_v2027/famille/kit";

/** Nombre de tâches écrites sur le bloc-notes du héros (les premières de la fonction). */
const LIGNES_BLOC = 4;

function Coche() {
  return (
    <svg className="fn-coche" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <circle cx="14" cy="14" r="13" style={{ fill: "var(--color-pep-vert)" }} />
      <path
        d="M8 14.5l4 4 8-9"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: "var(--color-paper)" }}
      />
    </svg>
  );
}

/** Bloc-notes à spirale : les premières tâches, cochées ; l'étiquette reprend la fin de la scène. */
function BlocNotes({ f }: { f: FonctionV2027 }) {
  return (
    <div className="fn-bloc" aria-hidden="true">
      <span className="fn-rond" />
      <div className="fn-feuille">
        <span className="fn-spirale">
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} />
          ))}
        </span>
        <span className="fn-tete">
          <Picto nom={f.icone} />
          {f.nom}
        </span>
        <ul>
          {f.tuiles.slice(0, LIGNES_BLOC).map((t) => (
            <li key={t.titre}>
              <Coche />
              <span>{t.titre}</span>
            </li>
          ))}
        </ul>
      </div>
      <span className="fn-etq">
        <Picto nom="t-shield" />
        {f.scene[2]?.[1]}
      </span>
    </div>
  );
}

export function CorpsFonctionImp2027({ slug }: { slug: string }) {
  const f = fonctionParSlug(slug);
  if (!f) notFound();
  const morceaux = PHRASE_AUTRE_TACHE.split(LIEN_DEVIS.libelle);
  return (
    <CadrePage2027 cle="mise-en-place-fonction">
      <FeuillesImp page="fonction" />
      <JsonLd graphe={grapheFonction(f)} />
      <div className={`fn fn-${f.teinte}`}>
        <HeroImp
          fil={[
            { nom: "Accueil", href: "/" },
            { nom: HUB.nomFil, href: CHEMIN_HUB },
            { nom: f.nom, href: cheminFonction(f.slug) },
          ]}
          titre={f.h1}
          appui={f.appui}
          depuis={`mise-en-place-${f.slug}-hero`}
          visuel={<BlocNotes f={f} />}
        />
        <EnBref texte={f.enBref} />

        <Section id="installe" etiquette="t-inst">
          <div className="fn-tete-b">
            <div>
              <Titre
                niveau={2}
                large
                id="t-inst"
                texte={{ avant: "Ce que l’IA ", accent: "prépare", apres: ` ${f.contexte}` }}
              />
              <p className="imp-lead">Vous validez ce que l’IA prépare.</p>
              <p className="fn-coches">
                {f.coches.map((c) => (
                  <i key={c}>{c}</i>
                ))}
              </p>
            </div>
            <p className="fn-geant" aria-hidden="true">
              <b>{f.tuiles.length}</b>
              <span>tâches</span>
            </p>
          </div>
          <CartesImp items={f.tuiles} variante="bento" classe="fn-tuiles" />
        </Section>

        <Raccord de="ivoire" vers="mocha" forme="biais" />
        <Section id="exemple" etiquette="t-ex" fond="mocha">
          <figure className="fn-ex">
            <figcaption id="t-ex">
              <span className="imp-ex">Exemple fictif</span>
            </figcaption>
            <ol className="fn-scene">
              {f.scene.map(([icone, texte]) => (
                <li key={texte}>
                  <span aria-hidden="true">
                    <Picto nom={icone} />
                  </span>
                  {texte}
                </li>
              ))}
            </ol>
            <div className="fn-aa">
              <p className="fn-recu">
                <b>{f.exemple.recu}</b>
                {f.exemple.detail}
              </p>
              <span className="fn-fl" aria-hidden="true">
                <Picto nom="i-arrow" />
              </span>
              <p className="fn-prep">
                <b>{f.exemple.prepare}</b>
                {f.exemple.texte}
                <span className="fn-etat">
                  <Picto nom="t-shield" />
                  {f.exemple.etat}
                </span>
              </p>
            </div>
          </figure>
        </Section>
        <Raccord de="mocha" vers="ivoire" forme="vague" />

        <FaqImp
          id={`faq-${f.slug}`}
          titre={f.h2Faq}
          questions={faqFonction(f)}
          apresDerniere={
            morceaux.length === 2 ? (
              <p className="fn-devis">
                {morceaux[0]}
                <Link href={LIEN_DEVIS.href} prefetch={false}>
                  {LIEN_DEVIS.libelle}
                </Link>
                {morceaux[1]}
              </p>
            ) : null
          }
        />

        <VoisinesImp
          titre={{ avant: "L’IA dans vos autres ", accent: "fonctions" }}
          etiquette="Autres pages de la mise en place"
          liens={FONCTIONS.filter((x) => x.slug !== f.slug).map((v) => ({
            href: `/fr${CHEMIN_FONCTION}/${v.slug}`,
            nom: v.nom,
            icone: v.icone,
          }))}
          tous={{ href: `/fr${CHEMIN_FONCTION}`, nom: "Toutes les fonctions" }}
        />
        <FinImp titre={f.fin} depuis={`mise-en-place-${f.slug}-fin`} liens={LIENS_OFFRES} />
      </div>
    </CadrePage2027>
  );
}
