// E-mail à l'APPORTEUR — « Votre page web » (pages des collaborateurs, B3a1).
//
// Un gabarit, trois textes : l'invitation (#1), les deux rappels (#2) et l'accord à renouveler (#5).
// Livré au worker AVANT son émetteur : rien ne l'envoie encore. Aucune donnée personnelle autre
// que le prénom. Le lien de l'espace (`lienEspace`) est recalculé par l'émetteur, jamais repris.
// Aucun gabarit de repli : le plus proche (`apporteur-lien-espace`) porte un lien à jeton, et
// aucun gabarit ancien ne dit vrai (même motif que `refus-annonce.ts`).
//
// Tolérance : une valeur inconnue de `variante` ou de `rappel` (app plus récente que le worker)
// rend l'invitation simple.

import { Link, Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  variante?: "invitation" | "accord_v2";
  rappel?: 0 | 1 | 2;
  /** Lien de l'espace de l'apporteur ; le bouton pointe vers `<lienEspace>/ma-page`. */
  lienEspace?: string;
  /** Lien « Voir un exemple de page » (facultatif ; jamais dans l'accord à renouveler). */
  lienExemple?: string;
}

export const COPY_PAGE_INVITATION = {
  invitation: {
    subject: "Votre page web sur Axion-IA.com : on la prépare ensemble ?",
    preview: "Votre contrat est signé. Voici de quoi créer votre page, à votre rythme.",
    title: "Bienvenue : créez votre page web",
    paragraphes: [
      "Votre contrat est signé des deux côtés, et nous sommes heureux de vous compter parmi les collaborateurs et collaboratrices d'Axion-IA.com.",
      "Si vous le souhaitez, vous pouvez dès maintenant créer votre page sur le site : votre photo, votre parcours, les secteurs que vous connaissez, et un bouton pour que les dirigeants vous écrivent. Une personne que l'on voit et que l'on comprend est plus facile à contacter.",
      "Comptez une vingtaine de minutes. Vous pouvez enregistrer vos réponses et reprendre plus tard. Avant toute mise en ligne, vous voyez votre page telle qu'elle sera publiée, et vous pouvez la corriger. Vous pourrez la retirer à tout moment.",
    ],
    cta: "Créer ma page web",
    exemple: true,
    photo: true,
    fin: "Cette page est facultative : ne pas la demander n'a aucune conséquence, ni sur votre contrat, ni sur vos commissions. Si vous n'en voulez pas, dites-le en un clic depuis le même écran (« Je ne souhaite pas de page ») : nous ne vous en reparlerons plus.",
  },
  rappel1: {
    subject: "Votre page web, si vous le souhaitez toujours",
    preview: "Facultative : vous pouvez la créer depuis votre espace, à votre rythme.",
    title: "Votre page web",
    paragraphes: [
      "Il y a quelques jours, nous vous avons proposé une page à votre prénom sur le site d'Axion-IA.com. Nous nous permettons de vous en reparler, au cas où notre message vous aurait échappé.",
      "Cette page reste facultative, et ne pas la demander n'a aucune conséquence.",
    ],
    cta: "Créer ma page web",
    exemple: true,
    fin: "Si vous ne souhaitez pas de page, dites-le en un clic depuis le même écran : nous ne vous en reparlerons plus.",
  },
  rappel2: {
    subject: "Votre page web : notre dernier message à ce sujet",
    preview: "Elle reste possible depuis votre espace, sans limite de date.",
    title: "Votre page web",
    paragraphes: [
      "C'est notre dernier message au sujet de votre page sur le site d'Axion-IA.com. Si vous la souhaitez un jour, elle reste possible depuis votre espace, rubrique « Ma page web », sans limite de date.",
      "Elle est facultative : ne pas la demander n'a aucune conséquence.",
    ],
    cta: "Ouvrir Ma page web",
    exemple: true,
    fin: null,
  },
  accordV2: {
    subject: "Votre page web : un nouvel accord, si vous le souhaitez",
    preview: "Nous ne publions rien sans votre nouvel accord.",
    title: "Un nouvel accord pour votre page",
    paragraphes: [
      "Merci pour les réponses de votre page. Avant de la mettre en ligne, nous avons fait évoluer les pages et l'accord qui les accompagne : votre page est présentée dans la rubrique « Collaborateurs », votre photo porte un petit logo Axion-IA.com, et votre page peut être présentée sur les réseaux sociaux d'Axion-IA.com.",
      "Nous ne publions rien sans votre nouvel accord. Vos réponses sont gardées. Quelques questions nouvelles complètent la page ; vous la voyez ensuite telle qu'elle sera publiée, avant de l'envoyer.",
      "Cette page reste facultative. Si vous ne la souhaitez plus, dites-le en un clic depuis le même écran.",
    ],
    cta: "Revoir ma page web",
    exemple: false,
    fin: null,
  },
  photo: {
    titre: "Optimisez votre photo",
    intro:
      "Une belle photo fait beaucoup pour une page. Si la vôtre est un peu ancienne ou prise à la hâte, vous pouvez l'améliorer gratuitement avec ChatGPT : envoyez-lui votre photo, puis collez ce texte.",
    prompt:
      "Améliore cette photo de profil professionnelle : garde mon visage et mes traits STRICTEMENT identiques, ne change ni mes traits ni mon âge ; tenue professionnelle indispensable (veste ou chemise), fond neutre et lumineux, cadrage buste, lumière douce, rendu naturel.",
    fin: "Vérifiez que le résultat vous ressemble vraiment, puis déposez-le dans votre page. Si vous préférez garder votre photo d'origine, c'est tout aussi bien.",
  },
  ligneExemple: "Pour voir à quoi ressemble une page :",
  liensExemple: "Voir un exemple de page",
  sansLien:
    "Ouvrez votre espace depuis le dernier e-mail que nous vous avons envoyé, rubrique « Ma page web ».",
} as const;

type Texte =
  | typeof COPY_PAGE_INVITATION.invitation
  | typeof COPY_PAGE_INVITATION.rappel1
  | typeof COPY_PAGE_INVITATION.rappel2
  | typeof COPY_PAGE_INVITATION.accordV2;

/** Le texte à rendre : accord v2 → #5 ; sinon rappel 1 ou 2 → #2 ; toute autre valeur → #1. */
function choisir(p: Payload): Texte {
  if (p.variante === "accord_v2") return COPY_PAGE_INVITATION.accordV2;
  if (p.rappel === 1) return COPY_PAGE_INVITATION.rappel1;
  if (p.rappel === 2) return COPY_PAGE_INVITATION.rappel2;
  return COPY_PAGE_INVITATION.invitation;
}

export const apporteurPageInvitationSubject = (
  _locale: string,
  payload: Record<string, unknown>,
): string => choisir(payload as Payload).subject;

function prenomDe(p: Payload): string {
  return typeof p.prenom === "string" ? (p.prenom.trim().split(/\s+/)[0] ?? "") : "";
}

const para = emailStyles.paragraphStyle;

export function ApporteurPageInvitationEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const c = choisir(p);
  const espace =
    typeof p.lienEspace === "string" && p.lienEspace.trim()
      ? p.lienEspace.trim().replace(/\/+$/, "")
      : null;
  const exemple =
    c.exemple && typeof p.lienExemple === "string" && p.lienExemple.trim()
      ? p.lienExemple.trim()
      : null;
  const photo = "photo" in c && c.photo === true;
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      {...(espace ? { cta: { label: c.cta, href: `${espace}/ma-page` }, ctaSecret: true } : {})}
      apresCta={
        <>
          {exemple ? (
            <Text style={para}>
              {COPY_PAGE_INVITATION.ligneExemple}{" "}
              <Link
                href={exemple}
                style={{ color: emailStyles.COLORS.accent, textDecoration: "underline" }}
              >
                {COPY_PAGE_INVITATION.liensExemple}
              </Link>
            </Text>
          ) : null}
          {photo ? (
            <>
              <Text style={{ ...para, fontWeight: 700 }}>{COPY_PAGE_INVITATION.photo.titre}</Text>
              <Text style={para}>{COPY_PAGE_INVITATION.photo.intro}</Text>
              <Text style={{ ...para, fontStyle: "italic" }}>
                {`« ${COPY_PAGE_INVITATION.photo.prompt} »`}
              </Text>
              <Text style={para}>{COPY_PAGE_INVITATION.photo.fin}</Text>
            </>
          ) : null}
          {c.fin ? <Text style={para}>{c.fin}</Text> : null}
        </>
      }
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={para}>{salutation({ prenom: prenomDe(p) }, locale)}</Text>
      {c.paragraphes.map((t) => (
        <Text key={t} style={para}>
          {t}
        </Text>
      ))}
      {espace ? null : <Text style={para}>{COPY_PAGE_INVITATION.sansLien}</Text>}
    </EmailLayout>
  );
}
