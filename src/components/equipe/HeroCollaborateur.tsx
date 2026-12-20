import type { ContenuFiche, FichePublique } from "@/lib/equipe";
import { ActionsFiche } from "./ActionsFiche";
import { MENTION_NOUVEL_ARRIVANT } from "@/lib/equipe/nouvel-arrivant";
import {
  libellePastille,
  phrasesReponse,
  segmenterReponse,
  titreFiche,
} from "@/lib/equipe/reponse-courte";
import { PastilleCategorie } from "./PastilleCategorie";
import { PortraitCollaborateur } from "./PortraitCollaborateur";
import { HAUTEUR_CARTE, LARGEUR_CARTE, projeter } from "@/lib/equipe/geo";
import { FOND_FRANCE_PATH } from "./fond-france";

/** Siège d'Axion-IA.com (Grenoble) sur la carte du héros de la page du fondateur. */
const SIEGE = projeter(45.1885, 5.7245);
import { aUnContour, villesDuDepartement } from "./CarteDepartement";
import { CONTOURS_DEPARTEMENTS } from "./contours-departements";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { avecMarque } from "./marque";
import { anneesDeMetier } from "./RepereCollaborateur";
import { nomDepartementSansArticle } from "@/lib/equipe/departements";
import { phraseAccroche } from "@/lib/equipe/promesse-reponse";

/** « 27 novembre 2026 » : jour civil à Paris (une mise à jour à 00 h 30 heure de Paris est du jour même). */
export function dateLisible(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Héros de la fiche : l'UNIQUE H1 (le nom), puis la réponse auto-portante, sur fond foncé.
 * Sur mobile le portrait passe AVANT le texte (`.portrait{order:-1}`) : la photo est l'élément LCP, préchargée
 * et prioritaire ; son arche a un ratio fixe (4:5 sous 600 px) réservé : CLS 0. Aucune animation sur H1 ni réponse.
 * Les preuves (pastilles) et les chiffres suivent le bandeau défilant : voir `PreuvesFiche`.
 */
export function HeroCollaborateur({
  fiche,
  contenu,
  filAriane = false,
  contact,
  hub,
  promesse = false,
  logoPhoto = false,
}: {
  fiche: FichePublique;
  contenu: ContenuFiche;
  /** Page de contact de la personne allumée : le bouton plein devient « Écrire à Prénom » (avec sa photo). */
  contact?: { href: string; libelle: string };
  /** Fil d'Ariane dans le héros (maquettes : « Accueil / Équipe / Prénom ») ; la route retire alors sa bande. */
  filAriane?: boolean;
  /** Hub du type, seulement s'il est indexable (N ≥ 2) : 4e niveau du fil d'Ariane + lien vers le hub. */
  hub?: { href: string; libelle: string };
  /** Information de la personne promise (`promesseInformation`) ; défaut : rien promis. */
  promesse?: boolean;
  /** Logo rectangulaire d'Axion-IA.com posé sur la photo (`equipe.logo_photo`), collaborateur seulement. */
  logoPhoto?: boolean;
}) {
  // Réponses v2 (collaborateur, ou fondateur sur le même gabarit) : haut de page de GAB-2 ; les autres
  // fiches gardent le rendu historique.
  const v2 = contenu.v2;
  const titre = v2 ? (v2.affichage?.titre ?? titreFiche(fiche)) : "";
  // Dirigeant principal : le nom de famille en terracotta italique (deux mots exactement).
  const mots = fiche.nom.split(" ");
  const nomEnDeuxTemps = fiche.estDirigeantPrincipal && mots.length >= 2;
  // Page de Williams : pas de CSS_FICHE_V4_AJOUTS, l'arche reste pleine largeur (~358 px) sur téléphone.
  const sizesHero = fiche.estDirigeantPrincipal
    ? "(min-width: 1180px) 360px, (min-width: 900px) 440px, 360px"
    : "(min-width: 1180px) 360px, (min-width: 900px) 440px, (min-width: 600px) 360px, 240px";
  const premiers = mots.slice(0, -1).join(" ");
  const dernier = mots[mots.length - 1];
  const reste = v2 ? titre.slice(fiche.nom.length).replace(/^,?\s*/, "") : "";
  const ans = v2 ? anneesDeMetier(v2, Number(contenu.dateMiseAJour.slice(0, 4))) : null;
  const tuileCarte = Boolean(v2) && aUnContour(fiche.departement);
  const nomDep = nomDepartementSansArticle(fiche.departement);
  const codeDep = (fiche.departement ?? "").trim();
  const libelleCarte = [fiche.ville ?? nomDep, codeDep].filter(Boolean).join(" · ");
  return (
    <header data-fond="fonce" className="s vif hero overflow-x-clip">
      <div className="w">
        {filAriane ? (
          <nav className="ar" aria-label="Fil d'Ariane">
            <ol>
              <li>
                <Link href="/">Accueil</Link>
              </li>
              <li>
                <Link href="/equipe">Équipe</Link>
              </li>
              {hub ? (
                <li>
                  <Link href={hub.href as never}>{hub.libelle}</Link>
                </li>
              ) : null}
              <li aria-current="page">{fiche.nom}</li>
            </ol>
          </nav>
        ) : null}
        {filAriane && hub ? (
          <p className="lienhub" data-lien="hub-type">
            <Link href={hub.href as never}>Voir les autres collaborateurs de l&apos;équipe</Link>
          </p>
        ) : null}
        <div className="hg">
          <div className="ht">
            {/* Pastille de catégorie : gardée pour les lecteurs d'écran (la maquette dit la même chose dans le sous-titre). */}
            <span className="sr">
              <PastilleCategorie
                categorie={fiche.categorie}
                {...(v2
                  ? { libelle: v2.affichage?.pastille ?? libellePastille(fiche.accord) }
                  : {})}
              />
            </span>
            <h1>
              {v2 ? (
                <>
                  <span className="pn">
                    <span data-origine="personne">{fiche.nom}</span>
                    {titre.slice(fiche.nom.length).startsWith(",") ? "," : ""}
                    <Feutre />
                  </span>{" "}
                  <span className="sous">
                    <span>{avecMarque(reste || titre.slice(fiche.nom.length))}</span>
                  </span>
                </>
              ) : nomEnDeuxTemps ? (
                <>
                  <span className="pn">
                    {premiers}
                    <Feutre />
                  </span>{" "}
                  <span className="sous">
                    <span>{dernier}</span>
                  </span>
                </>
              ) : (
                <span className="pn">
                  {fiche.nom}
                  <Feutre />
                </span>
              )}
            </h1>
            {contenu.sousTitre ? (
              <p
                className="acc"
                {...(v2
                  ? { "data-origine": fiche.categorie === "apporteur" ? "commun" : "personne" }
                  : {})}
              >
                {avecMarque(contenu.sousTitre)}
              </p>
            ) : null}
            {fiche.nouvelArrivant ? (
              // Contrat contresigné depuis moins de 60 jours : point framboise à anneau + texte (jamais la couleur seule).
              <p
                data-nouvel-arrivant="true"
                className="mt-3 inline-flex items-center gap-3 text-base font-bold text-[var(--color-pep-framboise-soft)]"
              >
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-full bg-[var(--color-pep-framboise-vif)] shadow-[0_0_0_2px_var(--color-pep-framboise-soft),0_0_0_4px_var(--color-pep-framboise-vif)]"
                />
                {MENTION_NOUVEL_ARRIVANT}
              </p>
            ) : null}
            {/* Réponse auto-portante : les trois accroches déclarées au JSON-LD (`speakable`). */}
            <p
              className="rep speakable"
              itemProp="text"
              data-answer=""
              {...(v2 ? { "data-origine": "commun" } : {})}
            >
              {v2
                ? !fiche.estDirigeantPrincipal
                  ? // Collaborateur : la 1re phrase reste visible, les suivantes sont repliées sur téléphone
                    // (`.dbl`) mais restent dans la page, lues par les moteurs et les résumés IA.
                    phrasesReponse(fiche.reponseQui).map((phrase, k) => {
                      const morceaux = segmenterReponse(phrase, v2).map((p, i) =>
                        p.personne ? (
                          <span key={i} data-origine="personne">
                            {p.texte}
                          </span>
                        ) : (
                          p.texte
                        ),
                      );
                      return k === 0 ? (
                        <span key={k}>{morceaux}</span>
                      ) : (
                        <span key={k}>
                          {" "}
                          <span className="dbl">{morceaux}</span>
                        </span>
                      );
                    })
                  : segmenterReponse(fiche.reponseQui, v2).map((p, i) =>
                      p.personne ? (
                        <span key={i} data-origine="personne">
                          {p.texte}
                        </span>
                      ) : (
                        p.texte
                      ),
                    )
                : fiche.reponseQui}
            </p>
            <div className="actions">
              <ActionsFiche
                fiche={fiche}
                contenu={contenu}
                emplacement="hero"
                fond="fonce"
                v4
                {...(contact ? { contact } : {})}
              />
            </div>
            {v2 && !fiche.estDirigeantPrincipal ? (
              <p className="ras">
                <svg
                  viewBox="0 0 20 20"
                  width="22"
                  height="22"
                  aria-hidden="true"
                  focusable="false"
                >
                  <use href="#i-sh" />
                </svg>
                <span>
                  <span>{phraseAccroche(fiche.nom, fiche.accord, promesse)}</span>
                </span>
              </p>
            ) : null}
            {/* Fiche d'un collaborateur : la date de mise à jour est dans le bandeau de fin (maquettes : rien ici). */}
            {v2 && !fiche.estDirigeantPrincipal ? null : (
              <p className="maj">
                Mis à jour le{" "}
                <time dateTime={contenu.dateMiseAJour}>{dateLisible(contenu.dateMiseAJour)}</time>
              </p>
            )}
          </div>
          <figure className="portrait">
            <div className="arche plein">
              <PortraitCollaborateur
                fiche={fiche}
                priority
                arche
                sizes={sizesHero}
                className="portrait-photo"
              />
              {logoPhoto && v2 && !fiche.estDirigeantPrincipal ? (
                <Image
                  src="/logo-axion-ia-rectangle-sombre.png"
                  width={1276}
                  height={541}
                  alt=""
                  aria-hidden="true"
                  className="logo-photo"
                  sizes="(min-width: 600px) 132px, 88px"
                  fetchPriority="low"
                />
              ) : null}
            </div>
            {fiche.estDirigeantPrincipal && v2 ? (
              <>
                <span className="stk s1">Fondateur</span>
                <div className="tl t1">
                  <svg
                    viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d={FOND_FRANCE_PATH} className="fs" />
                    {SIEGE ? (
                      <>
                        <circle cx={SIEGE.x} cy={SIEGE.y} r="60" className="ft" />
                        <circle cx={SIEGE.x} cy={SIEGE.y} r="24" className="fi" />
                      </>
                    ) : null}
                  </svg>
                  <span>Siège · Grenoble</span>
                </div>
                <div className="tl t2">
                  <b>CEO</b>
                  <span>d’Axion-IA.com</span>
                </div>
                <svg
                  className="stamp"
                  viewBox="0 0 104 104"
                  width="78"
                  height="78"
                  aria-hidden="true"
                  focusable="false"
                >
                  <circle cx="52" cy="52" r="52" className="sb" />
                  <circle cx="52" cy="52" r="14" className="sc" />
                  <path d="M45 59 52 44l7 15M47.5 54.5h9" className="sp" />
                  <path
                    id="cercle-fondateur"
                    className="sn"
                    d="M16 52a36 36 0 1 1 72 0a36 36 0 1 1-72 0"
                  />
                  <text>
                    <textPath href="#cercle-fondateur" textLength="218" lengthAdjust="spacing">
                      Axion-IA.com · Fondateur · CEO ·{" "}
                    </textPath>
                  </text>
                </svg>
              </>
            ) : (
              <>
                {libelleCarte ? <span className="stk s1">{libelleCarte}</span> : null}
                {tuileCarte ? (
                  <div className="tl t1">
                    <TuileDepartement departement={fiche.departement} ville={fiche.ville} />
                    <span>{libelleCarte}</span>
                  </div>
                ) : null}
                {ans !== null ? (
                  <div className="tl t2">
                    <b>{ans}</b>
                    <span>ans de métier</span>
                  </div>
                ) : null}
                {v2 ? <Tampon lieu={fiche.ville} /> : null}
              </>
            )}
            <figcaption className="cap">
              <span>
                {fiche.photo?.src && !fiche.estDirigeantPrincipal
                  ? fiche.photo.alt
                  : avecMarque(
                      v2 ? titre : `${fiche.nom}${fiche.fonction ? `, ${fiche.fonction}` : ""}`,
                    )}
              </span>
            </figcaption>
          </figure>
        </div>
      </div>
    </header>
  );
}

/**
 * Tampon rond sur la photo (maquette v4) : « Axion-IA.com · Ville · » écrit en rond autour d'un « A » (le mot
 * « réseau » de la maquette n'est pas repris : il n'est permis que dans le lien « Rejoindre le réseau »).
 * Décoratif, SVG seul, aucun JavaScript. Le texte occupe toujours le même tour de cercle (`textLength`) ;
 * un nom de ville long réduit la taille des lettres plutôt que de les serrer.
 */
function Tampon({ lieu }: { lieu: string | null | undefined }) {
  const texte = lieu ? `Axion-IA.com · ${lieu} · ` : "Axion-IA.com · start-up française · ";
  const taille = Math.min(11.5, (9.6 * 29) / texte.length);
  return (
    <svg
      className="stamp"
      viewBox="0 0 104 104"
      width="78"
      height="78"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="52" cy="52" r="52" className="sb" />
      <circle cx="52" cy="52" r="14" className="sc" />
      <path d="M45 59 52 44l7 15M47.5 54.5h9" className="sp" />
      <path id="cercle" className="sn" d="M16 52a36 36 0 1 1 72 0a36 36 0 1 1-72 0" />
      <text fontSize={taille.toFixed(2)} fontWeight="800" className="st">
        <textPath href="#cercle" textLength="218" lengthAdjust="spacing">
          {texte}
        </textPath>
      </text>
    </svg>
  );
}

/**
 * Tuile « département » du héros (maquette) : le contour plein, la pastille de la ville au bon endroit,
 * sans étiquette. Même repère que la carte de la zone (`CONTOURS_DEPARTEMENTS`).
 */
function TuileDepartement({
  departement,
  ville,
}: {
  departement: string | null | undefined;
  ville: string | null | undefined;
}) {
  const brut = (departement ?? "").trim().toUpperCase();
  const code = /^\d$/.test(brut) ? `0${brut}` : brut;
  const c = CONTOURS_DEPARTEMENTS[code];
  if (!c) return null;
  const ici = villesDuDepartement(code, ville, 1).find((v) => v.ici);
  const marge = 8;
  const r = Math.max(c.w, c.h) * 0.05;
  return (
    <svg
      viewBox={`${-marge} ${-marge} ${c.w + marge * 2} ${c.h + marge * 2}`}
      aria-hidden="true"
      focusable="false"
    >
      <path d={c.p} className="fs" />
      {ici ? (
        <>
          <circle cx={ici.x} cy={ici.y} r={r} className="ft" />
          <circle cx={ici.x} cy={ici.y} r={r * 0.37} className="fi" />
        </>
      ) : null}
    </svg>
  );
}

/** Trait de feutre sous le prénom (tracé en CSS seul, coupé par `prefers-reduced-motion`). */
function Feutre() {
  return (
    <svg
      className="feutre"
      viewBox="0 0 300 20"
      width="300"
      height="20"
      aria-hidden="true"
      focusable="false"
    >
      <path className="trace" pathLength="1" d="M4 12C60 4 120 16 180 8s90 2 116 4" />
    </svg>
  );
}
