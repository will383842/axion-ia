/**
 * Secteur × activité v2027 (`/fr/secteurs/<slug>/<activité>`) : gabarit livré `noindex, follow`, contenu volontairement
 * différent de la fiche secteur (tâches 2 à 5). FICHE-SEO : recommandation = garder le 301 actuel (next.config.ts, zone
 * interdite) ; ce corps ne devient visible que le jour où la redirection est levée. Aucun JSON-LD de contenu :
 * le fil d'Ariane seulement.
 */
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  ActionsHeros,
  AppelFinal,
  AvantApres,
  CarteTache,
  Feuille,
  Lexique,
  MiseAJour,
  OffreJournee,
  Photo,
  LienFleche,
  adresse,
} from "./commun";
import { ACTIVITES_2027, secteurParSlug, activiteParSlug } from "./contenu-2027";
import { Icone } from "./icones";
import Link from "next/link";

/** Met en minuscules sauf les sigles (« BTP & immobilier », « RH & recrutement »). */
export const minusculeSauSigles = (t: string): string =>
  t.replace(/[\p{L}\p{N}'’-]+/gu, (m) =>
    m.length > 1 && m === m.toUpperCase() ? m : m.toLowerCase(),
  );

/** Première phrase de la réponse directe du secteur. */
const premierePhrase = (t: string): string => t.split(/(?<=\.)\s/)[0] ?? t;

/** Formations IA en santé : illustration propre (BRANCHEMENT.md § 2), les autres activités gardent celle du secteur. */
const ALT_FORMATION_SANTE =
  "Formation à l’IA pour une équipe soignante : un formateur en blouse montre un schéma au tableau, les stagiaires en tenue de soin suivent sur leurs ordinateurs.";

export function CorpsActivite2027({ secteur, activite }: { secteur: string; activite: string }) {
  const s = secteurParSlug(secteur);
  const a = activiteParSlug(activite);
  if (!s || !a) return null;
  const formation = s.slug === "sante_medecine" && a.slug === "interventions-formations";
  const autres = ACTIVITES_2027.filter((x) => x.slug !== a.slug);
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Secteurs", href: "/secteurs" },
    { nom: s.label, href: `/secteurs/${s.slug}` },
    { nom: a.nom, href: `/secteurs/${s.slug}/${a.slug}` },
  ];
  return (
    <CadrePage2027 cle="secteur-activite">
      <Feuille />
      <div className="sc-pg">
        <Section fond="peche" etiquette="hero-heading">
          <div className="sc-hero">
            <div>
              <FilAriane items={fil} />
              <span className="sc-pastille">
                <span className="pp">
                  <Icone id={a.pic} />
                </span>
                Pour le secteur {minusculeSauSigles(s.label)}
              </span>
              <Titre niveau={1} id="hero-heading" texte={`${a.nom} : ${s.label}`} />
              <p className="sc-bref" data-en-bref>
                {a.appui} {premierePhrase(s.reponse)}
              </p>
              <ActionsHeros
                depuis={`secteur-${s.slug}-${a.slug}`}
                lien={{ href: a.href, texte: a.voir }}
              />
            </div>
            <figure className="sc-ph">
              <Photo
                slug={formation ? "sante_formation" : s.slug}
                taille={1200}
                alt={formation ? ALT_FORMATION_SANTE : s.alt}
                priorite
              />
            </figure>
          </div>
        </Section>

        <Section id="taches" etiquette="t-t">
          <Titre
            niveau={2}
            id="t-t"
            texte={{ avant: "Ce que l’on aborde pour ", accent: "votre secteur" }}
          />
          <p className="sc-nul">Et tout ce que vous voulez automatiser ou confier à l’IA.</p>
          <ul tabIndex={0} className="sc-tk sc-car" aria-label="Exemples de tâches">
            {s.taches.slice(1).map((t) => (
              <CarteTache
                key={t.titre}
                icone={t.icone}
                surtitre={s.label}
                titre={t.titre}
                avant={t.avant}
                apres={t.apres}
              />
            ))}
          </ul>
          <div className="m-v" aria-hidden="true">
            Faites défiler →
          </div>
        </Section>

        <Section fond="sable" id="avant-apres" etiquette="t-ap">
          <Titre niveau={2} id="t-ap" texte={{ avant: "Un exemple, avant et ", accent: "après" }} />
          <p className="sc-nul">Exemple type, pour illustrer : aucune donnée réelle.</p>
          <AvantApres avant={s.avant} apres={s.apres} />
        </Section>

        <Section id="lexique" etiquette="t-l">
          <Titre niveau={2} id="t-l" texte={{ avant: "Vos mots, ", accent: "pas du jargon" }} />
          <Lexique mots={s.lexique} />
        </Section>

        <Section fond="mocha" id="faq" etiquette="t-f">
          <Titre niveau={2} id="t-f" texte={{ avant: "Vos ", accent: "questions" }} />
          <div className="sc-faq">
            <Faq
              id={`faq-${s.slug}-${a.slug}`}
              questions={[1, 2, 0].flatMap((i) =>
                s.faq[i] ? [{ q: s.faq[i].q, r: s.faq[i].r }] : [],
              )}
              jsonLd={false}
            />
          </div>
        </Section>

        <OffreJournee />

        <Section fond="sable" id="autres" etiquette="t-a">
          <Titre niveau={2} id="t-a" texte={{ avant: "Les autres ", accent: "solutions" }} />
          <ul className="sc-pills">
            {autres.map((x) => (
              <li key={x.slug}>
                <Link href={adresse(x.href)} prefetch={false}>
                  <span className="pp-i">
                    <Icone id={x.pic} />
                  </span>
                  <span>{x.nom}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="sc-nul">
            <LienFleche href={`/secteurs/${s.slug}`}>← {s.label}</LienFleche>
          </p>
          <MiseAJour />
        </Section>

        <AppelFinal depuis={`secteur-${s.slug}-${a.slug}-final`} />
      </div>
    </CadrePage2027>
  );
}
