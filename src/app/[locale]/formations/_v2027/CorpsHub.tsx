import Image from "next/image";
import Link from "next/link";
import { AffichesDeLaPage } from "@/components/affiches/AffichesDeLaPage";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";
import {
  getFormationV2,
  getFormationsV2ByCategorie,
  getSeminairesV2,
} from "@/content/formations/catalog-v2";
import { VillesOffre2027 } from "@/components/pages-2027/maillage/VillesOffre2027";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FaqRetrouvee } from "@/components/pages-2027/socle/FaqRetrouvee";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  APPUI_FIN,
  DATE_MAJ_2027,
  DATE_MAJ_2027_LISIBLE,
  FAQ_HUB,
  GENERALES,
  HUB,
  HUB_SECTIONS,
  METIERS,
  NB_GENERALES,
  NB_METIERS,
  NB_SECTEURS,
  REGULIER_APPUI,
  SECTEURS,
  SEMINAIRE_APPUI,
  SEMINAIRE_GRAND,
  SEMINAIRE_SLUG,
} from "./contenu-2027";
import { ImagesGalerieService } from "@/components/galerie/ImagesGalerieService";
import { fichesGaleriePourService } from "@/server/image-bank/liens-croises";
import { nomPublic } from "./fiche-donnees";
import { Fleche, Icone, SpriteFormations } from "./Icone";
import { grapheHub2027 } from "./jsonld-2027";
import { FAQ_RETROUVEE_FORMATIONS, SUJET_FAQ_RETROUVEE_FORMATIONS } from "./faq-retrouvee-hub-2027";

const VISUEL_HUB = "/refonte/pages/formations/carte-formations.svg";

const href = (slug: string) => `/fr/formations/${slug}`;

/** Hub /fr/formations v2027 : composant serveur, aucun JavaScript client. */
export async function CorpsFormations2027() {
  const fichesGalerie = await fichesGaleriePourService(["interventions"]);
  const generales = getFormationsV2ByCategorie("generale");
  const metiers = getFormationsV2ByCategorie("metier");
  const secteurs = getFormationsV2ByCategorie("secteur");
  const seminaire = getSeminairesV2()[0] ?? getFormationV2(SEMINAIRE_SLUG);
  return (
    <CadrePage2027 cle="formations">
      <FeuillePage2027 cle="formations" />
      <SpriteFormations />
      <section className="fm-hero" aria-labelledby="fm-h1">
        <div className="p27-in fm-hero-in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: HUB.nom, href: "/formations" },
              ]}
            />
            <h1 className="p27-h p27-h--1" id="fm-h1">
              {HUB.titre.avant}
              <span className="fm-soul">
                <em className="p27-acc">{HUB.titre.accent}</em>
                <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
                  <path
                    d="M3 9C30 3 60 12 100 6S170 4 197 8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </span>
              {HUB.titre.apres}
            </h1>
            <p className="fm-appui">{HUB.appui}</p>
            <p className="fm-appui-long" data-en-bref>
              {HUB.enBref}
            </p>
            <div className="fm-act">
              <BoutonAppel depuis="formations" micro classe="btn-p p27-btn" fleche={<Fleche />} />
            </div>
          </div>
          <figure className="fm-vis">
            <Image
              src={VISUEL_HUB}
              alt={HUB.altVisuel}
              width={480}
              height={320}
              unoptimized
              priority
              fetchPriority="high"
            />
            <nav className="fm-fan" aria-label="Les trois familles de formations">
              <a href="#generales">
                <Icone nom="etincelle" />
                <span>
                  <b>{NB_GENERALES}</b>
                  <br />
                  Générales
                </span>
              </a>
              <a href="#metiers">
                <Icone nom="equipe" />
                <span>
                  <b>{NB_METIERS}</b>
                  <br />
                  Métiers
                </span>
              </a>
              <a href="#secteurs">
                <Icone nom="eclair" />
                <span>
                  <b>{NB_SECTEURS}</b>
                  <br />
                  Secteurs
                </span>
              </a>
            </nav>
          </figure>
        </div>
      </section>

      <Section id="commencer" etiquette="t-com">
        <Titre niveau={2} texte={HUB_SECTIONS.commencer} large id="t-com" />
        <div className="fm-voie">
          <div className="fm-etape fm-etape--a">
            <span className="fm-k">D’abord</span>
            <h3 className="fm-t">
              <Link className="fm-cov" href="/fr/journee-ia" prefetch={false}>
                La Journée IA
              </Link>
            </h3>
            <p className="fm-d">Audit, puis formation.</p>
            <p className="fm-mini">
              <span>Matin · audit</span>
              <span>Après-midi · formation</span>
            </p>
          </div>
          <span className="fm-fleche" aria-hidden="true">
            <Fleche />
          </span>
          <div className="fm-etape fm-etape--b">
            <span className="fm-k">Ensuite</span>
            <h3 className="fm-t">
              <a className="fm-cov" href="#generales">
                Votre formation IA
              </a>
            </h3>
            <p className="fm-d">Une par besoin.</p>
          </div>
        </div>
      </Section>

      <AffichesDeLaPage chemin="/formations" />

      <Section fond="sable" id="generales" etiquette="t-gen">
        <Titre niveau={2} texte={HUB_SECTIONS.generales} large id="t-gen" />
        <div className="fm-grid4">
          {generales.map((f, i) => {
            const g = GENERALES[f.slugFr];
            return (
              <div className={`fm-g fm-g--${i + 1}`} key={f.slugFr}>
                <span className="fm-pic">
                  <Icone nom={g?.icone ?? "etincelle"} />
                </span>
                <span className="fm-pill">{g?.pastille ?? "Formation"}</span>
                <h3 className="fm-n">
                  <Link className="fm-cov" href={href(f.slugFr)} prefetch={false}>
                    {nomPublic(f)}
                  </Link>
                </h3>
                {g ? <p className="fm-b">{g.appui}</p> : null}
                <span className="fm-go" aria-hidden="true">
                  <Fleche />
                </span>
              </div>
            );
          })}
        </div>
      </Section>

      <Section fond="mocha" id="metiers" etiquette="t-met">
        <Titre niveau={2} texte={HUB_SECTIONS.metiers} id="t-met" />
        <ul className="fm-ronds">
          {metiers.map((f) => (
            <li key={f.slugFr}>
              <Link
                className="fm-r"
                href={href(f.slugFr)}
                prefetch={false}
                aria-label={`Formation IA ${METIERS[f.slugFr]?.nom ?? f.titreFr}`}
              >
                <span className="fm-pic">
                  <Icone nom={METIERS[f.slugFr]?.icone ?? "equipe"} />
                </span>
                <span className="fm-n">{METIERS[f.slugFr]?.nom ?? f.axeLabelFr ?? f.titreFr}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="fm-tous">
          <Link className="btn-p clair" href="/fr/formations/metiers" prefetch={false}>
            Tous les métiers <Fleche />
          </Link>
        </p>
      </Section>

      <Section fond="safran" id="secteurs" etiquette="t-sec">
        <Titre niveau={2} texte={HUB_SECTIONS.secteurs} id="t-sec" />
        <ul className="fm-tags">
          {secteurs.map((f) => (
            <li key={f.slugFr}>
              <Link
                className="fm-tag"
                href={href(f.slugFr)}
                prefetch={false}
                aria-label={`Formation IA ${SECTEURS[f.slugFr]?.nom ?? f.titreFr}`}
              >
                <Icone nom={SECTEURS[f.slugFr]?.icone ?? "bouclier"} />
                <span>{SECTEURS[f.slugFr]?.nom ?? f.axeLabelFr ?? f.titreFr}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="fm-tous">
          <Link className="btn-p" href="/fr/formations/secteurs" prefetch={false}>
            Tous les secteurs <Fleche />
          </Link>
        </p>
      </Section>

      <Section fond="brique" id="duree" etiquette="t-dur">
        <h2 className="p27-h p27-h--2" id="t-dur">
          Séminaire IA et <span className="fm-nw">rendez-vous</span>{" "}
          <em className="p27-acc">réguliers</em>
        </h2>
        <div className="fm-duo">
          <div className="fm-dd">
            <span className="fm-big">
              {SEMINAIRE_GRAND} <small>personnes</small>
            </span>
            <h3 className="fm-n">
              <Link
                className="fm-cov"
                href={href(seminaire?.slugFr ?? SEMINAIRE_SLUG)}
                prefetch={false}
              >
                Le séminaire IA
              </Link>
            </h3>
            <p className="fm-d">{SEMINAIRE_APPUI}</p>
            <span className="fm-go" aria-hidden="true">
              <Fleche />
            </span>
          </div>
          <div className="fm-dd fm-dd--reg">
            <span className="fm-big">Régulier</span>
            <h3 className="fm-n">
              Le <span className="fm-nw">rendez-vous</span> régulier
            </h3>
            <p className="fm-d">{REGULIER_APPUI}</p>
            <Link
              className={`fm-go-l ${classeEvenementAppel("formations-regulier")}`}
              href="/fr/appel"
              prefetch={false}
            >
              En parler lors d’un appel <Fleche />
            </Link>
          </div>
        </div>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} texte={HUB_SECTIONS.faq} large id="t-faq" />
        <Faq
          id="faq-formations"
          questions={FAQ_HUB}
          jsonLd
          autresApres={3}
          enPlus={FAQ_RETROUVEE_FORMATIONS}
        />
        <p className="fm-maj">
          Page mise à jour le <time dateTime={DATE_MAJ_2027}>{DATE_MAJ_2027_LISIBLE}</time> ·{" "}
          <Link href="/fr/equipe/williams" prefetch={false}>
            Williams Jullin
          </Link>
          , fondateur d’Axion-IA.com
        </p>
      </Section>

      <VillesOffre2027 famille="interventions" />
      <ImagesGalerieService
        fiches={fichesGalerie}
        titre={{ avant: "La formation IA en entreprise, ", accent: "en images" }}
        fond="sable"
      />
      <BandeauNuit titre={HUB_SECTIONS.fin} appui={APPUI_FIN} classe="fm-nuit">
        <BoutonAppel depuis="formations-fin" classe="btn-p clair p27-btn" fleche={<Fleche />} />
        <Link href="/fr/contact" prefetch={false}>
          Une question ? Nous écrire
        </Link>
        <nav className="fm-liens" aria-label="Pour aller plus loin">
          <Link href="/fr/journee-ia" prefetch={false}>
            La Journée IA
          </Link>
          <Link href="/fr/tarifs" prefetch={false}>
            Les tarifs
          </Link>
          <Link href="/fr/faq/ai-act-2026" prefetch={false}>
            Former vos équipes à bien utiliser l’IA
          </Link>
        </nav>
      </BandeauNuit>
      <FaqRetrouvee sujet={SUJET_FAQ_RETROUVEE_FORMATIONS} questions={FAQ_RETROUVEE_FORMATIONS} />
      <JsonLd graphe={grapheHub2027()} />
    </CadrePage2027>
  );
}
