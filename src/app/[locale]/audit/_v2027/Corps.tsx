/**
 * Audit IA v2027 : hub et niveau (gabarit partagé par les trois adresses). La demande est dans `demande/_v2027/`
 * (route à part : son formulaire n'est pas chargé par le hub). Composants SERVEUR, aucun
 * JavaScript client nouveau (aucun « use client » ici ni en dessous). Rendu seulement si `pageNouvelle(...)` (aperçu admin,
 * ou clé à « nouvelle »).
 *
 * La carte de France est `CarteHub` (composant existant, non modifié), alimentée
 * par `lireCarteCollaborateurs()`. CSS : `public/refonte/pages/audit.css` (fichier statique, sous `.p27`).
 */
import Link from "next/link";

import { CarteHub } from "@/components/equipe/hub-maquette/CarteHub";
import { HubShell } from "@/components/equipe/hub-maquette/HubShell";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";

import {
  CLE_HUB,
  CLE_NIVEAU,
  FICHE_NIVEAU,
  FIL_HUB,
  HUB,
  NIVEAUX,
  NIVEAU_COMMUN,
  ORDRE_NIVEAUX,
  PRIX_HT,
  type CleNiveau,
} from "./contenu-2027";
import { jsonLdAuditHub2027, jsonLdAuditNiveau2027 } from "./jsonld-2027";
import { Carte, EnBref, Fin, MiseAJour } from "./composants";
import { Fleche, Pic, SchemaClassement, SchemaMarches, type NomPic } from "./visuels";

const FEUILLE = "audit";

function FicheOpportunite({
  titre,
  legende,
  lignes,
  tags,
}: {
  titre: string;
  legende: string;
  lignes: ReadonlyArray<{ i: string; barre: number; orange: boolean }>;
  tags: ReadonlyArray<{ i: string; t: string; ok: boolean }>;
}) {
  return (
    <div className="au-fiche" role="img" aria-label={legende}>
      <span className="au-fiche-k">{HUB.fiche.k}</span>
      <b>{titre}</b>
      {lignes.map((l) => (
        <div className="au-fiche-r" key={l.i}>
          <i>{l.i}</i>
          <span
            className={`au-bar${l.orange ? "au-bar--o" : ""}`}
            style={{ ["--w" as string]: `${l.barre}%` }}
          />
        </div>
      ))}
      {tags.map((t) => (
        <div className="au-fiche-r" key={t.i}>
          <i>{t.i}</i>
          <span className={`au-tag${t.ok ? "au-tag--ok" : ""}`}>{t.t}</span>
        </div>
      ))}
    </div>
  );
}

function Etapes({
  liste,
  icones,
  titre,
}: {
  liste: ReadonlyArray<string>;
  icones: NomPic[];
  titre: TexteAccent;
}) {
  return (
    <>
      <Titre niveau={2} texte={titre} id="t-der" />
      <ol className="au-etapes">
        {liste.map((t, i) => (
          <li className="au-e" key={t}>
            <b aria-hidden="true">{i + 1}</b>
            <Pic nom={icones[i] ?? "echange"} />
            <span className="au-e-t">{t}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

// ── Hub ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function CorpsAuditHub2027() {
  const { fiches } = await lireCarteCollaborateurs();
  return (
    <CadrePage2027 cle={CLE_HUB}>
      <FeuillePage2027 cle={FEUILLE} />
      <section className="au-hero" aria-labelledby="hero-heading">
        <div className="p27-in au-hero-in">
          <div className="au-hero-t">
            <FilAriane items={FIL_HUB} />
            <Titre niveau={1} texte={HUB.h1} id="hero-heading" />
            <p className="au-appui">{HUB.appui}</p>
            <div className="au-act">
              <BoutonAppel depuis="audit-hero" micro />
            </div>
            <EnBref titre={HUB.enBrefTitre} texte={HUB.enBref} />
          </div>
          <FicheOpportunite
            titre={HUB.fiche.titre}
            legende={HUB.fiche.legende}
            lignes={HUB.fiche.lignes}
            tags={HUB.fiche.tags}
          />
        </div>
      </section>

      <Section fond="brique" id="commencer" etiquette="t-com">
        <Titre niveau={2} texte={HUB.portes.titre} id="t-com" />
        <div className="au-portes">
          <div className="au-porte au-porte--a">
            <span className="au-big">{PRIX_HT}</span>
            <h3 className="au-carte-t">
              <Link href={HUB.portes.journee.href} prefetch={false} className="au-cov">
                {HUB.portes.journee.titre}
              </Link>
            </h3>
            <p>{HUB.portes.journee.texte}</p>
          </div>
          <div className="au-porte au-porte--b">
            <span className="au-big">{HUB.portes.sur_devis}</span>
            <h3 className="au-carte-t">
              <a href={HUB.portes.approfondi.href} className="au-cov">
                {HUB.portes.approfondi.titre}
              </a>
            </h3>
            <p>{HUB.portes.approfondi.texte}</p>
          </div>
        </div>
      </Section>

      <Section fond="sable" id="methode" etiquette="t-met">
        <div className="au-split">
          <div>
            <Titre niveau={2} texte={HUB.methode.titre} id="t-met" />
            <p className="au-lead">{HUB.methode.lead}</p>
            <ol className="au-trio">
              {HUB.methode.gestes.map((g, i) => (
                <li key={g}>
                  <b>{i + 1}</b>
                  {g}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <SchemaClassement legende={HUB.methode.legendeSchema} />
            <ul className="au-cle">
              <li className="au-cle-p">{HUB.methode.cle[0]}</li>
              <li className="au-cle-s">{HUB.methode.cle[1]}</li>
              <li>{HUB.methode.cle[2]}</li>
            </ul>
          </div>
        </div>
      </Section>

      <Section id="niveaux" etiquette="t-niv">
        <Titre niveau={2} large texte={HUB.niveaux.titre} id="t-niv" />
        <div className="au-niveaux">
          {HUB.niveaux.cartes.map((c) => (
            <div className={`au-n au-n--${c.hauteur}`} key={c.href}>
              <Pic nom={c.hauteur === 1 ? "service" : c.hauteur === 2 ? "carte" : "audit"} />
              <span className="au-pill">{c.pill}</span>
              <h3 className="au-carte-t">
                <Link href={c.href} prefetch={false} className="au-cov">
                  {c.nom}
                </Link>
              </h3>
              <p>{c.texte}</p>
              <span className="au-carte-go" aria-hidden="true">
                <Fleche />
              </span>
            </div>
          ))}
        </div>
      </Section>

      <Section fond="mocha" id="remis" etiquette="t-rem">
        <Titre niveau={2} texte={HUB.remis.titre} id="t-rem" />
        <ul className="au-docs">
          {HUB.remis.pieces.map((p, i) => (
            <li className="au-doc" key={p}>
              <Pic nom={(["carte", "classement", "plan"] as const)[i] ?? "plan"} />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section fond="safran" id="deroule" etiquette="t-der">
        <Etapes
          titre={HUB.deroule.titre}
          liste={HUB.deroule.etapes}
          icones={["echange", "devis", "audit"]}
        />
        <p className="au-note">{HUB.deroule.note}</p>
      </Section>

      <Section fond="sable" id="france" etiquette="t-fr">
        <div className="au-france">
          <div>
            <Titre niveau={2} texte={HUB.france.titre} id="t-fr" />
            <p className="au-lead">{HUB.france.lead}</p>
            <p>
              <Link href={HUB.france.lien.href} prefetch={false} className="p27-btn">
                {HUB.france.lien.texte}
              </Link>
            </p>
          </div>
          {fiches.length > 0 ? (
            <div className="au-carte-fr">
              <HubShell>
                <CarteHub
                  fiches={fiches}
                  taille="moyenne"
                  avecListe={false}
                  jsonLd={false}
                  idListe="carte-audit"
                  outreMer={false}
                  appelHref="/fr/appel?depuis=audit-carte"
                />
              </HubShell>
            </div>
          ) : null}
        </div>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} large texte={HUB.faqTitre} id="t-faq" />
        <Faq id="faq-audit" questions={HUB.faq} />
        <MiseAJour />
      </Section>

      <Fin titre={HUB.fin.titre} liens={HUB.fin.liens} depuis="audit-fin" />
      <JsonLd graphe={[...jsonLdAuditHub2027()]} />
    </CadrePage2027>
  );
}

// ── Niveau ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export function CorpsAuditNiveau2027({ cle }: { cle: CleNiveau }) {
  const n = NIVEAUX[cle];
  const autres = ORDRE_NIVEAUX.filter((c) => c !== cle).map((c) => NIVEAUX[c]);
  const fil = [...FIL_HUB, { nom: n.nomCourt, href: n.chemin }];
  return (
    <CadrePage2027 cle={CLE_NIVEAU}>
      <FeuillePage2027 cle={FEUILLE} />
      <section className="au-hero" aria-labelledby="hero-heading">
        <div className="p27-in au-hero-in">
          <div className="au-hero-t">
            <FilAriane items={fil} />
            <Titre niveau={1} texte={n.h1} id="hero-heading" />
            <p className="au-appui">{n.appui}</p>
            <ul className="au-pills">
              {n.pastilles.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <div className="au-act">
              <BoutonAppel depuis={`audit-${cle}-hero`} micro />
            </div>
            <EnBref titre={NIVEAU_COMMUN.enBrefTitre} texte={n.enBref} />
          </div>
          <FicheOpportunite
            titre={FICHE_NIVEAU.titre}
            legende={FICHE_NIVEAU.legende}
            lignes={HUB.fiche.lignes}
            tags={HUB.fiche.tags}
          />
        </div>
      </section>

      <Section fond="sable" id="services" etiquette="t-srv">
        <Titre niveau={2} texte={n.choix.titre} id="t-srv" />
        <ul className="au-cas">
          {n.choix.elements.map((e) => (
            <li className="au-cas-i" key={e}>
              <Pic nom="service" />
              <span>{e}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section fond="mocha" id="remis" etiquette="t-rem">
        <Titre niveau={2} texte={NIVEAU_COMMUN.remisTitre} id="t-rem" />
        <div className="au-remis">
          <FicheOpportunite
            titre={FICHE_NIVEAU.titre}
            legende={FICHE_NIVEAU.legende}
            lignes={HUB.fiche.lignes}
            tags={HUB.fiche.tags}
          />
          <ul className="au-docs au-docs--mini">
            {n.remis.pieces.map((p, i) => (
              <li className="au-doc" key={p}>
                <Pic nom={(["carte", "classement", "plan"] as const)[i] ?? "plan"} />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>
        <details className="au-plus">
          <summary>{NIVEAU_COMMUN.detailResume}</summary>
          <dl>
            {n.remis.detail.map((d) => (
              <div key={d.terme}>
                <dt>{d.terme}</dt>
                <dd>{d.def}</dd>
              </div>
            ))}
          </dl>
        </details>
      </Section>

      {n.profondeur ? (
        <Section id="niveaux" etiquette="t-mar">
          <div className="au-split">
            <div>
              <Titre niveau={2} texte={n.profondeur.titre} id="t-mar" />
              <p className="au-lead">{n.profondeur.lead}</p>
            </div>
            <div>
              <SchemaMarches
                legende={`${NIVEAU_COMMUN.profondeurLabel} : ${n.profondeur.marches.map((m) => m.nom).join(", ")}`}
              />
              <ul className="au-legende">
                {n.profondeur.marches.map((m, i) => (
                  <li key={m.nom} className={`au-leg-${i + 1}`}>
                    <b>{m.nom}</b> {m.texte}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Section>
      ) : null}

      <Section fond="sable" id="deroule" etiquette="t-der">
        <Etapes
          titre={n.etapes.titre}
          liste={n.etapes.liste}
          icones={["echange", "carte", "plan"]}
        />
      </Section>

      <Section fond="brique" id="renvoi" etiquette="t-ren">
        <div className="au-split au-split--centre">
          <Titre niveau={2} texte={NIVEAU_COMMUN.renvoi.titre} id="t-ren" />
          <Carte
            href={NIVEAU_COMMUN.renvoi.href}
            k={NIVEAU_COMMUN.renvoi.k}
            titre={NIVEAU_COMMUN.renvoi.carte}
            texte={NIVEAU_COMMUN.renvoi.texte}
            fond="clair"
          />
        </div>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} large texte={n.faqTitre} id="t-faq" />
        <Faq id={`faq-audit-${cle}`} questions={n.faq} />
        <details className="au-plus au-plus--clair">
          <summary>{NIVEAU_COMMUN.pourQuiResume}</summary>
          <dl>
            {n.pourQui.map((d) => (
              <div key={d.terme}>
                <dt>{d.terme}</dt>
                <dd>{d.def}</dd>
              </div>
            ))}
          </dl>
        </details>
        <MiseAJour />
      </Section>

      <Section id="voisines" etiquette="t-v">
        <Titre niveau={2} large texte={NIVEAU_COMMUN.voisinesTitre} id="t-v" />
        <nav className="au-voisines" aria-label="Autres niveaux d’audit">
          {autres.map((a) => (
            <Link key={a.chemin} href={`/fr${a.chemin}`} prefetch={false}>
              {a.nomCourt}
            </Link>
          ))}
          <Link href={NIVEAU_COMMUN.tousLesAudits.href} prefetch={false}>
            {NIVEAU_COMMUN.tousLesAudits.nom}
          </Link>
          <Link href={NIVEAU_COMMUN.voisinesGlossaire.href} prefetch={false}>
            {NIVEAU_COMMUN.voisinesGlossaire.nom}
          </Link>
        </nav>
      </Section>

      <Fin
        titre={n.fin}
        liens={[
          { nom: "La Journée IA", href: "/fr/journee-ia" },
          { nom: "Demander un audit", href: n.hrefDemande },
        ]}
        depuis={`audit-${cle}-fin`}
      />
      <JsonLd graphe={[...jsonLdAuditNiveau2027(cle)]} />
    </CadrePage2027>
  );
}
