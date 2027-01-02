// MES SUPPORTS — la carte de visite de l'apporteur (aperçu recto/verso et deux PDF).
//
// `/apporteur/dossier/<apporteurId>/<jeton>/supports`. Réservé à un apporteur SOUS CONTRAT SIGNÉ, hors mode
// restreint, par son lien personnel, interrupteur `APPORTEUR_CARTE_VISITE_ENABLED` allumé. Sinon (éteint, lien
// invalide, non signé, restreint, lien d'exemple) : un écran « Réservé » sobre, jamais un 404 brutal.
// Le code du QR est créé ICI, paresseusement, à la première ouverture ; table absente : « Bientôt disponible ».
// Composant SERVEUR : aucun JavaScript envoyé au navigateur. Aucun lien vers le lien court du QR : l'onglet montre le QR.

import type { Metadata } from "next";

import { assurerCodeCarte } from "@/features/apporteurs-reseau/carte-code";
import { identiteCarteDe } from "@/features/apporteurs-reseau/carte-visite";
import { lireContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { ongletJourneeIaActif } from "@/features/apporteurs-reseau/interrupteur-onglet-journee-ia";
import {
  espaceV10Actif,
  espaceV10Pour,
} from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { afficheJourneeIaActive } from "@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees";
import { lireFlyersPourVue } from "@/features/apporteurs-reseau/supports/flyers-2027/vue";
import { lireFlyersA5PourVue } from "@/features/apporteurs-reseau/supports/flyers-a5/apercu";
import { cleGuide } from "@/features/apporteurs-reseau/supports/guides/textes";
import { guidesActifs } from "@/features/apporteurs-reseau/supports/interrupteur-guides";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";
import { flyersPrixActifs } from "@/features/apporteurs-reseau/supports/interrupteur-flyers-prix";
import { kitImprimerActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-imprimer";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { tiroirsSupportsActifs } from "@/features/apporteurs-reseau/supports/interrupteur-tiroirs";
import { lireKitPourVue } from "@/features/apporteurs-reseau/supports/kit-pour-vue";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";

import { lirePageEnLigne } from "@/features/apporteurs-reseau/pour-demarrer/etat";

import { BandeauPageWeb } from "../_communs/BandeauPageWeb";
import { EcranReserve } from "../_v10/dernieres/EcranReserve";
import { Coquille, EcranEtat } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { TEXTES_JOURNEE_IA } from "../_v10/journee-ia/textes";
import { VUE_JOURNEE_IA } from "../_v10/journee-ia/lien";
import { VueJourneeIaV10 } from "../_v10/journee-ia/VueJourneeIaV10";
import { VuePourMesClientsV10 } from "../_v10/VuePourMesClientsV10";
import { TEXTES_SUPPORTS as TEXTES_V10 } from "../_v10/textes-v10/supports";
import { casReserveSupports } from "../_vues/cas-reserve-supports";
import { VueMesSupports } from "../_vues/VueMesSupports";
import { MES_SUPPORTS } from "../_vues/textes-mes-supports";
import { VueSupports } from "../_vues/VueSupports";
import { SUPPORTS_BIENTOT, SUPPORTS_RESERVE } from "../_vues/textes-supports";

export const dynamic = "force-dynamic";

const METADONNEES: Metadata = {
  title: { absolute: "Mes supports — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  if (!ongletJourneeIaActif() || !espaceV10Pour((await params).id)) return METADONNEES;
  return (await searchParams).vue === VUE_JOURNEE_IA
    ? { ...METADONNEES, title: { absolute: `${TEXTES_JOURNEE_IA.titre} — Axion-IA.com` } }
    : METADONNEES;
}

/** Le code du QR, créé ici aussi quand la carte de visite est éteinte. */
async function codeFlyers(id: string, code: string | null): Promise<string | null> {
  return code ?? (await assurerCodeCarte(id).catch(() => null));
}

/** Ce que l'adresse dit aux quatre tiroirs : `?tiroir=`, `?support=`, `?public=`, `?voir=`. */
async function tiroirsDe(searchParams: PageProps["searchParams"]) {
  const p = await searchParams;
  const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return {
    tiroir: un(p.tiroir),
    support: un(p.support),
    public: un(p.public),
    voir: un(p.voir),
    accord: un(p.accord),
  };
}

/** Les guides « Pour moi » : le nom des textes types, et le guide ouvert par `?guide=`. */
async function guidesDe(
  dossier: { prenom: string; nom: string },
  searchParams: PageProps["searchParams"],
) {
  const brut = (await searchParams).guide;
  return {
    nom: `${dossier.prenom} ${dossier.nom}`.trim(),
    ouvert: cleGuide(Array.isArray(brut) ? brut[0] : brut),
  };
}

export default async function MesSupportsPage({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  // « La Journée IA » (V10, éteint par défaut) : sinon `null`, et la suite est inchangée.
  const journeeIa = await VueJourneeIaV10(id, jeton, searchParams);
  if (journeeIa) return journeeIa;
  // Fiches allumées : la page devient « Mes supports » en trois familles ; éteintes : la carte seule, comme avant.
  const fiches = supportsFichesActifs();
  const active = carteVisiteActive() || fiches;
  const exemple = id.toLowerCase() === ID_DOSSIER_EXEMPLE;
  const dossier = !active || exemple ? null : await lireDossierOuAccueil(id, jeton);
  const cas = casReserveSupports({ active, exemple, dossier });
  if (!dossier || cas) {
    const r = SUPPORTS_RESERVE[cas ?? "lien"];
    if (espaceV10Actif())
      return (
        <EcranReserve
          id={id}
          jeton={jeton}
          pastille={r.pastille}
          titre={r.titre}
          ligne={r.texte}
          lienMort={cas === "lien"}
          aide={cas === "restreint"}
        />
      );
    return (
      <Coquille>
        <EcranEtat pastilleTexte={r.pastille} titre={r.titre} ligne={r.texte} />
      </Coquille>
    );
  }
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const code = carteVisiteActive() ? await assurerCodeCarte(dossier.id).catch(() => null) : null;
  const pageFaite = await lirePageEnLigne(dossier);
  const cadre = (titre: string, enfants: React.ReactNode) => (
    <EspaceCadre
      actif="supports"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={titre}
    >
      {pageFaite ? null : <BandeauPageWeb base={base} />}
      {enfants}
    </EspaceCadre>
  );
  if (fiches) {
    const brut = (await searchParams).q;
    const q = (Array.isArray(brut) ? brut[0] : brut) ?? "";
    const contexteCarte = code ? await lireContexteCarte(dossier.id) : null;
    const demande = (await searchParams).accord;
    const brutChoix = Array.isArray(demande) ? demande[0] : demande;
    const choisi = brutChoix === "f" || brutChoix === "m" ? brutChoix : null;
    const ctx = { mode: "apporteur", id: dossier.id, jeton, base } as const;
    // V10 (DS-11) : « Pour mes clients » ; éteint, la suite est inchangée.
    if (espaceV10Pour(dossier.id)) {
      // Flyers 2027 et flyers à remplir : le QR est le lien de la carte ; sans code (table absente), aucun.
      const codeQr = await codeFlyers(dossier.id, code);
      return cadre(
        TEXTES_V10.titre,
        await VuePourMesClientsV10({
          ctx,
          q: q.slice(0, 80),
          carte:
            code && contexteCarte
              ? {
                  identite: identiteCarteDe(dossier),
                  code,
                  contexteCarte,
                  accord: choisi,
                }
              : null,
          kitReseaux: kitReseauxActif(),
          ...(kitReseauxActif() ? await lireKitPourVue(dossier.id, dossier.prenom) : {}),
          afficheJourneeIa: await afficheJourneeIaActive(),
          ...(guidesActifs() ? { guides: await guidesDe(dossier, searchParams) } : {}),
          // Les flyers à remplir ne sont lus que pour les tiroirs : éteint, le stockage n'est pas touché.
          ...(tiroirsSupportsActifs()
            ? {
                tiroirs: await tiroirsDe(searchParams),
                flyersA5: codeQr ? await lireFlyersA5PourVue(dossier, codeQr) : [],
              }
            : {}),
          flyers: codeQr ? lireFlyersPourVue(dossier, codeQr) : null,
          ...(kitImprimerActif() && flyersPrixActifs()
            ? { kitImprimer: true, kitErreur: (await searchParams).kit === "erreur" }
            : {}),
        }),
      );
    }
    const carte =
      code && contexteCarte
        ? await VueSupports({
            ctx,
            identite: identiteCarteDe(dossier),
            code,
            contexteCarte,
            accord: choisi,
          })
        : null;
    return cadre(
      MES_SUPPORTS.titre,
      <VueMesSupports
        ctx={ctx}
        q={q.slice(0, 80)}
        carte={carte}
        accord={code && contexteCarte?.accordPage === "n" ? choisi : null}
        kitReseaux={kitReseauxActif()}
        {...(kitReseauxActif() ? await lireKitPourVue(dossier.id, dossier.prenom) : {})}
        afficheJourneeIa={await afficheJourneeIaActive()}
      />,
    );
  }
  if (!code) {
    return cadre(
      SUPPORTS_BIENTOT.titre,
      <p className="mt-4 text-[17px]">{SUPPORTS_BIENTOT.texte}</p>,
    );
  }
  const contexteCarte = await lireContexteCarte(dossier.id);
  const demande = (await searchParams).accord;
  const brutChoix = Array.isArray(demande) ? demande[0] : demande;
  const accord = brutChoix === "f" || brutChoix === "m" ? brutChoix : null;
  return cadre(
    "Ma carte de visite",
    await VueSupports({
      ctx: { mode: "apporteur", id: dossier.id, jeton, base },
      identite: identiteCarteDe(dossier),
      code,
      contexteCarte,
      accord,
    }),
  );
}
