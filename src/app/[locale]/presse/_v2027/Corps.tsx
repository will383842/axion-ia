/**
 * Salle de presse, corps v2027 : composant SERVEUR, aucun JavaScript client (le bouton « Copier » de la maquette n'est
 * pas repris : le texte à citer est sélectionnable d'un geste). Rendu seulement si `pageNouvelle("presse", locale)`.
 *
 * Preuves réelles seulement : un communiqué par ligne publiée en console (jamais d'exemple), la citation du fondateur,
 * le vrai portrait. Aucun client, avis, cas ni logo de média. Le lien « Ils parlent de nous » n'est PAS rendu tant que
 * la page n'existe pas (décision D5) : à la bascule, une petite PR de liens croisés l'ajoute.
 * CSS : `public/refonte/pages/presse.css` (statique, sous `.p27`).
 */
import {
  Building2,
  Download,
  ExternalLink,
  Euro,
  FileText,
  LayoutGrid,
  Mic,
  Newspaper,
  PenLine,
  ShieldCheck,
  User,
  Video,
  Languages,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { fmtDate } from "@/lib/intl";
import {
  getPublishedPressDossier,
  getPublishedPressReleases,
  type PressDossier,
} from "@/server/press/queries";

import { buildPageImageGraphJsonLd } from "@/lib/seo";
import { PRESS_SPOKESPERSONS } from "@/content/press";

import {
  BanqueImages,
  Etude,
  FiltresCommuniquesForm,
  FormulaireSalle,
  IdentiteLegale,
  Retombees,
  SANS_FILTRE,
  filtreActif,
  type FiltresCommuniques,
} from "./SectionsPlus";
import {
  ACTIONS_HERO_SALLE,
  ACTIONS_PORTE_PAROLE,
  APPEL_FINAL_SALLE,
  CHEMIN,
  CHEMIN_KIT,
  CLE_PAGE,
  COMMUNIQUES_SUITE,
  COMMUNIQUES_VIDE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  DOSSIER_PRESSE,
  FAITS,
  FAQ,
  FILTRES,
  FIL,
  H1,
  HERO_NOTE,
  HERO_PITCH_DEBUT,
  HERO_PITCH_SUITE,
  LEGENDE_PREUVES,
  LEGENDE_PREUVES_SANS_COMMUNIQUE,
  LIRE_COMMUNIQUE,
  LOGOS,
  LOGO_HAUTEUR,
  LOGO_LARGEUR,
  ALT_LOGO_PREUVE,
  PARUTIONS,
  PIED_PRODUCTION,
  PORTE_PAROLE_PLUS,
  TELECHARGER_PDF,
  PREUVES,
  PORTE_PAROLE,
  SURTITRE,
  TITRE_COMMUNIQUES,
  TITRE_FAITS,
  TITRE_FAQ,
  TITRE_PARUTIONS,
  TITRE_PORTE_PAROLE,
  mailto,
  type IconeFait,
  type Parution,
} from "./contenu-2027";
import { jsonLdPorteParole2027, jsonLdPresse2027 } from "./jsonld-2027";
import { Morceaux, typo } from "./Morceaux";

const BASE = "/refonte/pages/presse";

const ICONES: Record<IconeFait, ReactNode> = {
  societe: <Building2 aria-hidden="true" focusable="false" />,
  personne: <User aria-hidden="true" focusable="false" />,
  prestations: <LayoutGrid aria-hidden="true" focusable="false" />,
  prix: <Euro aria-hidden="true" focusable="false" />,
  remboursement: <ShieldCheck aria-hidden="true" focusable="false" />,
  immatriculation: <FileText aria-hidden="true" focusable="false" />,
};

const FORMATS: ReactNode[] = [
  <Languages key="l" aria-hidden="true" focusable="false" />,
  <PenLine key="e" aria-hidden="true" focusable="false" />,
  <Mic key="m" aria-hidden="true" focusable="false" />,
  <Video key="v" aria-hidden="true" focusable="false" />,
];

/** Parutions presse, liens externes. Liste vide : ni titre, ni ancre `#parutions`. */
export function Parutions({ liste = PARUTIONS }: { liste?: ReadonlyArray<Parution> }) {
  if (liste.length === 0) return null;
  return (
    <Section id="parutions" etiquette="t-ip">
      <Titre niveau={2} id="t-ip" texte={TITRE_PARUTIONS} />
      <ul className="pr-parus" role="list">
        {liste.map((x) => (
          <li key={x.href} className="pr-paru">
            <h3 className="pr-sujet">{x.sujet}</h3>
            <a className="pr-dl sec" href={x.href} rel="noopener" aria-label={x.aria}>
              {x.libelle} <ExternalLink aria-hidden="true" focusable="false" />
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** « 850 Ko », « 2,4 Mo ». */
function poids(octets: number): string {
  const mo = octets / (1024 * 1024);
  return mo < 1
    ? `${Math.max(1, Math.round(octets / 1024))}\u00a0Ko`
    : `${mo.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}\u00a0Mo`;
}

/** Dossier de presse publié en console. Aucun dossier : ni titre, ni section. */
function Dossier({ dossier }: { dossier: PressDossier | null }) {
  if (!dossier) return null;
  const d = new Date(`${dossier.date}T12:00:00Z`);
  return (
    <Section fond="sable" id="dossier" etiquette="t-dossier">
      <Titre niveau={2} id="t-dossier" texte={DOSSIER_PRESSE.titre} />
      <div className={dossier.coverUrl ? "pr-dossier avec-couv" : "pr-dossier"}>
        {dossier.coverUrl ? (
          // Fichier déposé en console, servi par une route : hors de l'optimiseur d'images.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="couv"
            src={dossier.coverUrl}
            width={420}
            height={594}
            alt={`Couverture : ${dossier.title}`}
          />
        ) : null}
        <div className="corps">
          <h3>{typo(dossier.title)}</h3>
          <ul className="infos">
            <li>
              <time dateTime={dossier.date}>{fmtDate(d, "fr")}</time>
            </li>
            {dossier.pageCount ? (
              <li>
                {dossier.pageCount} {dossier.pageCount > 1 ? "pages" : "page"}
              </li>
            ) : null}
            {dossier.fileSize ? <li>PDF, {poids(dossier.fileSize)}</li> : null}
          </ul>
          <div className="pr-act">
            <a className="p27-btn" href={dossier.fileUrl} download>
              <Download aria-hidden="true" focusable="false" />
              {DOSSIER_PRESSE.bouton}
            </a>
          </div>
        </div>
      </div>
    </Section>
  );
}

export async function CorpsPresse2027({
  filtres = SANS_FILTRE,
}: { filtres?: FiltresCommuniques } = {}) {
  const actif = filtreActif(filtres);
  const communiques = await getPublishedPressReleases("fr", {
    ...(filtres.region ? { region: filtres.region } : {}),
    ...(filtres.sector ? { sector: filtres.sector } : {}),
    ...(filtres.audience ? { audience: filtres.audience } : {}),
  });
  // Le JSON-LD décrit TOUS les communiqués, quel que soit le filtre affiché.
  const tous = actif ? await getPublishedPressReleases("fr") : communiques;
  // Aucun communiqué publié : ni tuile, ni titre « de lancement », ni filtres, qui ne mèneraient à rien.
  const aucun = tous.length === 0;
  const dernier = [...tous].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  const dossier = await getPublishedPressDossier("fr");
  const porteParole = PRESS_SPOKESPERSONS[0]!.fr;
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd
        graphe={[
          jsonLdPresse2027(tous),
          jsonLdPorteParole2027(),
          // Les nœuds de l'image, à plat : un `@graph` dans un `@graph` n'est pas lu.
          ...(buildPageImageGraphJsonLd({ locale: "fr", path: CHEMIN })?.["@graph"] ?? []),
        ]}
      />

      {/* 1. Héros (maquette) : texte de reprise, « Voir le kit média », note, puis les preuves réelles.
          Le bouton « Copier ce texte » de la maquette exige du JavaScript client : non repris, le texte est sélectionnable. */}
      <Section etiquette="hero-heading">
        <div className="pr-hero">
          <div>
            <FilAriane items={[...FIL]} />
            <p className="pr-surtitre">{SURTITRE}</p>
            <Titre niveau={1} id="hero-heading" large texte={H1} />
            <div className="pr-cit hero-pitch">
              <p id="press-pitch" data-en-bref>
                {HERO_PITCH_DEBUT}
                {HERO_PITCH_SUITE}
              </p>
            </div>
            <div className="pr-act">
              <Link className="p27-btn" href={`/fr${CHEMIN_KIT}`} prefetch={false}>
                {ACTIONS_HERO_SALLE.kit}
              </Link>
            </div>
            <details className="pr-pli pr-note" open>
              <summary>{HERO_NOTE.titre}</summary>
              <p className="pr-cond">{HERO_NOTE.texte}</p>
            </details>
          </div>
          <figure
            className="pr-preuves"
            aria-label={aucun ? LEGENDE_PREUVES_SANS_COMMUNIQUE : LEGENDE_PREUVES}
          >
            <a className="pv pv-portrait" href="#porte-parole">
              <Image
                src={`${BASE}/williams-jullin-visage-600.webp`}
                width={600}
                height={760}
                sizes="(min-width: 900px) 320px, 92vw"
                alt={PORTE_PAROLE.alt}
                priority
              />
              <figcaption>
                <b>{PORTE_PAROLE.nom}</b>
              </figcaption>
            </a>
            <Link className="pv pv-logo" href={`/fr${CHEMIN_KIT}`} prefetch={false}>
              <Image
                src={LOGOS[0]!.fichier}
                width={LOGO_LARGEUR}
                height={LOGO_HAUTEUR}
                alt={ALT_LOGO_PREUVE}
              />
            </Link>
            {dernier ? (
              <a className="pv pv-com" href="#communiques">
                <span className="pv-k">{PREUVES.communique.cle}</span> <b>{typo(dernier.title)}</b>
              </a>
            ) : null}
          </figure>
        </div>
      </Section>

      <Dossier dossier={dossier} />

      {/* 2. Les faits */}
      <Section id="faits" etiquette="t-faits">
        <Titre niveau={2} id="t-faits" texte={TITRE_FAITS} />
        <ul className="pr-faits" aria-label="Faits clés">
          {FAITS.map((f) => (
            <li key={f.icone} className={f.fort ? "pr-fait fort" : "pr-fait"}>
              <span className="ic">{ICONES[f.icone]}</span>
              <b>{f.valeur}</b>
              <span className="t">
                {f.texte}
                {f.lien ? (
                  <>
                    <br />
                    <Link href={`/fr${f.lien.href}`} prefetch={false}>
                      {f.lien.libelle}
                    </Link>
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
        {await IdentiteLegale()}
      </Section>

      {/* 4. Communiqués : ceux publiés en console, du plus récent au plus ancien */}
      <Section fond="sable" id="communiques" etiquette="t-com">
        <Titre niveau={2} id="t-com" texte={TITRE_COMMUNIQUES} />
        {aucun ? null : <FiltresCommuniquesForm actif={filtres} />}
        {actif && !aucun && communiques.length === 0 ? (
          <p className="pr-cond">{FILTRES.aucunResultat}</p>
        ) : null}
        {[...communiques]
          .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
          .map((c) => {
            const d = new Date(`${c.publishedAt}T12:00:00Z`);
            return (
              <article key={c.slug} className="pr-com" aria-labelledby={`com-${c.slug}`}>
                <div className="date">
                  <span className="jour">{d.getUTCDate()}</span>
                  <span className="mois">{fmtDate(d, "fr").replace(/^\d+(?:er)?\s/, "")}</span>
                </div>
                <div className="corps">
                  <h3 id={`com-${c.slug}`}>{typo(c.title)}</h3>
                  {c.dek ? <p>{c.dek}</p> : null}
                  <div className="pr-act">
                    <Link className="p27-btn" href={`/fr${CHEMIN}/${c.slug}`} prefetch={false}>
                      {LIRE_COMMUNIQUE}
                    </Link>
                    {c.pdfUrl ? (
                      <a className="pr-btn2" href={c.pdfUrl} download>
                        <Download aria-hidden="true" focusable="false" />
                        {TELECHARGER_PDF}
                      </a>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        <p className="pr-cond">
          Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
        </p>
        <p className="pr-vide">
          <Newspaper aria-hidden="true" focusable="false" />
          <span>{aucun ? COMMUNIQUES_VIDE : COMMUNIQUES_SUITE}</span>
        </p>
      </Section>

      {/* 5. Porte-parole */}
      <Section fond="encre" id="porte-parole" etiquette="t-pp">
        <Titre niveau={2} id="t-pp" texte={TITRE_PORTE_PAROLE} />
        <div className="pr-pp">
          <div className="pr-arche">
            <Image
              src={`${BASE}/williams-jullin-visage-600.webp`}
              width={600}
              height={760}
              sizes="(min-width: 900px) 280px, 70vw"
              alt={PORTE_PAROLE.alt}
              loading="lazy"
            />
          </div>
          <div>
            <p className="pr-nom">{PORTE_PAROLE.nom}</p>
            <p className="pr-role">{PORTE_PAROLE.role}</p>
            <p className="pr-bio">{porteParole.bio}</p>
            <blockquote>
              <p>« {PORTE_PAROLE.citation} »</p>
            </blockquote>
            <ul className="pr-puces">
              {PORTE_PAROLE.formats.map((f, i) => (
                <li key={f}>
                  {FORMATS[i]}
                  {f}
                </li>
              ))}
            </ul>
            <p className="pr-meta">
              <b>{PORTE_PAROLE_PLUS.langues}</b>
              {PORTE_PAROLE_PLUS.langueCodes.join(" · ")}
            </p>
            <p className="pr-meta">
              <b>{PORTE_PAROLE_PLUS.expertise}</b>
            </p>
            <ul className="pr-puces">
              {PORTE_PAROLE_PLUS.expertises.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            <div className="pr-act">
              <a className="p27-btn" href={mailto("Demande d’interview")}>
                {ACTIONS_PORTE_PAROLE.interview}
              </a>
              <a className="pr-btn2" href={PORTE_PAROLE_PLUS.portraitFichier} download>
                <Download aria-hidden="true" focusable="false" />
                {PORTE_PAROLE_PLUS.telecharger}
              </a>
              <a className="pr-lien-ext" href={PORTE_PAROLE_PLUS.linkedinUrl} rel="noopener">
                {PORTE_PAROLE_PLUS.linkedin}
              </a>
              <Link className="pr-btn2" href="/fr/equipe/williams" prefetch={false}>
                {ACTIONS_PORTE_PAROLE.fiche}
              </Link>
            </div>
            <p className="pr-cond">{PORTE_PAROLE_PLUS.mention}</p>
          </div>
        </div>
      </Section>

      {/* 5b. Ce que la presse a publié : absente tant que la liste est vide */}
      <Parutions />

      {await Retombees()}

      {await Etude()}

      {/* 6. Questions des journalistes (texte visible ; pas de FAQPage, décision de la fiche SEO) */}
      <Section fond="sable" id="faq" etiquette="t-faq">
        <div className="pr-faq-g">
          <Titre niveau={2} id="t-faq" texte={TITRE_FAQ} />
          <div className="p27-faq pr-faq-w">
            {FAQ.map((x, i) => (
              <details key={x.q} name="faq-presse" open={i === 0}>
                <summary data-faq-q>{x.q}</summary>
                <p className="p27-rep" data-faq-a>
                  <Morceaux liste={x.r} />
                </p>
              </details>
            ))}
          </div>
        </div>
      </Section>

      {await BanqueImages()}

      <FormulaireSalle />

      {/* 7. Appel final (maquette) : une question, une seule action */}
      <Section fond="encre" id="appel-final" etiquette="t-final">
        <div className="pr-final">
          <Titre niveau={2} id="t-final" texte={APPEL_FINAL_SALLE.titre} />
          <p>{APPEL_FINAL_SALLE.appui}</p>
          <div className="pr-act">
            <a className="p27-btn" href={mailto(APPEL_FINAL_SALLE.objet)}>
              {APPEL_FINAL_SALLE.bouton}
            </a>
          </div>
          <p className="pr-cond pr-micro">{APPEL_FINAL_SALLE.micro}</p>
          <p className="pr-cond pr-prod">
            {PIED_PRODUCTION.avant}
            <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.{" "}
            <Link href={`/fr${PIED_PRODUCTION.lien.href}`} prefetch={false}>
              {PIED_PRODUCTION.lien.texte}
            </Link>
          </p>
        </div>
      </Section>
    </CadrePage2027>
  );
}
