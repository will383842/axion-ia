import Image from "next/image";
import Link from "next/link";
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
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import {
  DATE_MAJ_2027,
  DATE_MAJ_2027_LISIBLE,
  FICHE,
  METIERS,
  SECTEURS,
  SURCOUCHE_FICHES,
} from "./contenu-2027";
import { preparerFiche } from "./fiche-donnees";
import { faqRetrouveeFiche } from "./fiche-faq-retrouvee";
import { Fleche, Icone, SpriteFormations } from "./Icone";
import { grapheFiche2027 } from "./jsonld-2027";

const VISUEL_FICHE = "/refonte/pages/formations/carte-formations.svg";

/** Ligne d'appui par défaut du premier écran (les fiches sans appui propre). */
const APPUI_FICHE = "Vos équipes pratiquent sur leurs propres dossiers, pas sur des diapositives.";

/** La transformation, en une phrase, après la réponse à la demande du client (message du 22/12/2026). */
const TRANSFORMATION_FICHE =
  "La formation est l’un des moyens d’Axion-IA.com pour transformer une entreprise : vos marges, votre chiffre d’affaires, votre productivité, c’est là que nous travaillons.";

/** « … les équipes : » : le mot qui précède reste collé aux deux-points, jamais de « : » seul en début de ligne. */
function TitreAvant({ texte }: { texte: string }) {
  const morceaux = texte.split(/(\S+\s:)(?=\s|$)/);
  return (
    <>
      {morceaux.map((m, i) =>
        i % 2 === 1 ? (
          <span className="fo-nb" key={i}>
            {m}
          </span>
        ) : (
          m
        ),
      )}
    </>
  );
}

const MOTS = ["", "Un", "Deux", "Trois", "Quatre", "Cinq", "Six", "Sept", "Huit", "Neuf"];

/** Illustration « avant » de la maquette : une pile de feuilles (décor ; couleurs = classes de la feuille). */
function IllustrationAvant() {
  return (
    <svg className="fm-av-ill" viewBox="0 0 220 150" aria-hidden="true" focusable="false">
      <g transform="rotate(-9 110 80)">
        <rect className="fm-i-fond1" x="50" y="22" width="100" height="112" rx="10" />
      </g>
      <g transform="rotate(6 110 80)">
        <rect className="fm-i-fond2" x="60" y="14" width="100" height="112" rx="10" />
      </g>
      <g transform="rotate(-3 110 80)">
        <rect className="fm-i-page" x="55" y="10" width="100" height="112" rx="10" />
        <rect className="fm-i-titre" x="70" y="30" width="48" height="8" rx="4" />
        <rect className="fm-i-ligne" x="70" y="50" width="70" height="6" rx="3" />
        <rect className="fm-i-ligne" x="70" y="64" width="62" height="6" rx="3" />
        <rect className="fm-i-ligne" x="70" y="78" width="68" height="6" rx="3" />
        <rect className="fm-i-ligne" x="70" y="92" width="40" height="6" rx="3" />
      </g>
    </svg>
  );
}

/** Illustration « après » : une synthèse relue, cochée. */
function IllustrationApres() {
  return (
    <svg className="fm-av-ill" viewBox="0 0 220 150" aria-hidden="true" focusable="false">
      <rect className="fm-i-feuille" x="40" y="10" width="140" height="130" rx="14" />
      <rect className="fm-i-accent" x="58" y="30" width="70" height="10" rx="5" />
      <rect className="fm-i-texte" x="58" y="54" width="104" height="7" rx="3.5" />
      <rect className="fm-i-texte" x="58" y="70" width="90" height="7" rx="3.5" />
      <rect className="fm-i-texte" x="58" y="86" width="98" height="7" rx="3.5" />
      <circle className="fm-i-pastille" cx="160" cy="118" r="20" />
      <path
        className="fm-i-coche"
        d="M150 118l7 7 13-15"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Gabarit de fiche /fr/formations/<slug> v2027 : composant serveur, aucun JavaScript client. */
export function CorpsFormationFiche2027({ slug }: { slug: string }) {
  const d = preparerFiche(slug);
  if (!d) return null;
  const sur = SURCOUCHE_FICHES[slug] ?? {};
  const faqBas = faqRetrouveeFiche(d);
  const icone = METIERS[slug]?.icone ?? SECTEURS[slug]?.icone ?? "etincelle";
  const nbModules = d.modules.length;
  const titreModules: TexteAccent = sur.titreModules ?? {
    avant: `${MOTS[nbModules] ?? nbModules} `,
    accent: nbModules > 1 ? "modules" : "module",
    apres: ", du cadre à la pratique",
  };
  const titreSituations: TexteAccent = sur.titreSituations ?? {
    avant: `${MOTS[d.situations.length] ?? d.situations.length} situations du quotidien `,
    accent: d.nom,
  };
  const titreAvantApres: TexteAccent = sur.titreAvantApres ?? {
    avant: "Avant, ",
    accent: "après",
  };
  const titreFaq: TexteAccent = sur.titreFaq ?? {
    avant: "Questions sur cette ",
    accent: "formation",
  };
  const titreFin: TexteAccent = sur.titreFin ?? {
    avant: "Formez vos équipes, ",
    accent: "sur leurs dossiers",
  };
  return (
    <CadrePage2027 cle="formation-fiche">
      <FeuillePage2027 cle="formations" />
      <FeuillePage2027 cle="formation-fiche" />
      <SpriteFormations />
      <section className="fm-fiche fo-hero" aria-labelledby="fm-h1">
        <div className="p27-in fm-hero-in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Formations IA", href: "/formations" },
                { nom: d.nomFil, href: `/formations/${d.slug}` },
              ]}
            />
            <h1 className="p27-h p27-h--1" id="fm-h1">
              <TitreAvant texte={d.h1.avant} />
              {d.h1.accent ? (
                <span className="fm-soul">
                  <em className="p27-acc">{d.h1.accent}</em>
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
              ) : null}
            </h1>
            <p className="fo-appui">{d.appui ?? APPUI_FICHE}</p>
            <ul className="fm-pills fo-faits">
              {d.pastilles.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <div className="fm-act">
              <BoutonAppel
                depuis={`formation-${d.slug}`}
                micro
                classe="btn-p p27-btn"
                fleche={<Fleche />}
              />
            </div>
          </div>
          {/* Visuel propre à la fiche : la salle de formation, avec les dossiers de CE métier épinglés dessus. */}
          <figure className="fm-vis fo-vis" aria-hidden="true">
            <Image src={VISUEL_FICHE} alt="" width={480} height={320} unoptimized priority />
            <ul className="fo-notes">
              {d.situations.slice(0, 3).map((s) => (
                <li key={s.titre}>{s.titre}</li>
              ))}
            </ul>
            <span className="fo-cachet">
              <Icone nom={icone} />
            </span>
          </figure>
        </div>
      </section>

      {/* « En bref » : sous le premier écran, toujours visible (texte citable) ; puis la transformation, en une phrase. */}
      <div className="fo-bande">
        <div className="p27-in fo-bande-in">
          <div className="fo-bref">
            <b>En bref</b>
            <p data-en-bref>{d.enBref}</p>
          </div>
          <p className="fo-transfo">{TRANSFORMATION_FICHE}</p>
        </div>
      </div>

      {d.avantApres ? (
        <Section id="avant-apres" etiquette="t-ab">
          <Titre niveau={2} texte={titreAvantApres} large id="t-ab" />
          <div className="fm-ab">
            <div className="fm-ab-av">
              <IllustrationAvant />
              <span className="fm-k">{FICHE.avantApres.avant}</span>
              <p>{d.avantApres.avant}</p>
            </div>
            <span className="fm-fl" aria-hidden="true">
              <Fleche />
            </span>
            <div className="fm-ab-ap">
              <IllustrationApres />
              <span className="fm-k">{FICHE.avantApres.apres}</span>
              <p>{d.avantApres.apres}</p>
            </div>
          </div>
        </Section>
      ) : null}

      {d.situations.length > 0 ? (
        <Section fond="sable" id="usages" etiquette="t-cas">
          <Titre niveau={2} texte={titreSituations} id="t-cas" />
          <ul className="fm-cas">
            {d.situations.map((s, i) => (
              <li className="fm-c" key={s.titre}>
                <span className="fm-pic">
                  <Icone nom={d.iconesSituations?.[i] ?? icone} />
                </span>
                <h3 className="fm-n">{s.titre}</h3>
              </li>
            ))}
          </ul>
          <div className="fm-plus p27-faq">
            <details>
              <summary>
                Le détail des {MOTS[d.situations.length]?.toLowerCase() ?? d.situations.length}{" "}
                situations
              </summary>
              <dl>
                {d.situations.map((s) => (
                  <div key={s.titre}>
                    <dt>{s.titre}</dt>
                    <dd>{s.detail}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </div>
        </Section>
      ) : null}

      <Section fond="mocha" id="programme" etiquette="t-prog">
        <Titre niveau={2} texte={titreModules} id="t-prog" />
        <ol className="fm-mods">
          {d.modules.map((m) => (
            <li className="fm-m" key={m.n}>
              <b aria-hidden="true">{m.n}</b>
              <div>
                <h3>{m.titre}</h3>
                <small>Module {m.n}</small>
              </div>
            </li>
          ))}
        </ol>
        <div
          className="fm-barre"
          role="img"
          aria-label="Répartition du temps : cadre, démonstration, atelier et contrôle"
        >
          {d.barre.map((b) => (
            <span
              className={`fm-bar-${b.cle}`}
              style={{ flexGrow: b.poids }}
              data-l={b.label}
              key={b.cle}
            />
          ))}
        </div>
        <ul className="fm-legende">
          {d.barre.map((b) => (
            <li key={b.cle}>
              <i className={`fm-bar-${b.cle}`} />
              {b.label}
            </li>
          ))}
        </ul>
        <p className="fm-leg2">{FICHE.barre}</p>
      </Section>

      <Section fond="brique" id="renvoi" etiquette="t-ren">
        <div className="fm-split">
          <Titre niveau={2} texte={FICHE.renvoi.titre} id="t-ren" />
          <div className="fm-etape fm-etape--b">
            <span className="fm-k">{FICHE.renvoi.cle}</span>
            <h3 className="fm-t">
              <Link className="fm-cov" href="/fr/journee-ia" prefetch={false}>
                {FICHE.renvoi.carte}
              </Link>
            </h3>
            <p className="fm-d">{FICHE.renvoi.appui}</p>
            <span className="fm-go" aria-hidden="true">
              <Fleche />
            </span>
          </div>
        </div>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} texte={titreFaq} large id="t-faq" />
        {d.faq.length > 0 ? (
          <Faq id="faq-fiche" questions={d.faq} jsonLd autresApres={3} enPlus={faqBas} />
        ) : null}
        <div className="fm-plus p27-faq">
          <details>
            <summary>Objectifs et public</summary>
            <dl>
              {d.publicVise ? (
                <div>
                  <dt>Pour qui</dt>
                  <dd>{d.publicVise}</dd>
                </div>
              ) : null}
              {d.objectifs.length > 0 ? (
                <div>
                  <dt>À l’issue, le participant est capable de</dt>
                  <dd>
                    <ul className="fm-obj">
                      {d.objectifs.map((o) => (
                        <li key={o}>{o}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ) : null}
              {d.benefice ? (
                <div>
                  <dt>Ce que la direction y gagne</dt>
                  <dd>{d.benefice}</dd>
                </div>
              ) : null}
            </dl>
          </details>
          <details>
            <summary>Format, matériel, évaluation et prix</summary>
            <dl>
              <div>
                <dt>Format</dt>
                <dd>{d.pratique.format}</dd>
              </div>
              {d.pratique.materiel ? (
                <div>
                  <dt>Matériel</dt>
                  <dd>{d.pratique.materiel}</dd>
                </div>
              ) : null}
              {d.pratique.evaluation ? (
                <div>
                  <dt>Évaluation des acquis</dt>
                  <dd>{d.pratique.evaluation}</dd>
                </div>
              ) : null}
              <div>
                <dt>Accessibilité</dt>
                <dd>{FICHE.accessibilite}</dd>
              </div>
              <div>
                <dt>Prix</dt>
                <dd>{FICHE.prixTexte}</dd>
              </div>
            </dl>
          </details>
        </div>
        <p className="fm-maj">
          Page mise à jour le <time dateTime={DATE_MAJ_2027}>{DATE_MAJ_2027_LISIBLE}</time> ·{" "}
          <Link href="/fr/equipe/williams" prefetch={false}>
            Williams Jullin
          </Link>
          , fondateur d’Axion-IA.com
        </p>
      </Section>

      {d.voisines.length > 0 ? (
        <Section fond="sable" id="voisines" etiquette="t-v">
          <Titre
            niveau={2}
            texte={{
              avant: "D’autres ",
              accent:
                d.categorie === "secteur"
                  ? "secteurs"
                  : d.categorie === "metier"
                    ? "métiers"
                    : "formations",
            }}
            large
            id="t-v"
          />
          <nav className="fm-voisines" aria-label="Autres formations">
            {d.voisines.map((v) => (
              <Link
                key={v.href}
                href={`/fr${v.href}`}
                prefetch={false}
                aria-label={`Formation IA ${v.nom}`}
              >
                {v.icone ? <Icone nom={v.icone} /> : null}
                {v.nom}
              </Link>
            ))}
            <Link href={`/fr${d.listeHref}`} prefetch={false}>
              {d.listeNom}
            </Link>
          </nav>
        </Section>
      ) : null}

      <BandeauNuit titre={titreFin} appui={FICHE.finAppui} classe="fm-nuit">
        <BoutonAppel
          depuis={`formation-${d.slug}-fin`}
          classe="btn-p clair p27-btn"
          fleche={<Fleche />}
        />
        <Link href="/fr/contact" prefetch={false}>
          Une question ? Nous écrire
        </Link>
        <nav className="fm-liens" aria-label={FICHE.fin.liens}>
          <Link href="/fr/formations" prefetch={false}>
            Toutes les formations
          </Link>
          <Link href="/fr/journee-ia" prefetch={false}>
            La Journée IA
          </Link>
        </nav>
      </BandeauNuit>
      <FaqRetrouvee sujet="cette formation" questions={faqBas} />
      <JsonLd graphe={grapheFiche2027(d)} />
    </CadrePage2027>
  );
}
