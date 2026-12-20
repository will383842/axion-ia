/**
 * Secteur × activité v2027 (`/fr/secteurs/<slug>/<activité>`) : gabarit livré `noindex, follow`, contenu volontairement
 * différent de la fiche secteur (tâches 2 à 5, exemple propre, questions dans l'ordre inverse). FICHE-SEO :
 * recommandation = garder le 301 actuel (next.config.ts, zone interdite) ; ce corps ne devient visible que le jour
 * où la redirection est levée. Aucun JSON-LD de contenu : le fil d'Ariane seulement.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";

import {
  AppelFinal,
  AvantApres,
  Bande,
  BarreCollee,
  BoutonAppel,
  CarteTache,
  Credits,
  FaqSc,
  Feuille,
  Fil,
  H2,
  Lexique,
  LienFl,
  MiseAJour,
  Micro,
  OffreJournee,
  Photo,
  ScriptSecteurs,
  TEINTES_CARTES,
  Typo,
  adresse,
} from "./commun";
import { ACTIVITES_2027, activiteParSlug, secteurParSlug, titreActivite } from "./contenu-2027";
import { Icone } from "./icones";

/** Met en minuscules sauf les sigles (« BTP & immobilier », « RH & recrutement »). */
export const minusculeSauSigles = (t: string): string =>
  t.replace(/[\p{L}\p{N}'’-]+/gu, (m) =>
    m.length > 1 && m === m.toUpperCase() ? m : m.toLowerCase(),
  );

export function CorpsActivite2027({ secteur, activite }: { secteur: string; activite: string }) {
  const s = secteurParSlug(secteur);
  const a = activiteParSlug(activite);
  if (!s || !a) return null;
  const autres = ACTIVITES_2027.filter((x) => x.slug !== a.slug);
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Secteurs", href: "/secteurs" },
    { nom: s.label, href: `/secteurs/${s.slug}` },
    { nom: a.nom, href: `/secteurs/${s.slug}/${a.slug}` },
  ];
  const faq = [3, 2, 1, 0].flatMap((i) => (s.faq[i] ? [s.faq[i]] : []));
  return (
    <CadrePage2027 cle="secteur-activite">
      <Feuille />
      <div className="sc-pg">
        <Bande fond="peche" extra="sc-hero" etiquette="hero-heading">
          <div>
            <Fil items={fil} />
            <span className="sc-pastille">
              <span className="pp">
                <Icone id={a.pic} />
              </span>
              Pour le secteur <Typo t={s.mid} />
            </span>
            <h1 className="sc-h1 long" id="hero-heading">
              <Typo t={titreActivite(a.nom, s.dans)} />
            </h1>
            <div className="sc-bref">
              <p data-en-bref>
                <span className="nw">Axion-IA.com</span> propose cette solution aux professionnels
                du secteur <Typo t={s.mid} />, dans vos locaux, partout en France.{" "}
                <Typo t={a.appui} /> Les exemples partent de vos tâches.
              </p>
            </div>
            <div className="sc-act">
              <BoutonAppel depuis={`secteur-${s.slug}-${a.slug}`} />
              <Link className="lien-fl" href={adresse(a.href)} prefetch={false}>
                Voir la page <Typo t={a.nom} />
              </Link>
            </div>
            <Micro />
          </div>
          <figure className="sc-ph">
            <Photo
              slug={s.slug}
              taille={1200}
              alt={s.alt}
              sizes="(max-width:899px) 100vw, 560px"
              priorite
            />
            <figcaption>
              Photo d’illustration :{" "}
              <a href={s.credit.url} rel="nofollow noopener" target="_blank">
                {s.credit.nom}, Unsplash
              </a>
            </figcaption>
          </figure>
        </Bande>

        <Bande id="taches" etiquette="t-t">
          <H2
            id="t-t"
            titre={{ avant: "Ce que vos équipes sauront ", accent: "faire", apres: "" }}
          />
          <ul className="sc-tk q4 sc-car" aria-label="Exemples de tâches">
            {s.taches.slice(1, 5).map((t, k) => (
              <CarteTache
                key={t.titre}
                icone={t.icone}
                titre={t.titre}
                avant={t.avant}
                apres={t.apres}
                numero={k + 1}
                etiquetteNumero="Exemple"
                teinte={TEINTES_CARTES[(k + 2) % 5]!}
              />
            ))}
          </ul>
          <div className="m-v" aria-hidden="true">
            Faites défiler →
          </div>
        </Bande>

        <Bande fond="sable" id="avant-apres" etiquette="t-ap">
          <H2 id="t-ap" titre={{ avant: "Un exemple, avant et ", accent: "après", apres: "" }} />
          <p className="sc-nul">Exemple type, pour illustrer : aucune donnée réelle.</p>
          <AvantApres avant={s.exempleAvant} apres={s.exempleApres} />
        </Bande>

        <Bande extra="sc-2c" id="lexique" etiquette="t-l">
          <H2 id="t-l" titre={{ avant: "Vos mots, pas du ", accent: "jargon", apres: "" }} />
          <p className="sc-lexp">Le vocabulaire de votre métier, repris tel quel.</p>
          <Lexique mots={s.lexique} />
        </Bande>

        <Bande fond="mocha" extra="sc-2c" id="faq" etiquette="t-f">
          <H2 id="t-f" titre={s.titreFaq} />
          <FaqSc questions={faq} jsonLd={false} />
        </Bande>

        <OffreJournee />

        <Bande fond="sable" extra="serre sc-2c" id="autres" etiquette="t-a">
          <H2
            id="t-a"
            titre={{ avant: "Les autres ", accent: "solutions", apres: ` pour ${s.dans}` }}
          />
          <div className="sc-r">
            <ul className="sc-pills">
              {autres.map((x) => (
                <li key={x.slug}>
                  <Link href={adresse(x.href)} prefetch={false}>
                    <span className="pp-i">
                      <Icone id={x.pic} />
                    </span>
                    <span>
                      <Typo t={x.nom} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="sc-nul">
              <LienFl href={`/secteurs/${s.slug}`}>← {s.label}</LienFl>
            </p>
            <MiseAJour />
            <Credits secteurs={[s]} />
          </div>
        </Bande>

        <AppelFinal depuis={`secteur-${s.slug}-${a.slug}-final`} />
        <BarreCollee depuis={`secteur-${s.slug}-${a.slug}-collee`} />
      </div>
      <ScriptSecteurs />
    </CadrePage2027>
  );
}
