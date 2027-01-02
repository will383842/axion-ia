/**
 * Hub des cas concrets (refonte 2027) et ses vues filtrées. Composant SERVEUR, AUCUN JavaScript : les filtres sont
 * de vrais liens, la pagination aussi ; les groupes de filtres se replient avec `<details>` natif.
 * Il ne reçoit des cas que les champs de la carte (`CarteCas`) : jamais la fiche entière.
 * Idée visuelle : les cinq gains en tuiles de tailles inégales, chacune ouvrant sur un lieu de travail.
 */
import Link from "next/link";

import { ImageDeLaPage } from "@/components/images-de-page/ImageDeLaPage";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027, FeuillePages2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { Scene } from "@/lib/cas-concrets/decors";
import type { Facette } from "@/lib/cas-concrets/facettes";
import { FACETTES_GAIN } from "@/lib/cas-concrets/facettes";
import { adresseListe, type CarteCas, type Filtres } from "@/lib/cas-concrets/liste";
import { MENTION_EXEMPLE, jsonLdListe } from "@/lib/cas-concrets/seo";
import { cheminSituation } from "@/lib/cas-concrets/situations-seo";
import type { Gain } from "@/lib/cas-concrets/types";
import { SITE_URL } from "@/lib/site-url";

import { GrilleCartes, PictoGain, motAccent, type LienSituation } from "./blocs";
import { titreVue, type VueListe } from "./meta";
import { SceneDecor } from "./scenes";
import {
  APPEL,
  APPEL_FINAL,
  CLE_FEUILLE_HUB,
  FAQ_HUB,
  HUB,
  MICRO_APPEL,
  OFFRES,
  PIED,
  dateLisible,
  SITUATIONS_VISIBLES,
} from "./textes";

/** Une valeur de filtre, avec le nombre de cas qu'elle donnerait et l'adresse qui la pose ou la retire. */
export interface ChoixFiltre {
  nom: string;
  href: string;
  nombre: number;
  actif: boolean;
}

export interface GroupeFiltre {
  cle: "gain" | "secteur" | "fonction" | "taille";
  choix: ReadonlyArray<ChoixFiltre>;
}

export interface DonneesHub {
  vue: VueListe;
  cartes: ReadonlyArray<CarteCas | null>;
  total: number;
  pages: number;
  groupes: ReadonlyArray<GroupeFiltre>;
  /** Nombre de cas publiés par gain (tuiles du premier écran). */
  parGain: Readonly<Record<Gain, number>>;
  dateModification: string;
  /** Situations ouvertes à proposer (vide tant que les situations sont éteintes). */
  situations?: ReadonlyArray<LienSituation>;
}

/** Scène de la tuile de chaque gain : cinq lieux de travail différents. */
const SCENE_DU_GAIN: Readonly<Record<Gain, Scene>> = {
  marges: "atelier",
  charges_de_personnel: "reunion",
  chiffre_d_affaires: "commerce",
  productivite: "entrepot",
  rentabilite: "bureau",
};

function TuilesGains({ parGain }: { parGain: DonneesHub["parGain"] }) {
  return (
    <ul className="ch-tuiles">
      {FACETTES_GAIN.map((g: Facette<Gain> & { accroche: string }) => (
        <li key={g.cle} className={`ch-tuile ch-tuile--${g.url}`}>
          <Link href={`/fr${adresseListe({ gain: g.cle })}`} prefetch={false}>
            <SceneDecor scene={SCENE_DU_GAIN[g.cle]} classe="ch-tuile-s" />
            <span className="ch-tuile-t">
              <PictoGain gain={g.cle} />
              <b>{g.nom}</b>
              <small>{g.accroche}</small>
            </span>
          </Link>
          {parGain[g.cle] > 0 ? (
            <span className="ch-tuile-n" aria-hidden="true">
              {parGain[g.cle]}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Groupe({ groupe, ouvert }: { groupe: GroupeFiltre; ouvert: boolean }) {
  const actif = groupe.choix.find((c) => c.actif);
  return (
    <details className="ch-groupe" open={ouvert || undefined}>
      <summary>
        {HUB.filtres[groupe.cle]}
        {actif ? <span className="ch-groupe-a"> : {actif.nom}</span> : null}
      </summary>
      <ul className="ch-choix">
        {groupe.choix.map((c) => (
          <li key={c.nom}>
            {c.nombre > 0 || c.actif ? (
              <Link
                href={`/fr${c.href}`}
                prefetch={false}
                aria-current={c.actif ? "true" : undefined}
                rel={c.actif ? undefined : "nofollow"}
              >
                {c.nom}
                <span className="ch-nb" aria-hidden="true">
                  {c.nombre}
                </span>
              </Link>
            ) : (
              <span className="ch-vide">{c.nom}</span>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Pagination({ vue, pages }: { vue: VueListe; pages: number }) {
  if (pages <= 1) return null;
  const adresse = (p: number) => `/fr${adresseListe(vue.filtres, p)}`;
  // Première page, page courante et ses voisines, dernière ; à chaque saut de plus d'une page, aussi le milieu du
  // trou, pour que les pages lointaines restent à peu de clics. « … » (null) quand au moins deux pages restent
  // masquées ; un trou d'une seule page montre son numéro.
  const reperes = [...new Set([1, vue.page - 1, vue.page, vue.page + 1, pages])]
    .filter((p) => p >= 1 && p <= pages)
    .sort((a, b) => a - b);
  const montrees = reperes.flatMap((p, i) => {
    const avant = reperes[i - 1];
    return avant !== undefined && p - avant > 2 ? [Math.round((avant + p) / 2), p] : [p];
  });
  const numeros: Array<number | null> = [];
  for (const [i, p] of montrees.entries()) {
    const avant = montrees[i - 1];
    if (avant !== undefined && p - avant === 2) numeros.push(avant + 1);
    else if (avant !== undefined && p - avant > 2) numeros.push(null);
    numeros.push(p);
  }
  return (
    <nav className="ch-pages" aria-label={HUB.pagination.nom}>
      {vue.page > 1 ? (
        <Link
          className="ch-page ch-page--sens"
          href={adresse(vue.page - 1)}
          rel="prev"
          prefetch={false}
        >
          {HUB.pagination.precedente}
        </Link>
      ) : null}
      <ol>
        {numeros.map((p, i) =>
          p === null ? (
            <li key={`saut-${i}`} className="ch-saut" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={p}>
              {p === vue.page ? (
                <span className="ch-page" aria-current="page">
                  {p}
                </span>
              ) : (
                <Link className="ch-page" href={adresse(p)} prefetch={false}>
                  <span className="ch-sr">Page </span>
                  {p}
                </Link>
              )}
            </li>
          ),
        )}
      </ol>
      {vue.page < pages ? (
        <Link
          className="ch-page ch-page--sens"
          href={adresse(vue.page + 1)}
          rel="next"
          prefetch={false}
        >
          {HUB.pagination.suivante}
        </Link>
      ) : null}
    </nav>
  );
}

const filtree = (f: Filtres): boolean => Boolean(f.gain || f.secteur || f.fonction || f.taille);

function ListeSituations({ liens }: { liens: ReadonlyArray<LienSituation> }) {
  return (
    <ul className="ch-situations">
      {liens.map((s) => (
        <li key={s.slug}>
          <Link href={`/fr${cheminSituation(s.slug)}`} prefetch={false}>
            {s.titre}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function HubCasConcrets(d: DonneesHub) {
  const { vue } = d;
  const estHub = !filtree(vue.filtres) && vue.page === 1;
  const chemin = adresseListe(vue.filtres, vue.page);
  const url = `${SITE_URL}/fr${chemin}`;
  const reelles = d.cartes.filter((c): c is CarteCas => c !== null);
  const fil = estHub
    ? [
        { nom: "Accueil", href: "/" },
        { nom: HUB.fil, href: "/cas-concrets" },
      ]
    : [
        { nom: "Accueil", href: "/" },
        { nom: HUB.fil, href: "/cas-concrets" },
        { nom: titreVue(vue).replace(/^Cas concrets : /, ""), href: chemin },
      ];
  return (
    <div
      className="p27 ch"
      data-refonte="2027"
      data-page="cas-concrets"
      data-vue={estHub ? "hub" : "liste"}
    >
      <FeuillePages2027 />
      <FeuillePage2027 cle="cas-concret" />
      <FeuillePage2027 cle={CLE_FEUILLE_HUB} />
      <JsonLd
        graphe={jsonLdListe({
          url,
          nom: estHub ? "Cas concrets" : titreVue(vue),
          description: HUB.descriptionMeta,
          cartes: reelles,
          dateModification: d.dateModification,
          estLeHub: estHub,
          questions: estHub ? FAQ_HUB : undefined,
        })}
      />

      {estHub ? (
        <section className="ch-hero" aria-labelledby="hero-heading">
          <div className="p27-in">
            <FilAriane items={fil} />
            <div className="ch-hero-g">
              <div className="ch-hero-t">
                <Titre niveau={1} id="hero-heading" texte={HUB.h1} />
                <p className="ch-appui">{HUB.appui}</p>
                <div className="ch-actions">
                  <a className="p27-btn" href="#cas">
                    {HUB.boutonListe}
                  </a>
                </div>
              </div>
              <TuilesGains parGain={d.parGain} />
            </div>
          </div>
        </section>
      ) : (
        <section className="ch-entete" aria-labelledby="hero-heading">
          <div className="p27-in">
            <FilAriane items={fil} />
            <Titre niveau={1} id="hero-heading" texte={titreVue(vue)} />
          </div>
        </section>
      )}

      {estHub ? (
        <section className="ch-bref" aria-label="En bref">
          <div className="p27-in">
            <p className="ch-bref-t" data-en-bref>
              {HUB.enBref}
            </p>
            <p className="ch-exemple">{MENTION_EXEMPLE}.</p>
          </div>
        </section>
      ) : null}

      <Section id="cas" etiquette="ch-t-liste">
        {estHub ? (
          <Titre niveau={2} id="ch-t-liste" texte={HUB.titreListe} large />
        ) : (
          <h2 className="ch-sr" id="ch-t-liste">
            Les cas concrets de cette vue
          </h2>
        )}
        <div className="ch-filtres">
          {d.groupes.map((g) => (
            <Groupe
              key={g.cle}
              groupe={g}
              ouvert={g.cle === "gain" || g.choix.some((c) => c.actif)}
            />
          ))}
          {filtree(vue.filtres) ? (
            <Link className="ch-retirer" href="/fr/cas-concrets#resultats" prefetch={false}>
              {HUB.filtres.retirer}
            </Link>
          ) : null}
        </div>
        <p id="resultats" className="ch-compte" role="status">
          <b>{d.total}</b> {d.total > 1 ? "cas concrets" : "cas concret"}
          {vue.noms.length > 0 ? ` · ${vue.noms.join(" · ")}` : ""}
          {d.pages > 1 ? ` · page ${vue.page} sur ${d.pages}` : ""}
        </p>
        {d.cartes.length > 0 ? (
          <GrilleCartes cartes={d.cartes} niveau={3} />
        ) : (
          <p className="ch-rien">{HUB.vide}</p>
        )}
        <Pagination vue={vue} pages={d.pages} />
        {!estHub ? <p className="ch-exemple ch-exemple--bas">{MENTION_EXEMPLE}.</p> : null}
      </Section>

      {estHub && d.situations && d.situations.length > 0 ? (
        <Section fond="peche" id="situations" etiquette="ch-t-situations">
          <Titre niveau={2} id="ch-t-situations" texte={motAccent(HUB.situations.titre)} />
          <ListeSituations liens={d.situations.slice(0, SITUATIONS_VISIBLES)} />
          {d.situations.length > SITUATIONS_VISIBLES ? (
            <details className="ch-situations-autres">
              <summary>{HUB.situations.autres}</summary>
              <ListeSituations liens={d.situations.slice(SITUATIONS_VISIBLES)} />
            </details>
          ) : null}
        </Section>
      ) : null}

      {estHub ? (
        <>
          <Section fond="mocha" id="lire" etiquette="ch-t-lire">
            <Titre niveau={2} id="ch-t-lire" texte={HUB.lire.titre} />
            <ol className="ch-lire">
              {HUB.lire.etapes.map((e, i) => (
                <li key={e.nom}>
                  <span className="ch-lire-n" aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3>{e.nom}</h3>
                  <p>{e.texte}</p>
                </li>
              ))}
            </ol>
            {estHub ? <ImageDeLaPage chemin="/cas-concrets" /> : null}
          </Section>
          <Section fond="sable" id="questions" etiquette="ch-t-faq">
            <div className="cc-faq">
              <Titre niveau={2} id="ch-t-faq" texte={HUB.faqTitre} />
              <Faq id="faq" jsonLd={false} premiereOuverte questions={FAQ_HUB} />
            </div>
          </Section>
        </>
      ) : null}

      <Section>
        <div className="cc-offres">
          <h3>Nos offres</h3>
          <ul>
            {(["journee_ia", "formation", "integration"] as const).map((o) => (
              <li key={o}>
                <Link href={OFFRES[o].href} prefetch={false}>
                  {OFFRES[o].nom}
                </Link>
                <span>{OFFRES[o].ligne}</span>
              </li>
            ))}
          </ul>
        </div>
      </Section>
      <BandeauNuit
        id="echange"
        etiquette="ch-t-appel"
        titre={{ avant: "Parlons de votre ", accent: "situation" }}
        appui={APPEL_FINAL.texte}
      >
        <Link className="p27-btn cc-btn-clair" href={APPEL.href} prefetch={false}>
          {APPEL.libelle}
        </Link>
        <p className="cc-micro">{MICRO_APPEL}</p>
      </BandeauNuit>
      <div className="cc-pied">
        <div className="p27-in">
          <p>
            {APPEL_FINAL.lieu}{" "}
            <Link href={PIED.qui.href} prefetch={false}>
              {PIED.qui.libelle}
            </Link>
          </p>
          <p>
            {PIED.maj} <time dateTime={d.dateModification}>{dateLisible(d.dateModification)}</time>
          </p>
        </div>
      </div>
    </div>
  );
}
