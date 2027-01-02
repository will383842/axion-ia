// Page « Rejoindre l'équipe » (F3), derrière `equipe.page_rejoindre`. Server Components seulement,
// FAQ en <details>. Échelle typographique agrandie (echelle.ts, NOTE-V9). Aucun montant tapé : la
// commission vient de `pricing.ts` (via `contenu-2027.ts`), jamais un montant de prime.
//
// Les blocs sont sous `.p27` (socle 2027 et `rejoindre-apporteurs.css`), SAUF la section de la carte :
// elle reste hors `.p27`, pour garder exactement son rendu. Chaque `.p27` reçoit `STYLE_TYPO`, car le
// socle y repose ses propres `--fs-*` (sans cela, la taille des titres changerait).
import Image from "next/image";
import LienComplet from "next/link";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import {
  COMMENT,
  COMMISSION,
  COMMISSION_VISIBLE,
  ESPACE,
  HERO,
  PAGE_WEB,
} from "@/app/[locale]/devenir-commercial-ia/_v2027/contenu-2027";
import { CAPTURES } from "@/app/[locale]/devenir-commercial-ia/_v2027/captures-2027";
import { Container } from "@/components/layout/Container";
import { FaqListe } from "@/components/pages-2027/socle/FaqListe";
import { FeuillePage2027, FeuillePages2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { liensCommission, liensComprendre } from "@/features/pages-apporteurs/liens-entree";
import type { PresenceRegion } from "@/lib/equipe/presence-par-region";
import { CarteRegions } from "./CarteRegions";
import { STYLE_TYPO, T_BOUTON, T_CHIFFRE, T_CORPS, T_PETIT } from "./echelle";
import {
  DATE_MAJ,
  EN_BREF,
  FAQ_REJOINDRE,
  LIBERTE,
  PHRASE_REGIONS,
  PROFILS,
  RECEVEZ,
  RESERVATION_REJOINDRE,
} from "./contenu";

const BOUTON = `inline-flex min-h-12 items-center rounded-lg px-6 ${T_BOUTON} font-extrabold no-underline`;
const BOUTON_PLEIN = `${BOUTON} bg-terracotta text-paper`;
const BOUTON_CONTOUR = `${BOUTON} border-terracotta text-terracotta-deep border-2`;
const CTA = "Je veux devenir apporteur d’affaires";

const QUESTIONS = FAQ_REJOINDRE.map((f) => ({ q: f.question, r: f.reponse }));

function Bloc2027({ children }: { children: ReactNode }) {
  return (
    <div className="p27" style={STYLE_TYPO}>
      {children}
    </div>
  );
}

export function PageRejoindre({ presence }: { presence: ReadonlyArray<PresenceRegion> }) {
  const { pageBureau, espaceTel, espaceBureau } = CAPTURES;
  return (
    <div className={`${T_CORPS} leading-[1.6]`} style={STYLE_TYPO} data-page-rejoindre>
      <FeuillePages2027 />
      <FeuillePage2027 cle="rejoindre-apporteurs" />

      <Bloc2027>
        <section className="bg-bg py-10 sm:py-14">
          <Container>
            <div className="rj-haut">
              <div className="rj-haut-t">
                <Titre niveau={1} texte={{ avant: "Devenez ", accent: "apporteur d’affaires" }} />
                {COMMISSION_VISIBLE ? (
                  <p className="rj-com" data-commission>
                    <b className={T_CHIFFRE}>{COMMISSION}</b> <span>HT</span>{" "}
                    <span className="rj-com-l">{HERO.court}</span>
                  </p>
                ) : (
                  <p className="rj-com" data-commission>
                    <span className="rj-com-l">{HERO.sansMontant}</span>
                  </p>
                )}
                <p data-answer className="text-fg mt-3 max-w-[68ch]">
                  Voyez qui est déjà dans votre région, puis rejoignez-nous.
                </p>
                <p className="mt-5 flex flex-wrap gap-3">
                  <Link href={RESERVATION_REJOINDRE as never} className={BOUTON_PLEIN}>
                    {CTA}
                  </Link>
                  <a href="#rejoindre-regions" className={BOUTON_CONTOUR}>
                    Voir ma région
                  </a>
                </p>
                <p className="text-fg mt-4 font-semibold">{PHRASE_REGIONS}</p>
                <p className={`text-fg-muted mt-2 max-w-[60ch] ${T_PETIT}`}>{HERO.prudence}</p>
              </div>
              {pageBureau ? (
                <figure className="rj-fig">
                  <div className="rj-cadre">
                    <Image
                      src={pageBureau.src}
                      width={pageBureau.largeur}
                      height={pageBureau.hauteur}
                      alt={pageBureau.alt}
                      loading="eager"
                      sizes="(min-width: 1024px) 560px, 100vw"
                    />
                  </div>
                  <figcaption className={T_PETIT}>{PAGE_WEB.legende}</figcaption>
                </figure>
              ) : null}
            </div>
          </Container>
        </section>

        {/* `p27-sec--mocha` : bande sombre du socle (accent ambre, anneau de focus safran). */}
        <section className="rj-bref p27-sec--mocha" aria-labelledby="rejoindre-bref-titre">
          <Container>
            <Titre
              id="rejoindre-bref-titre"
              niveau={2}
              large
              texte={{ avant: "En ", accent: "bref" }}
            />
            <ul className="rj-grille rj-grille--4" data-en-bref>
              {EN_BREF.map((e) => (
                <li key={e.picto} className="rj-point">
                  <PictoTrait nom={e.picto} classe="rj-pic" />
                  <p>{e.texte}</p>
                </li>
              ))}
            </ul>
          </Container>
        </section>

        <section className="bg-sand py-8 sm:py-10">
          <Container>
            <Titre niveau={2} large texte={{ avant: "Comment cela ", accent: "se passe" }} />
            <ol className="rj-grille rj-grille--4">
              {COMMENT.etapes.map((e, i) => (
                <li key={e.titre} className="rj-carte">
                  <span aria-hidden="true" className={`rj-num ${T_CHIFFRE}`}>
                    {i + 1}
                  </span>
                  <Titre niveau={3} texte={e.titre} />
                  <p>{e.texte}</p>
                </li>
              ))}
            </ol>
          </Container>
        </section>
      </Bloc2027>

      <section
        id="rejoindre-regions"
        className="py-8 sm:py-10"
        aria-labelledby="rejoindre-regions-titre"
      >
        {/* Largeur courante du site : le panneau de la carte y prend la même taille qu'à l'accueil. */}
        <Container>
          {/* Seul le titre prend le socle : la carte reste hors `.p27`. Fond transparent, celui de la section. */}
          <div className="p27" style={{ ...STYLE_TYPO, background: "transparent" }}>
            <Titre
              id="rejoindre-regions-titre"
              niveau={2}
              large
              texte={{ avant: "Qui est dans ", accent: "votre région", apres: " ?" }}
            />
          </div>
          <CarteRegions presence={presence} />
        </Container>
      </section>

      <Bloc2027>
        <section className="rj-profils" aria-labelledby="rejoindre-profils-titre">
          <Container>
            <Titre
              id="rejoindre-profils-titre"
              niveau={2}
              large
              texte={{ avant: "À qui cela ", accent: "s’adresse" }}
            />
            <ul className="rj-grille rj-grille--3">
              {PROFILS.map((p) => (
                <li key={p.titre} className="rj-carte">
                  <PictoTrait nom={p.picto} classe="rj-pic" />
                  <Titre niveau={3} texte={p.titre} />
                  <p>{p.texte}</p>
                </li>
              ))}
            </ul>
          </Container>
        </section>

        <section className="bg-bg py-8 sm:py-10" aria-labelledby="rejoindre-recevez-titre">
          <Container>
            <Titre
              id="rejoindre-recevez-titre"
              niveau={2}
              large
              texte={{ avant: "Ce que ", accent: "vous recevez" }}
            />
            <div className="rj-recevez">
              <ul className="rj-grille">
                {RECEVEZ.map((r) => (
                  <li key={r.titre} className="rj-carte rj-carte--ligne">
                    <PictoTrait nom={r.picto} classe="rj-pic" />
                    <div>
                      <Titre niveau={3} texte={r.titre} />
                      <p>{r.texte}</p>
                    </div>
                  </li>
                ))}
              </ul>
              {/* La capture montre un virement d'exemple : elle suit l'interrupteur de la commission. */}
              {COMMISSION_VISIBLE && espaceTel && espaceBureau ? (
                <figure className="rj-fig">
                  <div className="rj-cadre rj-cadre--tel">
                    <Image
                      src={espaceTel.src}
                      width={espaceTel.largeur}
                      height={espaceTel.hauteur}
                      alt={espaceTel.alt}
                      loading="lazy"
                      sizes="280px"
                    />
                  </div>
                  <div className="rj-cadre rj-cadre--pc">
                    <Image
                      src={espaceBureau.src}
                      width={espaceBureau.largeur}
                      height={espaceBureau.hauteur}
                      alt={espaceBureau.alt}
                      loading="lazy"
                      sizes="(min-width: 1024px) 640px, 100vw"
                    />
                  </div>
                  <figcaption className={T_PETIT}>
                    {ESPACE.legende} : exemple avec des données fictives, montant à titre indicatif.
                  </figcaption>
                </figure>
              ) : null}
            </div>
          </Container>
        </section>

        <section className="bg-sand py-8 sm:py-10">
          <Container>
            <Titre niveau={2} large texte={{ avant: "Votre liberté, ", accent: "votre statut" }} />
            <ul className="rj-grille rj-grille--2">
              {LIBERTE.map((l) => (
                <li key={l.titre} className="rj-carte">
                  <Titre niveau={3} texte={l.titre} />
                  <p>{l.texte}</p>
                </li>
              ))}
            </ul>
          </Container>
        </section>

        <section className="py-8 sm:py-10" aria-labelledby="rejoindre-faq-titre">
          <Container className="max-w-4xl">
            <Titre
              id="rejoindre-faq-titre"
              niveau={2}
              large
              texte={{ avant: "Questions ", accent: "fréquentes" }}
            />
            <FaqListe id="faq-rejoindre" questions={QUESTIONS} />
          </Container>
        </section>

        <section className="bg-sand py-8 sm:py-10">
          <Container className="max-w-4xl">
            <Titre
              niveau={2}
              large
              texte={{ avant: "Prêt à ", accent: "nous rejoindre", apres: " ?" }}
            />
            <p className="mt-4 flex flex-wrap gap-3">
              <Link href={RESERVATION_REJOINDRE as never} className={BOUTON_PLEIN}>
                {CTA}
              </Link>
              <Link href={"/equipe" as never} className={BOUTON_CONTOUR}>
                Voir l’équipe
              </Link>
            </p>
            <ul className="rj-liens">
              <li>
                <Link href={"/journee-ia" as never} prefetch={false}>
                  Découvrir la Journée IA
                </Link>
              </li>
              <li>
                <Link href={"/apporteur-affaires" as never} prefetch={false}>
                  Présenter la Journée IA : la page des apporteurs
                </Link>
              </li>
              {[...liensComprendre(), ...liensCommission()].map((l) => (
                <li key={l.href}>
                  {/* Adresse déjà complète (/fr/…) : le Link d'i18n ajouterait la langue une seconde fois. */}
                  <LienComplet href={l.href} prefetch={false}>
                    {l.libelle}
                  </LienComplet>
                </li>
              ))}
            </ul>
            <p className={`text-fg-muted mt-4 ${T_PETIT}`}>
              Page mise à jour le <time dateTime={DATE_MAJ.iso}>{DATE_MAJ.lisible}</time>.
            </p>
          </Container>
        </section>
      </Bloc2027>
    </div>
  );
}
