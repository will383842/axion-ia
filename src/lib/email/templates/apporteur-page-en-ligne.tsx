// E-mail au COLLABORATEUR — « Votre page web est en ligne » (#6), fiche F1a des pages des collaborateurs.
//
// Livré au worker AVANT son émetteur : rien ne l'envoie encore. L'émetteur pose `gabaritRepli: "equipe-page-en-ligne"`
// (gabarit ancien, rendu sans lien à jeton, qui reste vrai) ; ce gabarit-ci ne l'utilise pas lui-même.
//
// La charge ne porte aucun jeton : `lienEspace` est ajouté par l'émetteur (`avecLienEspace`) et les deux liens
// « Signaler une correction » / « Retirer ma page web » en sont dérivés. Sans `lienEspace`, les deux phrases renvoient
// à l'espace sans lien. `adresse` n'est un lien que si elle est en https sur axion-ia.com.
//
// Aucun compte à rebours, aucune date limite, aucune injonction. Aucun module serveur importé : le gabarit est
// atteint par le worker.

import { Link, Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

type InformationDemandes = "aucune" | "sans_avenant" | "avec_avenant";

interface Payload {
  prenom?: string;
  adresse: string;
  modifieeSurLeFond?: boolean;
  informationDemandes?: InformationDemandes;
  lienEspace?: string;
  gabaritRepli?: string;
}

export const COPY_PAGE_EN_LIGNE = {
  subject: "Votre page web est en ligne sur Axion-IA.com",
  preview: "Votre page web est en ligne. Vous pouvez la corriger ou la retirer quand vous voulez.",
  title: "Votre page web est en ligne",
  bouton: "Voir ma page web",
  laVoici: "Votre page web est en ligne. La voici : ",
  sansAdresse:
    "Votre page web est en ligne. Vous la retrouvez depuis votre espace, rubrique « Ma page web ».",
  modifieeSurLeFond:
    "Avant la mise en ligne, nous avons fait quelques corrections de forme sur votre page, sans en changer le sens. Si quelque chose ne vous convient pas, signalez-le : nous corrigeons.",
  correctionIntro: "Une erreur, un mot à changer ? ",
  correctionLien: "Signaler une correction",
  correctionApres: " (depuis votre espace).",
  correctionSansLien:
    "Vous pouvez signaler une correction depuis votre espace, rubrique « Ma page web ».",
  retraitIntro: "Vous pouvez retirer votre page à tout moment, sans motif : ",
  retraitLien: "Retirer ma page web",
  retraitApres: "Elle est alors retirée du site sans délai.",
  retraitSansLien:
    "Vous pouvez retirer votre page à tout moment, sans motif, depuis votre espace, rubrique « Ma page web ». Elle est alors retirée du site sans délai.",
  qr: "Le lien de votre page et son QR code sont dans votre espace, rubrique « Ma page web ». Vous pouvez les utiliser si vous le souhaitez, sur votre carte de visite, dans votre signature d'e-mail ou auprès des dirigeants que vous rencontrez.",
  demandesSansAvenant:
    "Si une entreprise écrit à Axion-IA.com depuis votre page, Axion-IA.com lui répond et peut vous en informer par e-mail. Si vous joignez vous-même cette entreprise, vous pouvez la déclarer depuis votre espace, comme toute entreprise que vous avez jointe. C'est toujours facultatif.",
  demandesAvecAvenant:
    "Si une entreprise écrit à Axion-IA.com depuis votre page, Axion-IA.com lui répond et peut vous en informer par e-mail. Si vous joignez vous-même cette entreprise, vous pouvez la déclarer depuis votre espace : chaque e-mail vous indique jusqu'à quelle date votre déclaration compte pour vous, selon l'avenant « Demandes reçues par votre page ». C'est toujours facultatif.",
  moteurs:
    "Les moteurs de recherche découvrent une page nouvelle en général en quelques jours ; nous ne pouvons pas garantir quand elle y apparaîtra.",
  merci: "Merci de votre confiance, et bienvenue parmi nous.",
} as const;

export const apporteurPageEnLigneSubject = (): string => COPY_PAGE_EN_LIGNE.subject;

const HOTE_SITE = "axion-ia.com";

/** L'adresse de la page, seulement si elle est en https sur axion-ia.com ; sinon chaîne vide. */
function adresseSure(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.trim();
  if (s === "" || s.length > 300) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" &&
      u.hostname === HOTE_SITE &&
      u.username === "" &&
      u.password === ""
      ? u.toString()
      : "";
  } catch {
    return "";
  }
}

/** Le lien de l'espace, sans « / » final, seulement s'il est en https ; sinon chaîne vide. */
function espaceSur(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.trim().replace(/\/+$/, "");
  if (s === "" || s.length > 600) return "";
  try {
    return new URL(s).protocol === "https:" ? s : "";
  } catch {
    return "";
  }
}

const prenomDe = (p: Partial<Payload>): string =>
  typeof p.prenom === "string" ? (p.prenom.trim().split(/\s+/)[0] ?? "") : "";

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

const para = emailStyles.paragraphStyle;

export function ApporteurPageEnLigneEmail({ locale, payload }: Props) {
  const p = payload as Partial<Payload>;
  const c = COPY_PAGE_EN_LIGNE;
  const adresse = adresseSure(p.adresse);
  const espace = espaceSur(p.lienEspace);
  const info = p.informationDemandes;
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(adresse ? { cta: { label: c.bouton, href: adresse } } : {})}
    >
      <Text style={para}>
        {`${salutation({ prenom: prenomDe(p) }, locale)} ${adresse ? `${c.laVoici}${adresse}` : c.sansAdresse}`}
      </Text>
      {p.modifieeSurLeFond === true ? <Text style={para}>{c.modifieeSurLeFond}</Text> : null}
      {espace ? (
        <>
          <Text style={para}>
            {c.correctionIntro}
            <Link
              href={`${espace}/aide?sujet=page`}
              style={{ color: emailStyles.COLORS.accent, textDecoration: "underline" }}
            >
              {c.correctionLien}
            </Link>
            {c.correctionApres}
          </Text>
          <Text style={para}>
            {c.retraitIntro}
            <Link
              href={`${espace}/ma-page/retirer`}
              style={{ color: emailStyles.COLORS.accent, textDecoration: "underline" }}
            >
              {c.retraitLien}
            </Link>
            <br />
            {c.retraitApres}
          </Text>
        </>
      ) : (
        <>
          <Text style={para}>{c.correctionIntro + c.correctionSansLien}</Text>
          <Text style={para}>{c.retraitSansLien}</Text>
        </>
      )}
      <Text style={para}>{c.qr}</Text>
      {info === "sans_avenant" ? <Text style={para}>{c.demandesSansAvenant}</Text> : null}
      {info === "avec_avenant" ? <Text style={para}>{c.demandesAvecAvenant}</Text> : null}
      <Text style={para}>{c.moteurs}</Text>
      <Text style={para}>{c.merci}</Text>
    </EmailLayout>
  );
}
