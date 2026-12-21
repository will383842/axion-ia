/**
 * Hub « L'équipe » v2027, corps SERVEUR : aucun JavaScript client. Rendu seulement si `pageNouvelle("equipe-hub", locale)`
 * (aperçu admin, ou clé à « nouvelle »). Les données (personnes, carte) sont lues par `page.tsx` et passées en propriétés :
 * ce fichier ne lit ni base ni cache. La carte de France est le composant existant (`CarteHub`), non modifié, posé par la page.
 * CSS : `public/refonte/pages/equipe.css` (fichier statique, sous `.p27`). Mobile et ordinateur : deux mises en page
 * (liste de rangées au téléphone, grille d'arches sur grand écran), un seul balisage de personnes.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { photoConsentie } from "@/components/equipe/hub-maquette/roles";
import { WILLIAMS_PHOTO } from "@/lib/seo/williams-person";
import { FOUNDER } from "@/lib/brand";
import type { FichePublique } from "@/lib/equipe";
import { libelleRole } from "@/lib/equipe/libelle-role";
import { buildEquipeHubJsonLd } from "@/lib/seo/equipe-hub-jsonld";
import {
  HUB_REPONSE,
  HUB_STATUT_LIGNE,
  HUB_TRANSPARENCE_TEXTE,
  HUB_TRAVAIL_ETAPES,
  HUB_TRAVAIL_INTRO,
} from "@/content/equipe/hub";

import {
  CARRIERES,
  CARTE,
  CLE_PAGE,
  DIRIGEANT,
  FAQ,
  FAQ_ID,
  FAQ_TITRE,
  FICHE_FONDATEUR,
  FIL,
  H1,
  LEAD_COURT,
  LIBELLE_APPEL,
  LIBELLE_CARTE,
  METHODE,
  PERSONNES,
  REJOINDRE,
  REJOINDRE_BLOC,
  REJOINDRE_TEXTE,
  RESERVATION,
  SURTITRE,
} from "./contenu-2027";

export interface GroupeEquipe2027 {
  id: string;
  libellePluriel: string;
  fiches: ReadonlyArray<FichePublique>;
}

export interface DonneesEquipe2027 {
  groupes: ReadonlyArray<GroupeEquipe2027>;
  nbCollaborateurs: number;
  nbVilles: number;
  /** `CarteHub` déjà rendue par la page (composant existant), ou rien si aucun point n'est placé. */
  carte: ReactNode | null;
  indexables: ReadonlyArray<{ slug: string; estDirigeantPrincipal: boolean }>;
  /** `AAAA-MM-JJ` : la plus récente des fiches listées (`dateMajHub`). */
  dateMaj?: string;
}

/** Visage : photo consentie (variante carrée), sinon initiales sur fond de couleur. Dimensions fixes : aucun décalage. */
function Visage({ fiche }: { fiche: FichePublique }) {
  const photo = photoConsentie(fiche);
  if (photo) {
    const v = photo.variantes;
    return (
      <picture>
        {v ? <source type="image/avif" srcSet={v.carre256Avif} /> : null}
        {v ? <source type="image/webp" srcSet={v.carre256} /> : null}
        <img
          src={v ? v.carre256 : photo.src}
          width={256}
          height={256}
          alt=""
          loading="lazy"
          decoding="async"
        />
      </picture>
    );
  }
  return (
    <span className="eq-ini" aria-hidden="true">
      {fiche.initiales}
    </span>
  );
}

function CartePersonne({ fiche }: { fiche: FichePublique }) {
  const phrase = fiche.ligneCarte ?? (fiche.categorie === "apporteur" ? "" : fiche.fonction);
  return (
    <li className="eq-pers">
      <Link
        className="eq-lien"
        href={`/fr/equipe/${fiche.slug}`}
        prefetch={false}
        data-accord={fiche.accord}
      >
        <span className="eq-vis">
          <Visage fiche={fiche} />
        </span>
        <span className="eq-txt">
          <span className="eq-nom">{fiche.nom}</span>
          <span className="eq-role">{libelleRole(fiche)}</span>
          {phrase ? <span className="eq-phr">{phrase}</span> : null}
        </span>
        <span className="eq-voir" aria-hidden="true">
          →
        </span>
      </Link>
    </li>
  );
}

export function CorpsEquipe2027({ donnees }: { donnees: DonneesEquipe2027 }) {
  const { groupes, nbCollaborateurs, nbVilles, carte, indexables, dateMaj } = donnees;
  // Le fil d'Ariane (`FilAriane`) émet déjà le BreadcrumbList : jamais deux sur la même page.
  // Le FAQPage est construit par `Faq` depuis la liste v2027 (texte visible = JSON-LD) : celui de l'ancien hub est retiré.
  const graphe = buildEquipeHubJsonLd(indexables, dateMaj).filter(
    (g) => g["@type"] !== "BreadcrumbList" && g["@type"] !== "FAQPage",
  );

  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="equipe" />
      <JsonLd graphe={graphe} />

      {/* 1. Premier écran */}
      <section className="eq-hero" aria-labelledby="eq-h1">
        <div className="p27-in">
          <FilAriane items={FIL} />
          <p className="eq-kick">{SURTITRE}</p>
          <Titre niveau={1} id="eq-h1" texte={H1} />
          <p className="eq-lead" data-hub-reponse data-en-bref>
            <span className="eq-m">{LEAD_COURT}</span>
            <span className="eq-d">{HUB_REPONSE}</span>
          </p>
          <ul className="eq-chiffres" aria-label="L’équipe en chiffres">
            {nbCollaborateurs > 0 ? (
              <li>
                <b>{nbCollaborateurs}</b>{" "}
                {nbCollaborateurs > 1 ? "collaborateurs" : "collaborateur"}
              </li>
            ) : null}
            {nbVilles > 0 ? (
              <li>
                <b>{nbVilles}</b> {nbVilles > 1 ? "villes" : "ville"}
              </li>
            ) : null}
          </ul>
          <div className="eq-actions">
            <Link className="p27-btn" href={RESERVATION} prefetch={false}>
              {LIBELLE_APPEL}
            </Link>
            {carte ? (
              <a className="p27-btn p27-btn--contour" href="#eq-carte">
                {LIBELLE_CARTE}
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* 2. La carte de France (composant existant) */}
      {carte ? (
        <Section fond="mocha" id="eq-carte" etiquette="eq-carte-t">
          <Titre niveau={2} id="eq-carte-t" texte={CARTE.titre} />
          <p className="eq-intro eq-m">{CARTE.court}</p>
          <div className="eq-carte">{carte}</div>
        </Section>
      ) : null}

      {/* 3. Les personnes */}
      <Section fond="sable" id="eq-personnes" etiquette="eq-personnes-t">
        <Titre niveau={2} id="eq-personnes-t" texte={PERSONNES.titre} />
        <p className="eq-intro eq-m">{PERSONNES.court}</p>
        {groupes.map((g) => (
          <div className="eq-groupe" key={g.id}>
            <Titre niveau={3} texte={g.libellePluriel} />
            <ul className="eq-liste">
              {g.fiches.map((f) => (
                <CartePersonne key={f.slug} fiche={f} />
              ))}
            </ul>
          </div>
        ))}
      </Section>

      {/* 4. Qui dirige */}
      <Section fond="peche" id="eq-dirige" etiquette="eq-dirige-t">
        <div className="eq-dir">
          <div className="eq-dir-vis">
            {/* eslint-disable-next-line @next/next/no-img-element -- portrait publié, dimensions fixées */}
            <img
              src={WILLIAMS_PHOTO}
              width={720}
              height={720}
              alt={`Portrait de ${FOUNDER.fullName}, fondateur et dirigeant d’Axion-IA.com`}
              loading="lazy"
              decoding="async"
            />
            <span className="eq-etq">{DIRIGEANT.etiquette}</span>
          </div>
          <div>
            <Titre niveau={2} id="eq-dirige-t" texte={DIRIGEANT.titre} />
            <p className="eq-dir-nom">{FOUNDER.fullName}</p>
            <p className="eq-dir-fonc">{FOUNDER.jobTitleFr}</p>
            <p>{DIRIGEANT.texte}</p>
            <Link className="p27-btn" href={FICHE_FONDATEUR} prefetch={false}>
              {DIRIGEANT.lien}
            </Link>
          </div>
        </div>
      </Section>

      {/* 5. Méthode */}
      <Section id="eq-methode" etiquette="eq-methode-t">
        <Titre niveau={2} id="eq-methode-t" texte={METHODE.titre} />
        <p className="eq-intro eq-m">{METHODE.court}</p>
        <p className="eq-intro eq-d">{HUB_TRAVAIL_INTRO}</p>
        <ol className="eq-etapes">
          {HUB_TRAVAIL_ETAPES.map((e, i) => (
            <li key={e.titre}>
              <span className="eq-num" aria-hidden="true">
                {i + 1}
              </span>
              <b>{e.titre}</b>
              <span>{e.texte}</span>
            </li>
          ))}
        </ol>
      </Section>

      {/* 6. Rejoindre */}
      <Section fond="brique" id="eq-rejoindre" etiquette="eq-rejoindre-t">
        <Titre niveau={2} id="eq-rejoindre-t" texte={REJOINDRE_BLOC.titre} />
        <p className="eq-d">{REJOINDRE_TEXTE}</p>
        <div className="eq-actions">
          <Link className="p27-btn eq-btn-clair" href={REJOINDRE} prefetch={false}>
            {REJOINDRE_BLOC.collaborateur}
          </Link>
          <Link className="eq-lien-clair" href={CARRIERES} prefetch={false}>
            {REJOINDRE_BLOC.carrieres}
          </Link>
        </div>
      </Section>

      {/* 7. Questions (FAQPage émis par `Faq`) */}
      <Section id="eq-faq" etiquette="eq-faq-t">
        <Titre niveau={2} id="eq-faq-t" texte={FAQ_TITRE} />
        <Faq id={FAQ_ID} questions={FAQ} />
        <p className="p27-micro">{HUB_STATUT_LIGNE}</p>
        <p className="p27-micro">{HUB_TRANSPARENCE_TEXTE}</p>
      </Section>
    </CadrePage2027>
  );
}
