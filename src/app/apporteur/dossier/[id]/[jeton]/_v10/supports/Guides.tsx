// Les guides « Pour moi » (nouvel espace, réglage `APPORTEUR_GUIDES_ENABLED`). SERVEUR : le bloc de liens dans
// « Mes supports » et l'écran d'un guide (`?guide=<clé>`). Aucun JavaScript, sauf « Copier » (déjà sur la page).

import {
  CLES_GUIDES,
  ETAPE_COUVERTURE,
  ETAPE_COUVERTURE_KIT,
  GUIDE_FACEBOOK,
  GUIDE_MEDIAS,
  GUIDE_SE_DEVELOPPER,
  RESUMES_GUIDES,
  TEXTES_MEDIAS,
  type CleGuide,
  type SectionGuide,
} from "@/features/apporteurs-reseau/supports/guides/textes";
import {
  NOM_RESEAU,
  lienPartage,
  lirePublications,
  type FilPublications,
} from "@/features/apporteurs-reseau/supports/guides/publications";
import { outilsUnifiesActifs } from "@/features/apporteurs-reseau/supports/interrupteur-outils-communication";

import { lienDocument, lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { BoutonCopierKit } from "../../_vues/BoutonCopierKit";
import { Bloc } from "../blocs/Bloc";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { Icone } from "../icones";
import { dateEspace } from "../textes-v10/challenge";

const LIEN =
  "bg-paper border-border text-fg inline-flex min-h-[56px] items-center gap-3 rounded-full border px-5 text-[18px] font-bold";
const PLEIN =
  "bg-terracotta hover:bg-terracotta-deep inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-5 text-[18px] font-bold text-white";

export const TEXTES_GUIDES = {
  titre: "Pour me faire connaître",
  phrase: "Des guides pour vous, à ouvrir quand vous voulez.",
  ouvrir: "Ouvrir",
  retour: "Revenir à Mes supports",
  outils: "Mes réseaux et outils",
  kit: "Mon kit réseaux",
  guideDemarrage: "Mon guide de démarrage (PDF)",
  relire: "À relire et à adapter avec vos mots avant de l'envoyer.",
  copier: {
    copier: "Copier le texte",
    copie: "Texte copié",
    copieRefusee: "Copiez le texte à la main.",
  },
  dossier: {
    intro:
      "Une page A4 à votre nom, que vous envoyez vous-même à un journaliste ou à une mairie. L'adresse de votre page et sa photo n'y figurent que si elle est en ligne.",
    accord:
      "J'accepte que mon nom, mon téléphone, mon e-mail et, si ma page est en ligne, son adresse et ma photo figurent dans ce dossier.",
    bouton: "Créer mon dossier (PDF)",
    console: "Le dossier se crée depuis l'espace de la personne.",
  },
  publications: {
    vide: "Aucune publication pour le moment. Revenez quand vous en avez envie.",
    indisponible: "Les publications ne s'affichent pas pour l'instant. Réessayez un peu plus tard.",
    voir: "Voir la publication",
    partager: "Partager",
    titre: (reseau: string) => `Sur ${reseau}`,
  },
} as const;

function lienGuide(ctx: ContexteEspace, cle: CleGuide): string {
  return `${lienOnglet(ctx, "/supports")}?guide=${cle}`;
}

/** Les liens vers les guides, dans la section « Pour moi ». */
export function BlocGuides({
  ctx,
  sansTitre = false,
}: {
  ctx: ContexteEspace;
  /** Le titre est déjà porté par le bloc replié qui l'entoure. */
  sansTitre?: boolean;
}): React.JSX.Element {
  const Titre = sansTitre ? "h3" : "h4";
  return (
    <div data-guides="" className={sansTitre ? undefined : "mt-6"}>
      {sansTitre ? null : (
        <h3 className="text-fg text-[20px] font-extrabold">{TEXTES_GUIDES.titre}</h3>
      )}
      <p className="text-fg-soft mt-1 text-[18px] leading-snug">{TEXTES_GUIDES.phrase}</p>
      <ul className="sb-mur mt-3">
        {CLES_GUIDES.map((cle) => (
          <li key={cle} className="flex min-w-0 flex-col gap-1">
            <Titre className="text-fg text-[20px] leading-snug font-extrabold">
              {RESUMES_GUIDES[cle].titre}
            </Titre>
            <p className="text-fg-soft text-[18px] leading-snug">{RESUMES_GUIDES[cle].phrase}</p>
            <p className="mt-auto pt-2">
              <a href={lienGuide(ctx, cle)} data-guide={cle} className={PLEIN}>
                {TEXTES_GUIDES.ouvrir}
                <span className="sr-only"> : {RESUMES_GUIDES[cle].titre}</span>
              </a>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Sections({
  sections,
  couvertureDansLeKit = null,
}: {
  sections: readonly SectionGuide[];
  /** Adresse du kit réseaux quand la couverture y est ; `null` : le texte d'origine. */
  couvertureDansLeKit?: string | null;
}) {
  return (
    <>
      {sections.map((s) => (
        <Bloc key={s.titre} fond="sable" className="mt-4">
          <h3 className="text-fg text-[20px] font-extrabold">{s.titre}</h3>
          {s.phrases?.map((p) => (
            <p key={p} className="mt-3 text-[18px] leading-relaxed">
              {p}
            </p>
          ))}
          {s.etapes ? (
            <ol className="mt-3 list-decimal space-y-2 pl-6 text-[18px] leading-relaxed">
              {s.etapes.map((e) => (
                <li key={e}>
                  {e === ETAPE_COUVERTURE && couvertureDansLeKit ? (
                    <>
                      {ETAPE_COUVERTURE_KIT.avant}
                      <a href={couvertureDansLeKit} className="font-bold underline">
                        {ETAPE_COUVERTURE_KIT.lien}
                      </a>
                      {ETAPE_COUVERTURE_KIT.apres}
                    </>
                  ) : (
                    e
                  )}
                </li>
              ))}
            </ol>
          ) : null}
        </Bloc>
      ))}
    </>
  );
}

/** Le nom de la personne à la place de « [prénom nom] » dans le script d'appel. */
function aNom(s: SectionGuide, nom: string): SectionGuide {
  return s.phrases ? { ...s, phrases: s.phrases.map((p) => p.replace("[prénom nom]", nom)) } : s;
}

function Liens({ liens }: { liens: readonly { href: string; texte: string }[] }) {
  return (
    <ul className="mt-4 flex flex-wrap gap-3">
      {liens.map((l) => (
        <li key={l.href}>
          <a href={l.href} className={LIEN}>
            {l.texte}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Publications({ fil }: { fil: FilPublications }) {
  const T = TEXTES_GUIDES.publications;
  if (fil.etat === "indisponible" || fil.publications.length === 0) {
    return (
      <Bloc fond="peche" className="mt-4">
        <p
          className="text-[18px] leading-relaxed"
          data-publications={fil.etat === "indisponible" ? "indisponible" : "vide"}
        >
          {fil.etat === "indisponible" ? T.indisponible : T.vide}
        </p>
      </Bloc>
    );
  }
  return (
    <ul className="mt-4 space-y-3" data-publications="ok">
      {fil.publications.map((p) => {
        const partage = lienPartage(p);
        return (
          <li key={p.lien}>
            <Bloc fond="sable">
              <h3 className="text-fg text-[20px] font-extrabold">
                {T.titre(NOM_RESEAU[p.reseau])}
              </h3>
              {p.publieLe ? <p className="text-[18px]">{dateEspace(p.publieLe)}</p> : null}
              <p className="mt-3 flex flex-wrap gap-3">
                <a href={p.lien} target="_blank" rel="noopener noreferrer" className={LIEN}>
                  {T.voir}
                </a>
                {partage ? (
                  <a href={partage} target="_blank" rel="noopener noreferrer" className={PLEIN}>
                    <Icone nom="reseaux" taille={20} />
                    {T.partager}
                  </a>
                ) : null}
              </p>
            </Bloc>
          </li>
        );
      })}
    </ul>
  );
}

export interface PropsVueGuide {
  readonly ctx: ContexteEspace;
  readonly cle: CleGuide;
  /** Prénom et nom, mis dans les textes types. */
  readonly nom: string;
  /** « Mon kit réseaux » est allumé. */
  readonly kitReseaux: boolean;
}

/** Appelée comme une fonction : un composant asynchrone imbriqué ne se rend pas en HTML statique. */
export async function VueGuide({
  ctx,
  cle,
  nom,
  kitReseaux,
}: PropsVueGuide): Promise<React.JSX.Element> {
  const T = TEXTES_GUIDES;
  const titre = RESUMES_GUIDES[cle].titre;
  const outils = lienDocument(ctx, "/outils");
  const demarrage = lienDocument(ctx, "/guide");
  const kit = kitReseaux ? lienOnglet(ctx, "/supports/kit-reseaux") : null;
  const fil = cle === "publications" ? await lirePublications() : null;
  const pdf = lienDocument(ctx, "/supports/dossier-media/pdf");

  return (
    <div data-supports-v10="" data-vue-guide={cle}>
      <p>
        <a href={lienOnglet(ctx, "/supports")} className={LIEN}>
          {T.retour}
        </a>
      </p>
      <div className="mt-6">
        <EnTeteSection id="titre-guide" titre={titre} phrase={RESUMES_GUIDES[cle].phrase} />
      </div>

      {cle === "facebook-page" ? (
        <>
          <p className="mt-4 text-[18px] leading-relaxed">{GUIDE_FACEBOOK.intro}</p>
          <Sections
            sections={GUIDE_FACEBOOK.sections}
            couvertureDansLeKit={outilsUnifiesActifs() ? kit : null}
          />
          <Liens
            liens={[
              ...(outils ? [{ href: outils, texte: T.outils }] : []),
              { href: lienGuide(ctx, "publications"), texte: RESUMES_GUIDES.publications.titre },
            ]}
          />
        </>
      ) : null}

      {cle === "medias" ? (
        <>
          <p className="mt-4 text-[18px] leading-relaxed">{GUIDE_MEDIAS.intro}</p>
          <Sections sections={GUIDE_MEDIAS.sections.map((s) => aNom(s, nom))} />
          <Liens
            liens={[
              {
                href: lienGuide(ctx, "textes-medias"),
                texte: RESUMES_GUIDES["textes-medias"].titre,
              },
              {
                href: lienGuide(ctx, "dossier-media"),
                texte: RESUMES_GUIDES["dossier-media"].titre,
              },
            ]}
          />
        </>
      ) : null}

      {cle === "textes-medias" ? (
        <>
          <p className="mt-4 text-[18px] leading-relaxed">{T.relire}</p>
          {TEXTES_MEDIAS.map((t) => {
            const texte = t.texte(nom);
            return (
              <Bloc key={t.cle} fond="sable" className="mt-4">
                <h3 className="text-fg text-[20px] font-extrabold">{t.titre}</h3>
                <p
                  data-texte-media={t.cle}
                  className="mt-3 text-[18px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line"
                >
                  {texte}
                </p>
                <div className="mt-3 flex flex-col">
                  <BoutonCopierKit
                    texte={texte}
                    nom={`${T.copier.copier} : ${t.titre}`}
                    textes={T.copier}
                    icones={{
                      copier: <Icone nom="copier" taille={20} />,
                      coche: <Icone nom="coche" taille={20} />,
                    }}
                  />
                </div>
              </Bloc>
            );
          })}
        </>
      ) : null}

      {cle === "dossier-media" ? (
        <Bloc fond="sable" className="mt-4">
          <p className="text-[18px] leading-relaxed">{T.dossier.intro}</p>
          {pdf ? (
            <form method="get" action={pdf} target="_blank" className="mt-4" data-dossier-media="">
              <label className="flex min-h-[48px] items-start gap-3 text-[18px] leading-snug">
                <input
                  type="checkbox"
                  name="accord"
                  value="1"
                  required
                  className="mt-1 size-6 shrink-0"
                />
                <span>{T.dossier.accord}</span>
              </label>
              <button type="submit" className={`${PLEIN} mt-4`}>
                <Icone nom="telecharger" taille={20} />
                {T.dossier.bouton}
              </button>
            </form>
          ) : (
            <p className="mt-4 text-[18px]">{T.dossier.console}</p>
          )}
        </Bloc>
      ) : null}

      {fil ? <Publications fil={fil} /> : null}

      {cle === "se-developper" ? (
        <>
          <p className="mt-4 text-[18px] leading-relaxed">{GUIDE_SE_DEVELOPPER.intro}</p>
          <Bloc fond="sable" className="mt-4">
            <ul className="list-disc space-y-3 pl-6 text-[18px] leading-relaxed">
              {GUIDE_SE_DEVELOPPER.idees.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </Bloc>
          <Liens
            liens={[
              ...CLES_GUIDES.filter((c) => c !== "se-developper").map((c) => ({
                href: lienGuide(ctx, c),
                texte: RESUMES_GUIDES[c].titre,
              })),
              ...(outils ? [{ href: outils, texte: T.outils }] : []),
              ...(kit ? [{ href: kit, texte: T.kit }] : []),
              ...(demarrage ? [{ href: demarrage, texte: T.guideDemarrage }] : []),
            ]}
          />
        </>
      ) : null}
    </div>
  );
}
