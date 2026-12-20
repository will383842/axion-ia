import type { ContenuFiche, FichePublique } from "@/lib/equipe";
import { villesPhares, nomsRegions } from "@/lib/equipe/villes-phares";
import { jetonsDe } from "./couleurs-categorie";
import { ActionsFiche } from "./ActionsFiche";
import { AvantApres, PorteEntree, Rassurance } from "./BlocsTransformation";
import { CitationsTerrain } from "./CitationsTerrain";
import { FaqFiche } from "./FaqFiche";
import { HeroCollaborateur } from "./HeroCollaborateur";
import { MethodeCollaborateur } from "./MethodeCollaborateur";
import { MetiersCollaborateur } from "./MetiersCollaborateur";
import { ParcoursSection } from "./ParcoursSection";
import { BlocAvis } from "@/components/reviews/BlocAvis";
import { PiedFiche } from "./PiedFiche";
import { FicheWilliams } from "./FicheWilliams";
import { ZoneCollaborateur } from "./ZoneCollaborateur";
import { SectionsPersonneA } from "./SectionsPersonneA";
import { MiseEnRelation } from "./MiseEnRelation";
import { BandeauDevenirCollaborateur } from "./BandeauDevenirCollaborateur";
import type { DonneesCarte } from "./carte-donnees";
import { positionSurCarte } from "@/lib/equipe/geo";
import { SectionsPersonneB } from "./SectionsPersonneB";
import { SectionsCategorie } from "./SectionsCategorie";
import { ServicesEtDirection } from "./ServicesEtDirection";
import { BarreContact } from "./BarreContact";
import { BandeauAppel } from "./visuels/BandeauAppel";
import { CSS_FICHE_V4 } from "./fiche-v4-css";
import { CSS_FICHE_V4_MOBILE } from "./fiche-v4-mobile-css";
import { CSS_FICHE_V4_AJOUTS } from "./fiche-v4-ajouts-css";
import { SPRITE_FICHE_SVG } from "./sprite-fiche";
import { Link } from "@/i18n/navigation";
import { nomDepartementSansArticle } from "@/lib/equipe/departements";
import { enRegion } from "@/content/villes/journee-ia-locale";
import { CTA_MASQUES_PAGE_APPORTEUR } from "@/lib/equipe/cta-masques";
import { phraseAccroche } from "@/lib/equipe/promesse-reponse";
import { depuisEquipe, lieuApres } from "@/lib/equipe/reponse-courte";
import { PortraitCollaborateur } from "./PortraitCollaborateur";
import { PreuvesFiche, RubanFiche } from "./PreuvesFiche";
import { QuiDirigeFiche } from "./QuiDirigeFiche";
import { ReseauFiche } from "./ReseauFiche";
import { Fleche } from "./SectionPersonne";
import { GrilleEnBref } from "./visuels/GrilleEnBref";
import { PartoutEnFrance } from "./visuels/PartoutEnFrance";
import { SectionFiche } from "./visuels/SectionFiche";
import { VousEtes, type CarteVousEtes as CarteVue, type TonCarte } from "./visuels/VousEtes";

/** Silhouettes des trois tailles d'entreprise de la fiche de Williams (clé de carte → nombre). */
const SILHOUETTES: Readonly<Record<string, 1 | 2 | 3>> = {
  "dirigeant-seul": 1,
  tpe: 2,
  pme: 3,
};

/** L'unique pastille sous « X en bref » (maquette v4) : texte commun, valable pour toute fiche v2. */
const PREUVES_COLLABORATEUR = [
  {
    libelle: "Axion-IA.com, start-up française dirigée par Williams Jullin",
    icone: "personne",
    sprite: "i-usr",
    href: "#qui-dirige-titre",
  },
] as const;

const CSS_PAGE_APPORTEUR = `body:has([data-page-collaborateur]) :is(${CTA_MASQUES_PAGE_APPORTEUR.map((c) => `[data-cta="${c}"]`).join(",")}){display:none!important}`;

/** Citation de l'encart de l'appel final : un texte court de la personne (sa région), sinon rien. */
function citationEncart(texte: string | undefined): string | null {
  const t = (texte ?? "").replace(/\s+/g, " ").trim();
  if (t === "") return null;
  if (t.length <= 170) return t;
  const premiere = /^(.{20,170}?[.!?…])(\s|$)/.exec(t)?.[1];
  return premiere ?? null;
}

const REASSURANCE_APPEL = ["45 minutes", "Sans engagement", "En visio ou par téléphone"] as const;

function enteteDe(contenu: ContenuFiche, id: string) {
  const e = contenu.entetes?.[id];
  if (!e) return undefined;
  return {
    surTitre: e.surTitre,
    question: e.question,
    ...(e.reponse ? { reponse: e.reponse } : {}),
  };
}

/** `{ entete }` si la fiche porte l'en-tête de cette section, sinon rien (titre de la donnée). */
function avec(contenu: ContenuFiche, id: string) {
  const entete = enteteDe(contenu, id);
  return entete ? { entete } : {};
}

function carteVue(
  c: NonNullable<ContenuFiche["vousEtes"]>[number],
  ton: TonCarte,
  avecSilhouettes: boolean,
): CarteVue {
  const silhouettes = avecSilhouettes ? SILHOUETTES[c.cle] : undefined;
  return {
    id: c.cle,
    titre: c.titre,
    cout: c.cout,
    action: c.action,
    gain: c.gain,
    icone: c.icone,
    ton,
    ...(silhouettes ? { silhouettes } : {}),
  };
}

/**
 * Fiche d'un collaborateur — gabarit unique, Server Component pur.
 *
 * Plan des titres : un H1 (le nom, dans le héros), un H2 par section (en question), des H3 pour
 * les cartes, les étapes et les questions. Une section sans données n'est PAS rendue (jamais de
 * H2 vide). Rythme des fonds : foncé → clair → crème → … → terracotta, jamais deux fonds foncés
 * qui se touchent (`data-fond`). Le fil d'Ariane et le JSON-LD sont posés par la route.
 *
 * Les blocs communs à une catégorie (« Vous êtes… », réponse de présence, villes) ne sont rendus
 * que sur une fiche indexable qui porte une réponse personnelle (ou pour le dirigeant principal) :
 * partout ailleurs ils créeraient des pages presque identiques.
 */
export function ProfilCollaborateur({
  fiche,
  contenu,
  indexable = false,
  carteFrance,
  filAriane = false,
  contactPage = false,
  logoPhoto = false,
  promesse = false,
  hub,
}: {
  fiche: FichePublique;
  contenu: ContenuFiche;
  /** Règle d'indexation de la fiche (posée par la route) ; sans effet pour le dirigeant principal. */
  indexable?: boolean;
  /** Points réels de la carte des membres (même lecture que le hub), posés par la route ; absent : villes d'Axion-IA.com. */
  carteFrance?: DonneesCarte;
  /** Fil d'Ariane dans le héros (maquettes) ; la route retire alors sa bande « Accueil / Équipe / Prénom ». */
  filAriane?: boolean;
  /** Page de contact de la personne allumée (`equipe.contact_page`) : « Écrire à Prénom » mène à `/equipe/<slug>/contact`. */
  contactPage?: boolean;
  /** Logo rectangulaire d'Axion-IA.com posé sur la photo du héros (`equipe.logo_photo`) ; défaut : rien. */
  logoPhoto?: boolean;
  /** Information de la personne promise (`promesseInformation`) ; défaut : rien promis. */
  promesse?: boolean;
  /** Hub du type de la personne, seulement s'il est indexable (N ≥ 2) : 4e niveau du fil d'Ariane et lien discret. */
  hub?: { href: string; libelle: string };
}) {
  // Page de Williams : mêmes briques, ordre de la maquette v10b (voir `FicheWilliams`).
  if (fiche.estDirigeantPrincipal && contenu.v2)
    return <FicheWilliams fiche={fiche} contenu={contenu} />;
  const jeton = jetonsDe(fiche.categorie).forme;
  const reponsePersonnelle = Boolean(contenu.entetes?.["en-bref"]?.reponse);
  const v2 = contenu.v2;
  const blocsCommuns = !v2 && (fiche.estDirigeantPrincipal || (indexable && reponsePersonnelle));
  const chiffres = contenu.chiffresCles ?? [];
  const actionsAppel = contenu.appelFinal.actions;
  const versAppel =
    !actionsAppel || actionsAppel.length === 0 || actionsAppel.some((a) => a.href === "/appel");
  const cartesTailles = contenu.vousEtes ?? [];
  const cartesMetiers = contenu.vousEtesMetiers ?? [];
  const afficherVousEtes = blocsCommuns && cartesTailles.length + cartesMetiers.length > 0;
  const pourQui = contenu.pourQui;
  const enteteVousEtes =
    enteteDe(contenu, "pour-qui") ??
    (pourQui?.question
      ? { surTitre: "Pour qui", question: pourQui.question }
      : {
          surTitre: "Pour qui",
          question: `Votre entreprise ressemble-t-elle à celles qu'accompagne ${fiche.nom} ?`,
        });
  const presence = contenu.presence;
  const villes = blocsCommuns && presence ? villesPhares() : [];
  const faqEntete = enteteDe(contenu, "faq") ?? {
    surTitre: "Questions",
    question: `Questions fréquentes sur ${fiche.nom}`,
  };
  const enteteBref = enteteDe(contenu, "en-bref") ?? {
    surTitre: "En bref",
    question: `${fiche.nom} en bref`,
  };

  const preuves = (
    v2 && !fiche.estDirigeantPrincipal
      ? PREUVES_COLLABORATEUR
      : contenu.pastillesDetaillees && contenu.pastillesDetaillees.length > 0
        ? contenu.pastillesDetaillees
        : contenu.pastilles.map((libelle) => ({ libelle }))
  ).slice(0, 4);
  const lieux = [
    ...new Set(
      [fiche.ville, nomDepartementSansArticle(fiche.departement), v2?.regionNom].filter(
        (l): l is string => Boolean(l && l.trim() !== ""),
      ),
    ),
  ];
  const citation = v2 && !fiche.estDirigeantPrincipal ? citationEncart(v2.regionAime) : null;
  const lieuCitation = lieuApres(fiche);
  const hrefContact = `/contact?depuis=${depuisEquipe(fiche.slug)}`;
  // Collaborateur : l'entreprise n'écrit qu'à lui. Page de contact éteinte : aucun bouton (jamais de repli
  // vers Axion-IA.com ni de lien vers une page qui répondrait 404).
  const sansContactDirect = !fiche.estDirigeantPrincipal;
  const contactPerso: { contact?: { href: string; libelle: string; photo?: boolean } } =
    !fiche.estDirigeantPrincipal && contactPage
      ? {
          contact: {
            href: `/equipe/${fiche.slug}/contact`,
            libelle: `Écrire à ${fiche.nom}`,
            photo: true,
          },
        }
      : {};
  const avis = contenu.v2 ? (
    <BlocAvis
      portee={{ genre: "tous" }}
      titre="Ce que disent les clients d'Axion-IA.com"
      ton="chaud"
      habillage="fiche"
      chapeau={`Des avis sur les prestations d'Axion-IA.com, relus avant publication. Ils ne portent pas sur ${fiche.nom}.`}
    />
  ) : null;
  const services = contenu.v2 ? (
    <ServicesEtDirection v2={contenu.v2} {...(fiche.ville ? { ville: fiche.ville } : {})} />
  ) : null;
  const faq =
    contenu.faq.length > 0 ? (
      <SectionFiche id="faq" ton="ivoire" entete={faqEntete}>
        <FaqFiche
          items={contenu.faq}
          ouvrirPremiere={Boolean(contenu.v2)}
          {...(contenu.v2
            ? {
                encart: (
                  <aside className="faqd" aria-label="Une autre question">
                    <span className="mp3" aria-hidden="true">
                      <PortraitCollaborateur fiche={fiche} carre decoratif sizes="64px" />
                    </span>
                    <div>
                      <b>Une autre question ?</b>
                      {sansContactDirect && !contactPerso.contact ? null : (
                        <Link
                          href={(contactPerso.contact?.href ?? hrefContact) as never}
                          className="lt"
                        >
                          {contactPerso.contact?.libelle ?? "Nous poser la question"}
                          <Fleche />
                        </Link>
                      )}
                    </div>
                  </aside>
                ),
              }
            : {})}
        />
      </SectionFiche>
    ) : null;

  return (
    <div
      className="fv4"
      {...(v2 && !fiche.estDirigeantPrincipal ? { "data-page-collaborateur": "" } : {})}
    >
      <style
        dangerouslySetInnerHTML={{
          __html:
            CSS_FICHE_V4 +
            CSS_FICHE_V4_AJOUTS +
            CSS_FICHE_V4_MOBILE +
            (v2 && !fiche.estDirigeantPrincipal ? CSS_PAGE_APPORTEUR : ""),
        }}
      />
      <svg
        width="0"
        height="0"
        style={{ position: "absolute" }}
        aria-hidden="true"
        focusable="false"
        dangerouslySetInnerHTML={{ __html: `<defs>${SPRITE_FICHE_SVG}</defs>` }}
      />
      <HeroCollaborateur
        fiche={fiche}
        contenu={contenu}
        filAriane={filAriane}
        {...(hub && !fiche.estDirigeantPrincipal ? { hub } : {})}
        promesse={promesse}
        logoPhoto={logoPhoto}
        {...contactPerso}
      />
      <RubanFiche secteurs={v2?.secteurs.map((x) => x.nom) ?? []} lieux={lieux} />
      <PreuvesFiche fiche={fiche} contenu={contenu} preuves={preuves} chiffres={chiffres} />

      {v2 ? null : (
        <SectionFiche id="en-bref" ton="ivoire" entete={enteteBref}>
          <GrilleEnBref
            lignes={contenu.identite}
            jeton={jeton}
            {...(contenu.liens.linkedin
              ? {
                  lien: {
                    href: contenu.liens.linkedin,
                    libelle: `LinkedIn de ${fiche.nom}`,
                    rel: fiche.estDirigeantPrincipal
                      ? "me noopener noreferrer"
                      : "noopener noreferrer",
                  },
                }
              : {})}
          />
        </SectionFiche>
      )}

      {v2 ? (
        <MiseEnRelation
          {...(fiche.estDirigeantPrincipal
            ? {}
            : { prenom: fiche.nom, accord: fiche.accord, promesse })}
        />
      ) : null}

      {afficherVousEtes ? (
        <VousEtes
          surTitre={enteteVousEtes.surTitre}
          question={enteteVousEtes.question}
          {...("reponse" in enteteVousEtes && enteteVousEtes.reponse
            ? { reponse: enteteVousEtes.reponse }
            : {})}
          {...(fiche.estDirigeantPrincipal ? {} : { titreTailles: "Votre situation" })}
          tailles={cartesTailles.map((c) =>
            carteVue(c, jeton as TonCarte, fiche.estDirigeantPrincipal),
          )}
          metiers={cartesMetiers.map((c) => carteVue(c, jeton as TonCarte, false))}
          {...(pourQui && pourQui.secteurs.length > 0
            ? { autresSecteurs: pourQui.secteurs.map((s) => s.libelle) }
            : {})}
          {...(pourQui?.phrase ? { phraseAutres: pourQui.phrase } : {})}
          {...(pourQui?.lien ? { lien: pourQui.lien } : {})}
        />
      ) : null}

      {contenu.avantApres ? (
        <AvantApres donnees={contenu.avantApres} {...avec(contenu, "avant-apres")} />
      ) : null}
      {contenu.rassurance ? (
        <Rassurance donnees={contenu.rassurance} {...avec(contenu, "rassurance")} />
      ) : null}
      {contenu.methode ? (
        <MethodeCollaborateur donnees={contenu.methode} {...avec(contenu, "methode")} />
      ) : null}
      {contenu.porteEntree ? (
        <PorteEntree
          donnees={contenu.porteEntree}
          {...avec(contenu, "journee-ia")}
          {...(contenu.porteEntree.moments ? { moments: contenu.porteEntree.moments } : {})}
          {...(contenu.porteEntree.chiffres ? { chiffres: contenu.porteEntree.chiffres } : {})}
          {...contactPerso}
          {...(sansContactDirect && !contactPerso.contact ? { sansAction: true } : {})}
        />
      ) : null}
      {v2 ? (
        <SectionsPersonneA
          personne={{
            prenom: fiche.nom,
            accord: fiche.accord,
            ville: fiche.ville,
            departement: fiche.departement,
          }}
          v2={v2}
          portrait={<PortraitCollaborateur fiche={fiche} carre decoratif sizes="200px" />}
          apresPresentation={services}
        />
      ) : null}
      {v2 ? (
        <ZoneCollaborateur
          prenom={fiche.nom}
          accord={fiche.accord}
          ville={fiche.ville}
          departement={fiche.departement}
          v2={v2}
        />
      ) : null}
      {v2 ? (
        <SectionsPersonneB
          personne={{ prenom: fiche.nom, accord: fiche.accord }}
          v2={v2}
          partie="terrain"
        />
      ) : null}
      {v2 ? (
        <SectionsPersonneB
          personne={{ prenom: fiche.nom, accord: fiche.accord }}
          v2={v2}
          partie="pourquoi"
        />
      ) : null}
      {!v2 && contenu.sectionsCategorie ? (
        <SectionsCategorie
          fiche={fiche}
          sections={contenu.sectionsCategorie}
          {...(contenu.entetes ? { entetes: contenu.entetes } : {})}
        />
      ) : null}
      {contenu.services ? (
        <MetiersCollaborateur donnees={contenu.services} {...avec(contenu, "services")} />
      ) : null}
      {!v2 && contenu.parcours ? (
        <ParcoursSection donnees={contenu.parcours} {...avec(contenu, "parcours")} />
      ) : null}
      {contenu.citations ? (
        <CitationsTerrain
          donnees={contenu.citations}
          auteur={fiche.nom}
          {...avec(contenu, "constats")}
        />
      ) : null}

      {blocsCommuns && presence && villes.length > 0 ? (
        <PartoutEnFrance
          surTitre={presence.surTitre}
          question={presence.question}
          reponse={presence.reponse}
          regions={nomsRegions()}
          villes={villes}
          {...(presence.phraseLieu ? { phraseLieu: presence.phraseLieu } : {})}
          lienIndex={{ href: "/implantations", libelle: "Toutes les implantations d'Axion-IA.com" }}
        />
      ) : null}

      {v2 ? (
        <>
          {avis}
          <ReseauFiche
            ville={fiche.ville}
            {...(fiche.estDirigeantPrincipal ? {} : { prenom: fiche.nom })}
            carte={carteFrance}
            ici={
              // Le point de la fiche : seulement si la personne est sur la carte (`afficherSurCarte`) ;
              // le département suffit (chef-lieu), la ville n'affine que si elle est publique.
              fiche.afficherSurCarte && (fiche.ville || fiche.departement)
                ? positionSurCarte({
                    ...(fiche.ville ? { ville: fiche.ville } : {}),
                    departement: fiche.departement ?? null,
                  })
                : null
            }
          />
          {faq}
        </>
      ) : (
        faq
      )}

      {v2 ? (
        <BandeauAppel
          titre={`Écrire à ${fiche.nom}`}
          texte="Sans engagement."
          {...(fiche.estDirigeantPrincipal
            ? {}
            : {
                note: `${phraseAccroche(fiche.nom, fiche.accord, promesse)}`,
              })}
          {...(citation
            ? {
                encart: (
                  <blockquote className="enc inc rv" data-origine="personne">
                    <p>« {citation} »</p>
                    <cite>
                      {fiche.nom}
                      {lieuCitation ? `, ${lieuCitation}` : ""}
                    </cite>
                  </blockquote>
                ),
              }
            : {})}
          suite={
            <QuiDirigeFiche
              surPageFondateur={fiche.estDirigeantPrincipal}
              {...(fiche.estDirigeantPrincipal ? {} : { cle: fiche.slug })}
            />
          }
        >
          <ActionsFiche
            fiche={fiche}
            contenu={contenu}
            emplacement="cta"
            fond="terracotta"
            v4
            {...contactPerso}
          />
        </BandeauAppel>
      ) : (
        <BandeauAppel
          titre={contenu.appelFinal.titre}
          texte={contenu.appelFinal.texte}
          {...(versAppel && fiche.estDirigeantPrincipal ? { reassurance: REASSURANCE_APPEL } : {})}
        >
          <ActionsFiche fiche={fiche} contenu={contenu} emplacement="cta" fond="terracotta" />
        </BandeauAppel>
      )}

      {v2 ? (
        <>
          {/* Un seul pied : le pied de fiche V4 (ci-dessous) porte déjà Mentions légales, Confidentialité et le lien de contact ; le pied global les répétait. */}
          <style
            dangerouslySetInnerHTML={{
              __html: `body:has(.fv4) footer[data-chrome="pied-public"]{display:none !important}`,
            }}
          />
          <BandeauDevenirCollaborateur
            fondateur={fiche.estDirigeantPrincipal}
            liens={[
              { href: "/equipe", libelle: "Toute l'équipe" },
              ...(v2.regionSlug && v2.regionNom
                ? [
                    {
                      href: `/implantations/${v2.regionSlug}`,
                      libelle: `Axion-IA.com ${enRegion({ slug: v2.regionSlug, nameFr: v2.regionNom })}`,
                    },
                  ]
                : []),
              { href: "/journee-ia", libelle: "La Journée IA" },
            ]}
          />
          <PiedFiche
            v2={{
              region:
                v2.regionSlug && v2.regionNom
                  ? { slug: v2.regionSlug, nom: v2.regionNom }
                  : undefined,
              sansRecrutement: true,
              miseAJour: contenu.dateMiseAJour,
              hrefRetrait: sansContactDirect ? contactPerso.contact?.href : hrefContact,
              ...(fiche.estDirigeantPrincipal ? {} : { sansContactDirect: true }),
              ...(fiche.estDirigeantPrincipal ? { fondateur: true } : {}),
            }}
          />
        </>
      ) : (
        <PiedFiche liens={contenu.liensInternes} />
      )}
      {v2 && !fiche.estDirigeantPrincipal && contactPerso.contact ? (
        <BarreContact libelle={`Écrire à ${fiche.nom}`}>
          <ActionsFiche
            fiche={fiche}
            contenu={contenu}
            emplacement="barre"
            classeBouton="min-h-12 flex-1 px-3 text-sm"
            contact={{ href: contactPerso.contact.href, libelle: contactPerso.contact.libelle }}
          />
        </BarreContact>
      ) : null}
    </div>
  );
}
