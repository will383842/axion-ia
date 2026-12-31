/**
 * Audit IA v2027, pages « niveau » (/audit/cible, /audit/strategique-pme) : corps SERVEUR, aucun
 * JavaScript client. Fichier à part de `Corps.tsx` (hub, repris par une autre équipe) : le héros est propre à chaque
 * niveau (titre de gain, visuel de `visuels-niveau.tsx`, composition mobile à part) et la feuille
 * `public/refonte/pages/audit-niveau.css` s'ajoute à `audit.css` sans la modifier. Le reste du gabarit, les ancres,
 * les liens et le JSON-LD sont ceux de la version précédente.
 */
import Link from "next/link";
import { Fragment, type CSSProperties } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import {
  Actions2027,
  FeuilleMaillage2027,
  Maillage2027,
} from "@/components/pages-2027/maillage/Maillage2027";
import { CLIENT_SECTORS } from "@/content/sectors";
import { termesPourOffre } from "@/content/maillage-glossaire";
import { getVillesCitablesMaillage } from "@/content/villes/core";

import {
  CLE_NIVEAU,
  FICHE_NIVEAU,
  FIL_HUB,
  HUB,
  NIVEAUX,
  NIVEAU_COMMUN,
  ORDRE_NIVEAUX,
  type CleNiveau,
} from "./contenu-2027";
import { DOCS, ETAPES, GO2, SCHEMA_MARCHES, SERVICES, VOISINES } from "./icones";
import { jsonLdAuditNiveau2027 } from "./jsonld-2027";
import { Appel, EnBref, FaqMq, Fil, Maj, Nuit } from "./pieces";
import { VisuelNiveau } from "./visuels-niveau";

const FEUILLE = "audit";
const FEUILLE_NIVEAU = "audit-niveau";
const COULEURS_MARCHES = [
  "var(--color-terracotta-on-mocha)",
  "var(--color-terracotta)",
  "var(--color-mocha)",
];

const SOUL = (
  <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
    <path
      d="M3 9C30 3 60 12 100 6S170 4 197 8"
      fill="none"
      stroke="var(--color-pep-braise)"
      strokeWidth="3"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);

export function CorpsAuditNiveau2027({ cle }: { cle: CleNiveau }) {
  const n = NIVEAUX[cle];
  const autres = ORDRE_NIVEAUX.filter((c) => c !== cle).map((c) => NIVEAUX[c]);
  const fil = [...FIL_HUB, { nom: n.nomCourt, href: n.chemin }];
  // La ponctuation qui suit le mot d'accent reste collée à lui (pas de « ? » seul en début de ligne).
  const coupe = /^[\u202f\u00a0 ]?[?!:;.,]/.exec(n.h1.apres)?.[0] ?? "";
  const ponctuation = coupe;
  const suite = n.h1.apres.slice(coupe.length);
  const liensFin = [
    { nom: "La Journée IA", href: "/fr/journee-ia" },
    { nom: "Demander un audit", href: n.hrefDemande },
  ];
  return (
    <CadrePage2027 cle={CLE_NIVEAU}>
      <FeuillePage2027 cle={FEUILLE} />
      <FeuillePage2027 cle={FEUILLE_NIVEAU} />
      <section className={`fm-fiche an-hero an-hero--${cle}`} aria-labelledby="hero-heading">
        <div className="in an-hero-g">
          <div className="an-hero-t">
            <Fil items={fil} />
            <p className="an-kick">{n.nomCourt}</p>
            <h1 className="h1" id="hero-heading">
              {n.h1.avant}
              <span className="an-nb">
                <span className="soul">
                  <em className="acc">{n.h1.accent}</em>
                  {SOUL}
                </span>
                {ponctuation}
              </span>
              {suite}
            </h1>
            <p className="appui">{n.appui}</p>
            <ul className="fm-pills">
              {n.pastilles.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <Appel depuis={`audit-${cle}-hero`} />
          </div>
          <figure className="an-vis" aria-hidden="true">
            <VisuelNiveau cle={cle} />
          </figure>
        </div>
        <div className="in an-bref">
          <EnBref titre={NIVEAU_COMMUN.enBrefTitre} texte={n.enBref} />
        </div>
      </section>

      <section className="band sable serre" id="services" aria-labelledby="t-srv">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-srv">
              {n.choix.titre.avant}
              <em className="acc">{n.choix.titre.accent}</em>
            </h2>
          </div>
          <ul className="fm-cas">
            {n.choix.elements.map((e, i) => {
              const Ico = SERVICES[i % SERVICES.length] ?? SERVICES[0];
              return (
                <li className="fm-c" key={e}>
                  <span className="pic">{Ico ? <Ico /> : null}</span>
                  <span className="n">{e}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="band mocha" id="remis" aria-labelledby="t-rem">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-rem">
              {NIVEAU_COMMUN.remisTitre.avant}
              <em className="acc">{NIVEAU_COMMUN.remisTitre.accent}</em>
            </h2>
          </div>
          <div className="au-fiche-wrap">
            <div className="au-fiche" role="img" aria-label={FICHE_NIVEAU.legende}>
              <span className="k">{FICHE_NIVEAU.k}</span>
              <b>{FICHE_NIVEAU.titre}</b>
              {HUB.fiche.lignes.map((l) => (
                <div className="r" key={l.i}>
                  <i>{l.i}</i>
                  <span
                    className={l.orange ? "bar o" : "bar"}
                    style={{ "--w": `${l.barre}%` } as CSSProperties}
                  />
                </div>
              ))}
              {HUB.fiche.tags.map((t) => (
                <div className="r" key={t.i}>
                  <i>{t.i}</i>
                  <span className={t.ok ? "tag ok" : "tag"}>{t.t}</span>
                </div>
              ))}
            </div>
            <ul className="au-mini">
              {n.remis.pieces.map((p, i) => {
                const Ico = DOCS[i] ?? DOCS[0];
                return (
                  <li className="au-doc" key={p}>
                    {Ico ? <Ico /> : null}
                    <span className="n">{p}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="fm-plus" style={{ marginTop: "var(--s-5)" }}>
            <details>
              <summary>{NIVEAU_COMMUN.detailResume}</summary>
              <dl>
                {n.remis.detail.map((d) => (
                  <Fragment key={d.terme}>
                    <dt>{d.terme}</dt>
                    <dd>{d.def}</dd>
                  </Fragment>
                ))}
              </dl>
            </details>
          </div>
        </div>
      </section>

      {n.profondeur ? (
        <section className="band" id="niveaux" aria-labelledby="t-mar">
          <div className="in fm-split">
            <div>
              <div className="tete" style={{ margin: "0 0 var(--s-5)" }}>
                <h2 className="h2" id="t-mar">
                  {n.profondeur.titre.avant}
                  <em className="acc">{n.profondeur.titre.accent}</em>
                </h2>
              </div>
              <p className="au-lead">{n.profondeur.lead}</p>
            </div>
            <div>
              {SCHEMA_MARCHES[0] ? SCHEMA_MARCHES[0]() : null}
              <ul className="au-legende">
                {n.profondeur.marches.map((m, i) => (
                  <li key={m.nom} style={{ "--c": COULEURS_MARCHES[i] } as CSSProperties}>
                    <b>{m.nom}</b> {m.texte}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      <section className="band sable serre" id="deroule" aria-labelledby="t-der">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-der">
              {n.etapes.titre.avant}
              <em className="acc">{n.etapes.titre.accent}</em>
            </h2>
          </div>
          <ol className="au-etapes">
            {n.etapes.liste.map((t, i) => {
              const Ico = ETAPES[i] ?? ETAPES[0];
              return (
                <li className="au-e" key={t}>
                  <b aria-hidden="true">{i + 1}</b>
                  <span className="pic">{Ico ? <Ico /> : null}</span>
                  <span className="t">{t}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section className="band brique serre" id="renvoi" aria-labelledby="t-ren">
        <div className="in fm-split">
          <div className="tete" style={{ margin: 0 }}>
            <h2 className="h2" id="t-ren">
              {NIVEAU_COMMUN.renvoi.titre.avant}
              <em className="acc">{NIVEAU_COMMUN.renvoi.titre.accent}</em>
              {"\u202f?"}
            </h2>
          </div>
          <div className="fm-etape b">
            <span className="k">{NIVEAU_COMMUN.renvoi.k}</span>
            <h3 className="t">
              <Link className="cov" href={NIVEAU_COMMUN.renvoi.href} prefetch={false}>
                {NIVEAU_COMMUN.renvoi.carte}
              </Link>
            </h3>
            <p className="d">{NIVEAU_COMMUN.renvoi.texte}</p>
            <span className="go2" aria-hidden="true">
              {GO2[0] ? GO2[0]() : null}
            </span>
          </div>
        </div>
      </section>

      {/* Une seule feuille « maillage » pour les deux blocs (elle n'est plus dédoublonnée par React). */}
      <FeuilleMaillage2027 />
      <Actions2027
        feuille={false}
        id="t-formats"
        titre={{ avant: "Choisir un ", accent: "format" }}
        actions={n.formats.map((f) => ({
          nom: f.nom,
          libelle: f.libelle,
          href: `/fr/audit/demande?objet=${encodeURIComponent(f.objet)}`,
        }))}
      />

      <section className="band" id="questions" aria-labelledby="t-faq">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-faq">
              {n.faqTitre.avant}
              <em className="acc">{n.faqTitre.accent}</em>
            </h2>
          </div>
          <FaqMq questions={n.faq} />
          <p className="au-lead">
            {"Pour faire le point avant de demander\u00a0: le "}
            <Link href="/fr/diagnostic" prefetch={false}>
              test de maturité IA
            </Link>
            .
          </p>
          <div className="fm-plus" style={{ marginTop: "var(--s-3)" }}>
            <details>
              <summary>{NIVEAU_COMMUN.pourQuiResume}</summary>
              <dl>
                {n.pourQui.map((d) => (
                  <Fragment key={d.terme}>
                    <dt>{d.terme}</dt>
                    <dd>{d.def}</dd>
                  </Fragment>
                ))}
              </dl>
            </details>
          </div>
          <Maj />
        </div>
      </section>

      <section className="band serre" id="voisines" aria-labelledby="t-v">
        <div className="in">
          <div className="tete">
            <h2 className="h2 large" id="t-v">
              {NIVEAU_COMMUN.voisinesTitre.avant}
              <em className="acc">{NIVEAU_COMMUN.voisinesTitre.accent}</em>
            </h2>
          </div>
          <nav className="fm-voisines" aria-label="Autres niveaux d’audit">
            {autres.map((a, i) => {
              const Ico = VOISINES[i] ?? VOISINES[0];
              return (
                <Link key={a.chemin} href={`/fr${a.chemin}`} prefetch={false}>
                  {Ico ? <Ico /> : null}
                  {a.nomCourt}
                </Link>
              );
            })}
            <Link href={NIVEAU_COMMUN.tousLesAudits.href} prefetch={false}>
              {NIVEAU_COMMUN.tousLesAudits.nom}
            </Link>
            <Link href={NIVEAU_COMMUN.voisinesGlossaire.href} prefetch={false}>
              {NIVEAU_COMMUN.voisinesGlossaire.nom}
            </Link>
          </nav>
        </div>
      </section>

      <Maillage2027
        feuille={false}
        termes={termesPourOffre("audit", n.glossaire)}
        secteurs={CLIENT_SECTORS}
        villes={getVillesCitablesMaillage().slice(0, 48)}
      />

      <Nuit
        titre={
          <>
            {n.fin.avant}
            <em className="acc">{n.fin.accent}</em>
            {n.fin.apres}
          </>
        }
        liens={liensFin}
        depuis={`audit-${cle}-fin`}
      />
      <JsonLd graphe={[...jsonLdAuditNiveau2027(cle)]} />
    </CadrePage2027>
  );
}
