// « À QUI PARLEZ-VOUS ? » : le choix du public, les quatre tiroirs et « Toujours avec vous », puis trois blocs
// repliés (« Faire imprimer », « Pour vous seul », les guides). SERVEUR, aucun JavaScript client : tout passe par
// l'adresse et des <details>. Les anciennes ancres (#fiches, #ma-carte, #bien-imprimer, #pour-moi, #kit-reseaux)
// gardent une cible : celles d'un bloc replié sont DANS son contenu, le navigateur ouvre alors le bloc.

import { familleDe, type SupportCatalogue } from "@/features/apporteurs-reseau/supports/catalogue";
import { KIT_RESEAUX } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import type {
  ChoixPublic,
  CleTiroir,
  TiroirRempli,
} from "@/features/apporteurs-reseau/supports/rangement";

import { lienDocument, lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { Bloc, type Fond } from "../blocs/Bloc";
import { Repli } from "../commissions/Repli";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_KIT } from "../textes-v10/kit-imprimer";
import { TEXTES_SUPPORTS as T } from "../textes-v10/supports";
import { CarteSupport } from "./CarteSupport";
import { BlocGuides, TEXTES_GUIDES } from "./Guides";
import { adresse, apercuA5, LIEN_RETOUR, type Adresse, type SupportDispo } from "./PageSupport";

const HABILLAGE: Readonly<Record<CleTiroir, { fond: Fond; icone: NomIcone }>> = {
  "premiere-rencontre": { fond: "peche", icone: "clients" },
  probleme: { fond: "jaune", icone: "aide" },
  offre: { fond: "safran", icone: "fiche" },
  apres: { fond: "vertdoux", icone: "coche" },
};

const TUILE =
  "bg-paper border-border text-fg flex min-h-[56px] items-center gap-4 rounded-2xl border p-3 text-[20px] font-bold";

/** Les vignettes au format fini (sans fond perdu), en pixels ; les anciens flyers sont en 640 × 898. */
const VIGNETTE_A5 = { a5: [640, 908], depliant: [1280, 905] } as const;

/** L'image déjà en ligne d'un support (jamais les images en `data:`, trop lourdes pour une vignette). */
function vignette(ctx: ContexteEspace, s: SupportDispo): string | null {
  if (s.genre === "a5") return apercuA5(ctx, s.cle, "recto");
  return s.genre === "flyer" && s.flyer.recto.startsWith("/") ? s.flyer.recto : null;
}

function Bandeau(): React.JSX.Element {
  return (
    <div className="sb-bloc sb-tete" data-fond="encre">
      <h2 aria-hidden="true" className="sb-titre-page font-extrabold">
        {T.bandeau.titre} <em data-accent="">{T.bandeau.accent}</em>
      </h2>
    </div>
  );
}

/** Un tiroir ouvert : ses supports, un par ligne. Dans « Un problème », la ligne dit ce que la personne dit. */
export function TiroirOuvert({
  ctx,
  tiroir,
  etat,
  catalogue,
}: {
  ctx: ContexteEspace;
  tiroir: TiroirRempli<SupportDispo>;
  etat: Adresse;
  /** La carte du catalogue, déjà rendue (`CarteCatalogue`). */
  catalogue: React.ReactNode;
}): React.JSX.Element {
  const textes = T.tiroirs.liste[tiroir.cle];
  return (
    <div data-supports-v10="">
      <Bandeau />
      <div data-tiroir-ouvert={tiroir.cle} className="mt-4">
        <a href={adresse(ctx, { choix: etat.choix })} className={LIEN_RETOUR}>
          {`← ${T.tiroirs.retour}`}
        </a>
        <EnTeteSection titre={textes.titre} phrase={textes.question ?? textes.phrase} />
        {tiroir.supports.some((s) => s.genre === "catalogue") ? catalogue : null}
        <ul className="mt-4 flex flex-col gap-3">
          {tiroir.supports
            .filter((s) => s.genre !== "catalogue")
            .map((s) => {
              const image = vignette(ctx, s);
              return (
                <li key={s.cle}>
                  <a
                    href={adresse(ctx, { choix: etat.choix, support: s.cle })}
                    data-ligne={s.cle}
                    className={TUILE}
                  >
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={image}
                        alt=""
                        width={s.genre === "a5" ? VIGNETTE_A5[s.flyer.format][0] : 640}
                        height={s.genre === "a5" ? VIGNETTE_A5[s.flyer.format][1] : 898}
                        loading="lazy"
                        className="h-auto w-14 shrink-0 rounded-md"
                      />
                    ) : (
                      <span className="flex w-14 shrink-0 justify-center">
                        <Icone nom={s.genre === "carte" ? "carte" : "fiche"} taille={28} />
                      </span>
                    )}
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {tiroir.cle === "probleme" && s.phrase ? (
                        <>
                          <span className="block">{`«\u00a0${s.phrase}\u00a0»`}</span>
                          <span className="text-fg-soft block text-[18px] font-normal">
                            {s.titre}
                          </span>
                        </>
                      ) : (
                        s.titre
                      )}
                    </span>
                  </a>
                </li>
              );
            })}
        </ul>
      </div>
    </div>
  );
}

type Format = "a5" | "depliant" | "a4";

/** « Bien imprimer » de cet écran, quand le kit à imprimer est éteint. */
function Impression({
  liens,
  formats,
}: {
  liens: readonly { cle: string; titre: string; lien: string }[];
  /** Les formats des supports à imprimer montrés. */
  formats: ReadonlySet<Format>;
}): React.JSX.Element {
  const [a4ChezMoi, ...conseils] = T.imprimer.conseils;
  // Tout en A4 : les consignes d'aujourd'hui, mot pour mot. Sinon, chaque format montré est dit.
  const aRemplir = formats.has("a5") || formats.has("depliant");
  const parFormat = aRemplir
    ? (["a5", "depliant", "a4"] as const)
        .filter((f) => formats.has(f))
        .map((f) => T.a5.parFormat[f])
    : [];
  const chezMoi = aRemplir ? T.a5.imprimerChezMoi : a4ChezMoi;
  const etapes = aRemplir ? [...parFormat, ...T.impression.etapes.slice(1)] : T.impression.etapes;
  return (
    <section id="bien-imprimer" aria-label={T.imprimer.titre} className="sb-ancre mt-8">
      <EnTeteSection titre={T.imprimer.titre} />
      <Bloc fond="peche" className="mt-3">
        <h3 className="text-[20px] font-extrabold">{T.chezMoi}</h3>
        <p className="text-[18px] leading-relaxed">{chezMoi}</p>
        {parFormat.map((p) => (
          <p key={p} className="text-[18px] leading-relaxed">
            {p}
          </p>
        ))}
      </Bloc>
      <details
        id="commander-mes-fiches"
        className="bg-paper border-border sb-ancre mt-3 rounded-2xl border p-5"
      >
        <summary className="min-h-[48px] cursor-pointer text-[20px] font-bold">
          {T.chezImprimeur}
        </summary>
        <ol className="mt-2 list-decimal pl-6 text-[18px] leading-relaxed">
          {etapes.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ol>
        <ul className="mt-2 list-disc pl-6 text-[18px] leading-relaxed">
          {conseils.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {liens.length > 0 ? (
          <>
            <h3 className="mt-3 text-[20px] font-extrabold">{T.pdfImprimeur}</h3>
            <ul>
              {liens.map((l) => (
                <li key={l.cle}>
                  <a
                    href={`${l.lien}?sortie=imprimeur`}
                    target="_blank"
                    rel="noopener"
                    className={LIEN_RETOUR}
                  >
                    <Icone nom="telecharger" taille={20} />
                    {l.titre} : {T.imprimeur.lien}
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </details>
    </section>
  );
}

export function Tiroirs({
  ctx,
  tiroirs,
  etat,
  catalogue,
  pourMoi,
  guides,
  kit,
  kitReseaux,
  imprimerOuvert = false,
}: {
  ctx: ContexteEspace;
  /** Déjà rangés pour le public choisi, tiroirs vides écartés. */
  tiroirs: readonly TiroirRempli<SupportDispo>[];
  etat: Adresse;
  catalogue: React.ReactNode;
  /** Les documents « Pour vous seul » (aide-mémoire, paiement). */
  pourMoi: readonly SupportCatalogue[];
  guides: boolean;
  /** « Mon kit à imprimer », déjà rendu ; `null` : éteint, « Bien imprimer » le remplace. */
  kit: React.ReactNode | null;
  /** « Mon kit réseaux » : `null` éteint ; `raison` : pourquoi il n'y a pas encore de visuels. */
  kitReseaux: { readonly raison: string | null } | null;
  /** « Faire imprimer » ouvert d'avance (le dossier du kit vient d'échouer : l'erreur doit se voir). */
  imprimerOuvert?: boolean;
}): React.JSX.Element {
  const supports = tiroirs.flatMap((t) => t.supports);
  const carte = supports.find((s) => s.genre === "carte");
  const outils = lienDocument(ctx, "/outils");
  const formats = new Set<Format>();
  const imprimables = supports.flatMap((s) => {
    const chemin =
      s.genre === "a5" && s.flyer.pdf
        ? `/supports/flyer-a5/${s.cle}/pdf`
        : s.genre === "affiche"
          ? `/supports/fiche/${s.cle}/pdf`
          : s.genre === "flyer" && s.personne
            ? `/supports/flyer/${s.cle}/pdf`
            : null;
    const lien = chemin ? lienDocument(ctx, chemin) : null;
    if (!lien) return [];
    formats.add(s.genre === "a5" ? s.flyer.format : "a4");
    return [{ cle: s.cle, titre: s.titre, lien }];
  });
  const choix: readonly ChoixPublic[] = ["entreprise", "association"];

  return (
    <div data-supports-v10="">
      <Bandeau />

      <section aria-labelledby="titre-question" className="mt-5">
        <h2 id="titre-question" className="text-fg text-[24px] font-extrabold md:text-[28px]">
          {T.tiroirs.question}
        </h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {choix.map((c) => (
            <li key={c}>
              <a
                href={adresse(ctx, { choix: c })}
                data-public={c}
                aria-current={etat.choix === c ? "true" : undefined}
                className={`inline-flex min-h-[48px] items-center gap-2 rounded-full border-2 px-5 text-[18px] font-bold ${
                  etat.choix === c
                    ? "bg-mocha text-mocha-fg border-transparent"
                    : "bg-paper text-fg border-border"
                }`}
              >
                {etat.choix === c ? <Icone nom="coche" taille={20} /> : null}
                {T.tiroirs.publics[c]}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section
        id="fiches"
        aria-labelledby="titre-question"
        className="sb-ancre mt-4 grid gap-3 min-[640px]:grid-cols-2"
      >
        {tiroirs.map((t) => {
          const textes = T.tiroirs.liste[t.cle];
          // Le tiroir n'annonce jamais un catalogue qui n'est pas là.
          const phrase =
            "sansCatalogue" in textes && !t.supports.some((s) => s.genre === "catalogue")
              ? textes.sansCatalogue
              : textes.phrase;
          const { fond, icone } = HABILLAGE[t.cle];
          const [premier] = t.supports;
          // « Après la Journée IA » ouvre tout de suite son support.
          const cible = t.cle === "apres" && premier ? { support: premier.cle } : { tiroir: t.cle };
          return (
            <Bloc
              key={t.cle}
              fond={fond}
              href={adresse(ctx, { choix: etat.choix, ...cible })}
              className="block"
            >
              <span data-tiroir={t.cle} className="flex items-start gap-3">
                <span className="bg-paper text-terracotta-deep flex size-12 shrink-0 items-center justify-center rounded-full">
                  <Icone nom={icone} taille={26} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[22px] leading-snug font-extrabold">
                    {textes.titre}
                  </span>
                  <span className="block text-[18px] leading-snug">{phrase}</span>
                  {textes.question ? (
                    <span className="mt-1 block text-[18px] leading-snug font-extrabold">
                      {textes.question}
                    </span>
                  ) : null}
                </span>
              </span>
            </Bloc>
          );
        })}
      </section>

      {catalogue || carte ? (
        <section id="ma-carte" aria-labelledby="titre-toujours" className="sb-ancre mt-8">
          <EnTeteSection id="titre-toujours" titre={T.tiroirs.toujours} />
          {catalogue}
          {carte ? (
            <a
              href={adresse(ctx, { choix: etat.choix, support: carte.cle })}
              data-toujours-carte=""
              className={`${TUILE} mt-3`}
            >
              <span className="flex w-14 shrink-0 justify-center">
                <Icone nom="carte" taille={28} />
              </span>
              {carte.titre}
            </a>
          ) : null}
        </section>
      ) : null}

      <Repli
        bloc="imprimer"
        className="mt-8"
        ouvert={imprimerOuvert}
        titre={<h2 className="text-[22px] font-extrabold">{T.tiroirs.faireImprimer}</h2>}
      >
        {kit ? (
          <section aria-labelledby="titre-mon-kit" className="mt-4">
            <EnTeteSection
              id="titre-mon-kit"
              titre={`${TEXTES_KIT.titre.debut} ${TEXTES_KIT.titre.accent}`}
            />
            {kit}
          </section>
        ) : (
          <Impression liens={imprimables} formats={formats} />
        )}
      </Repli>

      <Repli
        bloc="pour-vous"
        className="mt-3"
        titre={
          <h2 id="titre-pour-vous" className="text-[22px] font-extrabold">
            {T.tiroirs.pourVous}
          </h2>
        }
      >
        <section id="pour-moi" aria-labelledby="titre-pour-vous" className="sb-ancre">
          <Bloc fond="sable">
            <p className="text-[18px] leading-snug">{T.pourMoi.phrase}</p>
            <ul className="sb-mur mt-3">
              {pourMoi
                .filter((f) => familleDe(f) === "pour-moi")
                .map((f) => (
                  <CarteSupport key={f.cle} fiche={f} ctx={ctx} />
                ))}
            </ul>
            {kitReseaux ? (
              <div id="kit-reseaux" className="sb-ancre mt-6">
                <h3 className="text-fg text-[20px] font-extrabold">{KIT_RESEAUX.famille.titre}</h3>
                <p className="text-[18px] leading-snug">{T.kit.phrase}</p>
                {kitReseaux.raison ? (
                  <p className="mt-1 text-[18px] leading-relaxed">{kitReseaux.raison}</p>
                ) : null}
                <a href={lienOnglet(ctx, "/supports/kit-reseaux")} className={`${TUILE} mt-3`}>
                  <Icone nom="reseaux" taille={24} />
                  {KIT_RESEAUX.famille.ouvrir}
                </a>
              </div>
            ) : null}
            {outils ? (
              <a href={outils} data-lien-outils="" className={`${TUILE} mt-3`}>
                {T.ancres.outils}
              </a>
            ) : null}
          </Bloc>
        </section>
      </Repli>

      {guides ? (
        <Repli
          bloc="guides"
          className="mt-3"
          titre={<h2 className="text-[22px] font-extrabold">{TEXTES_GUIDES.titre}</h2>}
        >
          <Bloc fond="sable">
            <BlocGuides ctx={ctx} sansTitre />
          </Bloc>
        </Repli>
      ) : null}
    </div>
  );
}
