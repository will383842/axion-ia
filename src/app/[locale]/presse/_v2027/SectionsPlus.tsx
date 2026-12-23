/**
 * Sections reprises de l'ancienne salle de presse (allumage 21/12/2026). Composants SERVEUR, aucun JavaScript client.
 * Chaque section lit ses données à la source (étude, retombées, banque d'images, kit en console) et se tait quand il n'y a
 * rien de réel à montrer. Jamais de délai de réponse affiché.
 */
import { ArrowRight, Download, ExternalLink, FileText, Mail } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { PressImageCarousel } from "@/components/sections/PressImageCarousel";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  BAROMETER_INSIGHT_KEYS,
  STUDY_LICENSE_LABEL,
  STUDY_LICENSE_URL,
} from "@/content/observatoire/study";
import { REGIONS } from "@/content/regions";
import { KB_SECTOR_TAGS } from "@/content/knowledge/sector-tags";
import { fmtDate } from "@/lib/intl";
import { SITE_URL } from "@/lib/seo";
import { resolveLegalIdentity } from "@/lib/legal-identity";
import { readLatestSnapshot } from "@/server/observatoire/snapshot";
import { getPublishedMediaCoverage } from "@/server/press/media-coverage-queries";
import { getPressGalleryImages, getPublishedPressMedia } from "@/server/press/queries";

import {
  BANQUE,
  CHEMIN,
  CONTACT_CONFIDENTIALITE,
  CONTACT_PUCES,
  COUVERTURE,
  DOCUMENTS_KIT,
  EMAIL_PRESSE,
  ETUDE,
  FAITS_LEGAUX,
  FILTRES,
  FORMULAIRE_SALLE,
  mailto,
} from "./contenu-2027";

function Fleche() {
  return <ArrowRight className="pr-chev" aria-hidden="true" focusable="false" />;
}

// ── Filtres des communiqués ─────────────────────────────────────────────────────────────────────────────────────────

export interface FiltresCommuniques {
  region: string;
  sector: string;
  audience: "" | "GENERAL" | "FOUNDER";
}
export const SANS_FILTRE: FiltresCommuniques = { region: "", sector: "", audience: "" };

const un = (v: string | string[] | undefined): string =>
  (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

/** Lit les filtres de l'adresse ; une valeur inconnue des listes de référence est ignorée. */
export function lireFiltres(sp: Record<string, string | string[] | undefined>): FiltresCommuniques {
  const region = un(sp.region);
  const sector = un(sp.sector);
  const audience = un(sp.audience);
  return {
    region: REGIONS.some((r) => r.type === "metropole" && r.slug === region) ? region : "",
    sector: KB_SECTOR_TAGS.some((s) => s.slug === sector) ? sector : "",
    audience: audience === "GENERAL" || audience === "FOUNDER" ? audience : "",
  };
}
export const filtreActif = (f: FiltresCommuniques): boolean =>
  Boolean(f.region || f.sector || f.audience);

export function FiltresCommuniquesForm({ actif }: { actif: FiltresCommuniques }) {
  return (
    <form
      method="get"
      action={`/fr${CHEMIN}#communiques`}
      className="pr-filtres"
      aria-label={FILTRES.titre}
    >
      <label>
        <span>{FILTRES.region}</span>
        <select name="region" defaultValue={actif.region}>
          <option value="">{FILTRES.toutesRegions}</option>
          {REGIONS.filter((r) => r.type === "metropole").map((r) => (
            <option key={r.slug} value={r.slug}>
              {r.nameFr}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{FILTRES.secteur}</span>
        <select name="sector" defaultValue={actif.sector}>
          <option value="">{FILTRES.tousSecteurs}</option>
          {KB_SECTOR_TAGS.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.labelFr}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{FILTRES.audience}</span>
        <select name="audience" defaultValue={actif.audience}>
          <option value="">{FILTRES.toutesAudiences}</option>
          <option value="GENERAL">{FILTRES.audienceGenerale}</option>
          <option value="FOUNDER">{FILTRES.audienceFondateur}</option>
        </select>
      </label>
      <div className="pr-act">
        <button type="submit" className="p27-btn">
          {FILTRES.appliquer}
        </button>
        {filtreActif(actif) ? (
          <Link className="pr-btn2" href={`/fr${CHEMIN}#communiques`} prefetch={false}>
            {FILTRES.reinitialiser}
          </Link>
        ) : null}
      </div>
    </form>
  );
}

// ── Identité légale (même source que les mentions légales ; chaque ligne seulement si elle est renseignée) ───────────

export async function IdentiteLegale() {
  const legal = await resolveLegalIdentity();
  // La raison sociale n'est pas écrite ici : elle ne figure que dans les mentions légales et les CGV (S11).
  const lignes: Array<{ cle: string; valeur: string }> = [];
  if (legal.rcsVille && legal.siren) {
    lignes.push({
      cle: FAITS_LEGAUX.immatriculation,
      valeur: `RCS ${legal.rcsVille} · ${FAITS_LEGAUX.siren} ${legal.siren}`,
    });
  } else if (legal.siren) {
    lignes.push({ cle: FAITS_LEGAUX.siren, valeur: legal.siren });
  }
  if (legal.addressCity) {
    lignes.push({ cle: FAITS_LEGAUX.siege, valeur: `${legal.addressCity}, France` });
  }
  return (
    <dl className="pr-legal" aria-label={FAITS_LEGAUX.titre}>
      <div>
        <dt>{FAITS_LEGAUX.raisonSociale}</dt>
        <dd>
          <Link href="/fr/mentions-legales" prefetch={false}>
            {FAITS_LEGAUX.raisonSocialeLien}
          </Link>
        </dd>
      </div>
      {lignes.map((l) => (
        <div key={l.cle}>
          <dt>{l.cle}</dt>
          <dd>{l.valeur}</dd>
        </div>
      ))}
    </dl>
  );
}

// ── Étude : l'Observatoire de l'IA ──────────────────────────────────────────────────────────────────────────────────

export async function Etude() {
  const tObs = await getTranslations({ locale: "fr", namespace: "observatoire" });
  const snapshot = await readLatestSnapshot();
  const total = snapshot?.totalResponses ?? 0;
  const avecDonnees = total > 0;
  return (
    <Section id="observatoire" etiquette="t-obs">
      <p className="pr-surtitre">{ETUDE.surtitre}</p>
      <Titre niveau={2} id="t-obs" texte={tObs("press.sectionTitle")} />
      <p className="pr-lead">{ETUDE.description}</p>
      {avecDonnees ? (
        <>
          <ul className="pr-chiffres">
            {BAROMETER_INSIGHT_KEYS.map((cle) => {
              const valeur = snapshot?.insights?.[cle];
              if (valeur == null || valeur <= 0) return null;
              const legende = tObs(`insights.${cle}`, { value: valeur }).replace(
                /^\s*\d+\s*%\s*/,
                "",
              );
              return (
                <li key={cle}>
                  <b>{valeur} %</b>
                  <span>{legende}</span>
                </li>
              );
            })}
          </ul>
          <p className="pr-cond">
            {ETUDE.echantillon} <b>{total}</b> {tObs("press.sampleLabel")}.
          </p>
        </>
      ) : null}
      <div className="pr-act">
        <Link className="p27-btn" href="/fr/observatoire-ia" prefetch={false}>
          {tObs("press.seeAll")} <Fleche />
        </Link>
        {avecDonnees ? (
          <a className="pr-btn2" href={`${SITE_URL}/api/observatoire/export-csv`}>
            <Download aria-hidden="true" focusable="false" />
            {tObs("press.downloadData")}
          </a>
        ) : null}
        <a className="pr-btn2" href={STUDY_LICENSE_URL} rel="license noopener" target="_blank">
          {STUDY_LICENSE_LABEL}
        </a>
      </div>
    </Section>
  );
}

// ── Retombées presse saisies en console (la section se tait s'il n'y en a aucune) ───────────────────────────────────

export async function Retombees() {
  const items = await getPublishedMediaCoverage("fr");
  if (items.length === 0) return null;
  return (
    <Section fond="sable" id="couverture" etiquette="t-couv">
      <Titre niveau={2} id="t-couv" texte={COUVERTURE.titre} />
      <ul className="pr-parus" role="list">
        {items.map((c) => (
          <li key={c.id} className="pr-paru">
            <p className="pr-cond">
              {c.outlet} · <time dateTime={c.publishedAt}>{fmtDate(c.publishedAt, "fr")}</time>
            </p>
            <h3 className="pr-sujet">{c.title}</h3>
            <a className="pr-dl sec" href={c.url} rel="noopener">
              {COUVERTURE.lire} <ExternalLink aria-hidden="true" focusable="false" />
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ── Banque d'images ─────────────────────────────────────────────────────────────────────────────────────────────────

export async function BanqueImages() {
  const images = await getPressGalleryImages("fr", 10);
  return (
    <Section id="banque-images" etiquette="t-banque">
      <Titre niveau={2} id="t-banque" texte={BANQUE.titre} />
      {images.length > 0 ? (
        <div className="pr-carrousel">
          <PressImageCarousel images={images} locale="fr" />
        </div>
      ) : null}
      <p className="pr-cond">{BANQUE.texte}</p>
      <div className="pr-act">
        <Link className="p27-btn" href="/fr/galerie" prefetch={false}>
          {BANQUE.bouton} <Fleche />
        </Link>
      </div>
    </Section>
  );
}

// ── Documents du kit média saisis en console (hors charte couleur en TXT : elle porte encore du bleu) ─────────────────

const TYPES_DOCUMENTS = new Set(["brand_book", "brand-book", "graphic_charter", "boilerplate"]);

export async function DocumentsKit() {
  const items = (await getPublishedPressMedia("fr")).filter(
    (i) => i.fileUrl !== null && TYPES_DOCUMENTS.has(i.kind),
  );
  if (items.length === 0) return null;
  return (
    <Section id="documents" etiquette="t-docs">
      <Titre niveau={2} id="t-docs" texte={DOCUMENTS_KIT.titre} />
      <ul className="pr-docs">
        {items.map((d) => (
          <li key={d.id}>
            <FileText aria-hidden="true" focusable="false" />
            <span>
              <b>{d.title}</b>
              {d.description ? <small>{d.description}</small> : null}
            </span>
            <a className="pr-dl sec" href={d.fileUrl!} download>
              <Download aria-hidden="true" focusable="false" />
              {d.format}
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ── Formulaire de demande presse (le formulaire du site, provenance « presse ») ─────────────────────────────────────

export function FormulaireSalle() {
  return (
    <Section fond="sable" id="presse-form" etiquette="t-form">
      <Titre niveau={2} id="t-form" texte={FORMULAIRE_SALLE.titre} />
      <p className="pr-lead">{FORMULAIRE_SALLE.appui}</p>
      <div className="pr-contact pr-contact--clair">
        <div>
          <a className="pr-mail" href={mailto(FORMULAIRE_SALLE.objet)}>
            <Mail aria-hidden="true" focusable="false" />
            {EMAIL_PRESSE}
          </a>
          <ul className="pr-puces">
            {CONTACT_PUCES.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
        <div className="pr-formulaire">
          <UnifiedContactForm defaultType="presse" lockType source={CHEMIN} />
          <p className="pr-cond">
            {CONTACT_CONFIDENTIALITE.avant}
            <Link href={`/fr${CONTACT_CONFIDENTIALITE.lien.href}`} prefetch={false}>
              {CONTACT_CONFIDENTIALITE.lien.texte}
            </Link>
            {CONTACT_CONFIDENTIALITE.apres}
          </p>
        </div>
      </div>
    </Section>
  );
}
