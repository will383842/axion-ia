import { Link } from "@/i18n/navigation";
import type { ContenuFiche, FichePublique } from "@/lib/equipe";
import { depuisEquipe } from "@/lib/equipe/reponse-courte";
import { Check } from "lucide-react";
import {
  APPEL_WILLIAMS,
  CHANGEMENTS_WILLIAMS,
  PARCOURS_CEO,
  PASTILLES_WILLIAMS,
  REPERES_WILLIAMS,
  RUBAN_LIEUX,
  RUBAN_OFFRES,
  ZONE_WILLIAMS,
} from "@/content/equipe/williams-v10b";
import { BlocAvis } from "@/components/reviews/BlocAvis";
import { HAUTEUR_CARTE, LARGEUR_CARTE, projeter } from "@/lib/equipe/geo";
import { ActionsFiche } from "./ActionsFiche";
import { Rassurance } from "./BlocsTransformation";
import { BarreContact } from "./BarreContact";
import { FaqFiche } from "./FaqFiche";
import { HeroCollaborateur } from "./HeroCollaborateur";
import { MethodeCollaborateur } from "./MethodeCollaborateur";
import { PortraitCollaborateur } from "./PortraitCollaborateur";
import { PiedFiche } from "./PiedFiche";
import { QuiDirigeFiche } from "./QuiDirigeFiche";
import { ReseauFiche } from "./ReseauFiche";
import { SectionsPersonneA } from "./SectionsPersonneA";
import { Fleche, Ill, SectionPersonne } from "./SectionPersonne";
import { ServicesEtDirection } from "./ServicesEtDirection";
import { CSS_FICHE_V4 } from "./fiche-v4-css";
import { CSS_FICHE_V4_MOBILE } from "./fiche-v4-mobile-css";
import { CSS_WILLIAMS } from "./fiche-williams-css";
import { CONTOUR_FRANCE_PATH } from "@/lib/carte-france/trace-contour";
import { SPRITE_FICHE_SVG } from "./sprite-fiche";
import { iconeDe } from "./visuels/icones";
import { SectionFiche } from "./visuels/SectionFiche";

/** Grenoble (siège) sur la carte de France : seule ville montrée. */
const GRENOBLE = projeter(45.1885, 5.7245);

function Souligne({ mot }: { mot: string }) {
  return (
    <span className="hl">
      {mot}
      <svg
        className="hlm"
        viewBox="0 0 200 20"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path vectorEffect="non-scaling-stroke" d="M4 12C40 6 90 16 140 9s46 2 56 3" />
      </svg>
    </span>
  );
}

/** Minuscule initiale : « Devis à la main, puis devis préparés. » */
function enSuite(avant: string, apres: string): string {
  const a = avant.replace(/[.\s]+$/, "");
  const b = apres.replace(/[.\s]+$/, "");
  return `${a}, puis ${b.charAt(0).toLowerCase()}${b.slice(1)}.`;
}

/**
 * Page de Williams (`/fr/equipe/williams`) : même gabarit que les fiches, mais les sections suivent
 * l'ORDRE de la maquette validée `gabarit/v10b/maquette-williams.html` (propre à cette page : les fiches
 * des collaborateurs gardent `SECTIONS_PAGE`). Server Component. Une donnée « à fournir par Williams »
 * absente masque sa section ou sa carte : jamais un texte provisoire.
 */
export function FicheWilliams({ fiche, contenu }: { fiche: FichePublique; contenu: ContenuFiche }) {
  const v2 = contenu.v2;
  if (!v2) return null;
  const prenom = "Williams";
  const hrefContact = `/contact?depuis=${depuisEquipe(fiche.slug)}`;
  const etapes = [...v2.etapes.map((e) => ({ periode: e.periode, titre: e.texte, texte: "" }))];
  const { cheminIa: _c, arrivee: _a, ...reste } = v2;
  const quiEst = { ...reste, etapes: [], secteurs: [] };
  const citation = v2.citations[0];
  // Parcours : section masquée tant que Williams n'a fourni ni étape ni citation (jamais une case vide).
  const aParcours = v2.etapes.length > 0 || Boolean(citation);
  const casAvantApres = contenu.avantApres?.lignes ?? [];
  const exemples = !/accord/.test(contenu.avantApres?.phrase ?? "");
  const faqEntete = contenu.entetes?.faq ?? {
    surTitre: "Questions",
    question: "Questions fréquentes",
  };
  const actions = (
    <ActionsFiche
      fiche={fiche}
      contenu={contenu}
      emplacement="cta"
      fond="terracotta"
      v4
      contact={{ href: hrefContact, libelle: `Écrire à ${prenom}` }}
    />
  );
  return (
    <div className="fv4">
      <style
        dangerouslySetInnerHTML={{ __html: CSS_FICHE_V4 + CSS_WILLIAMS + CSS_FICHE_V4_MOBILE }}
      />
      <svg
        width="0"
        height="0"
        style={{ position: "absolute" }}
        aria-hidden="true"
        focusable="false"
        dangerouslySetInnerHTML={{ __html: `<defs>${SPRITE_FICHE_SVG}</defs>` }}
      />
      {/* 1. Héros */}
      <HeroCollaborateur fiche={fiche} contenu={contenu} />

      {/* 2. Bandeau défilant */}
      <div className="rubs">
        <div className="rub" aria-hidden="true">
          {[
            { classe: "b-sol", piste: "piste", mots: RUBAN_OFFRES },
            { classe: "b-ter", piste: "piste piste-r", mots: RUBAN_LIEUX },
          ].map((r) => (
            <div key={r.classe} className={`bd ${r.classe}`}>
              <div className={r.piste}>
                {[0, 1].map((k) => (
                  <ul key={k}>
                    {r.mots.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                    {r.mots.map((m) => (
                      <li key={`d-${m}`} className="d">
                        {m}
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Les repères */}
      <section
        id="reperes"
        aria-labelledby="reperes-titre"
        data-fond="clair"
        className="s fond preuves"
      >
        <div className="w">
          <h2 id="reperes-titre">Les repères</h2>
          <ul className="pr">
            {PASTILLES_WILLIAMS.map((p) => {
              const Icone = iconeDe(p.icone) ?? Check;
              return (
                <li key={p.libelle}>
                  <span className="pil">
                    <Icone aria-hidden="true" focusable="false" />
                    {p.libelle}
                  </span>
                </li>
              );
            })}
          </ul>
          <ul aria-label="Repères sur Axion-IA.com" className="nums reperes">
            {REPERES_WILLIAMS.map((r, i) => (
              <li key={r.libelle} className={`n${i + 1} rv`}>
                <span className="nl">{r.libelle}</span>
                <span className="nv">
                  {r.valeur}
                  {r.unite ? <small>{r.unite}</small> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 4. Méthode */}
      {contenu.methode ? (
        <MethodeCollaborateur
          donnees={{ ...contenu.methode, conclusion: undefined }}
          entete={{
            surTitre: "Méthode",
            question: contenu.methode.titre,
            ...(contenu.methode.conclusion ? { reponse: contenu.methode.conclusion } : {}),
          }}
        />
      ) : null}

      {/* 5. Qui est Williams (colonne de tuiles à droite) */}
      <SectionsPersonneA
        personne={{
          prenom: fiche.nom.split(" ")[0] ?? fiche.nom,
          accord: fiche.accord,
          ville: undefined,
          departement: undefined,
        }}
        v2={quiEst}
        portrait={<PortraitCollaborateur fiche={fiche} carre decoratif sizes="200px" />}
        tuiles={contenu.identite}
        note="Les collaborateurs et les spécialistes d’Axion-IA.com réalisent les missions."
      />

      {/* 6. Parcours */}
      {aParcours ? (
        <SectionPersonne id="parcours" titre={`Le parcours de ${prenom}`} fond="tendre">
          <div className={citation ? "pg" : "pg pg1"}>
            <div className="rv">
              <h3>
                Avant <span className="whitespace-nowrap">Axion-IA.com</span>
              </h3>
              <ol className="frise">
                {etapes.map((e, i) => (
                  <li key={i}>
                    <span data-origine="personne" className="dt">
                      {e.periode}
                    </span>
                    <h4 data-origine="personne">{e.titre}</h4>
                    {e.texte ? <p>{e.texte}</p> : null}
                  </li>
                ))}
              </ol>
              <h3>
                Avec <span className="whitespace-nowrap">Axion-IA.com</span>
              </h3>
              <p data-origine="personne">
                {PARCOURS_CEO.titre}. {PARCOURS_CEO.texte}
              </p>
            </div>
            {citation ? (
              <div className="ap inc rv">
                <svg
                  viewBox="0 0 48 48"
                  width="52"
                  height="52"
                  aria-hidden="true"
                  focusable="false"
                >
                  <use href="#i-q" />
                </svg>
                <h3>
                  Pourquoi <span className="whitespace-nowrap">Axion-IA.com</span>
                </h3>
                <p data-origine="personne">{citation}</p>
              </div>
            ) : null}
          </div>
        </SectionPersonne>
      ) : null}

      {/* 7. Ce que nous faisons */}
      {contenu.rassurance ? (
        <Rassurance
          donnees={contenu.rassurance}
          {...(contenu.entetes?.rassurance ? { entete: contenu.entetes.rassurance } : {})}
        />
      ) : null}

      {/* 8. Où nous intervenons, avec la carte */}
      <SectionPersonne id="zone" titre={ZONE_WILLIAMS.titre} fond="fond" grille="zg">
        <figure className="cz cz-fr rv">
          <svg
            viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
            role="img"
            aria-labelledby="carte-w-titre carte-w-desc"
          >
            <title id="carte-w-titre">Là où nous intervenons</title>
            <desc id="carte-w-desc">
              Partout en France. Le siège d’Axion-IA.com est à Grenoble.
            </desc>
            <path d={CONTOUR_FRANCE_PATH} className="fz" />
            {GRENOBLE ? <circle cx={GRENOBLE.x} cy={GRENOBLE.y} r="16" className="fp" /> : null}
          </svg>
          <span className="pl" aria-hidden="true">
            Siège · Grenoble
          </span>
          <span className="zn" aria-hidden="true">
            France
          </span>
        </figure>
        <div className="rv">
          <h2 id="zone-titre">{ZONE_WILLIAMS.titre}</h2>
          {v2.zone ? <p className="cit">{v2.zone}</p> : null}
          <ul className="communes" aria-label="Repères">
            {ZONE_WILLIAMS.pastilles.map((p) => (
              <li key={p} className="pil">
                {p}
              </li>
            ))}
          </ul>
          <div className="zl">
            {ZONE_WILLIAMS.liens.map((l) => (
              <Link key={l.href} href={l.href as never}>
                <span>
                  <span>{l.titre}</span>
                  <small>{l.precision}</small>
                </span>
                <Fleche taille={26} />
              </Link>
            ))}
          </div>
        </div>
      </SectionPersonne>

      {/* 9. Avant, après */}
      {casAvantApres.length > 0 ? (
        <SectionPersonne
          id="avant-apres"
          titre={
            <>
              Avant, <Souligne mot="après" />
            </>
          }
          fond="noir"
          enTete={
            contenu.avantApres?.phrase ? <p className="chap">{contenu.avantApres.phrase}</p> : null
          }
        >
          <div className="tg">
            {casAvantApres.slice(0, 3).map((l, i) =>
              i === 0 ? (
                <blockquote key={l.avant} className="aff rv">
                  <span className="gm" aria-hidden="true" />
                  <p>{enSuite(l.avant, l.apres)}</p>
                  <footer>{exemples ? "Exemple" : "Avec l’accord écrit du client"}</footer>
                </blockquote>
              ) : (
                <blockquote key={l.avant} className={`pos p${i} inc rv`}>
                  <p>{enSuite(l.avant, l.apres)}</p>
                  <footer>{exemples ? "Exemple" : "Avec l’accord écrit du client"}</footer>
                </blockquote>
              ),
            )}
          </div>
        </SectionPersonne>
      ) : null}

      {/* 10. Ce que nous changeons */}
      <SectionPersonne id="pourquoi-axion" titre="Ce que nous changeons" fond="pq">
        <ul className="rg">
          {CHANGEMENTS_WILLIAMS.map((c, i) => (
            <li key={c.titre} className={`rs r${i + 1} rv`}>
              <Ill id={c.ill} taille={96} />
              <h3>{c.titre}</h3>
              <p>{c.texte}</p>
            </li>
          ))}
        </ul>
      </SectionPersonne>

      {/* 11. Ce qu'Axion-IA.com réalise */}
      <ServicesEtDirection v2={v2} />

      {/* 12. Avis : seulement des avis publiés, rien sinon */}
      <BlocAvis
        portee={{ genre: "tous" }}
        titre="Ce que disent les clients d'Axion-IA.com"
        ton="chaud"
        habillage="fiche"
        chapeau="Des avis sur les prestations d'Axion-IA.com, partout en France."
      />

      {/* 13. Partout en France */}
      <ReseauFiche ville={undefined} />

      {/* 14. FAQ */}
      {contenu.faq.length > 0 ? (
        <SectionFiche id="faq" ton="ivoire" entete={faqEntete}>
          <FaqFiche
            items={contenu.faq}
            questionsEnTitre={false}
            encart={
              <aside className="faqd" aria-label="Une autre question">
                <span className="mp3" aria-hidden="true">
                  <PortraitCollaborateur fiche={fiche} carre decoratif sizes="64px" />
                </span>
                <div>
                  <b>Une autre question ?</b>
                  <Link href={hrefContact as never} className="lt">
                    Écrire à {prenom}
                    <Fleche />
                  </Link>
                </div>
              </aside>
            }
          />
        </SectionFiche>
      ) : null}

      {/* 15-16. Écrire à Williams, puis Qui dirige */}
      <section
        id="appel"
        aria-labelledby="appel-titre"
        data-fond="terracotta"
        className="s grad ctc arc"
      >
        <div className="w">
          <div className="cg">
            <div>
              <h2 id="appel-titre">
                Écrire à {prenom} ou <Souligne mot="réserver" /> une visio
              </h2>
              <p className="ch">{APPEL_WILLIAMS.texte}</p>
              <div className="btns">{actions}</div>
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
                <span>{APPEL_WILLIAMS.rassurance}</span>
              </p>
            </div>
            <figure className="qt2 inc rv">
              <blockquote>
                <p>{APPEL_WILLIAMS.citation}</p>
              </blockquote>
              <figcaption>{APPEL_WILLIAMS.signature}</figcaption>
            </figure>
          </div>
          <QuiDirigeFiche surPageFondateur />
        </div>
      </section>

      {/* 17-18. Rejoindre, liens */}
      <PiedFiche v2={{ fondateur: true }} />
      <BarreContact>
        <ActionsFiche
          fiche={fiche}
          contenu={contenu}
          emplacement="barre"
          classeBouton="min-h-12 flex-1 px-3 text-sm"
          contact={{ href: hrefContact, libelle: `Écrire à ${prenom}` }}
        />
      </BarreContact>
    </div>
  );
}
