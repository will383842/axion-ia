/**
 * Classement d'un message de la Search Console par règles FIXES (O12). Module PUR, sans IA.
 * Lit l'objet et le résumé calculé par Zoho, bornés ; jamais le corps entier.
 */
/** « autre » : message courant RECONNU. « inconnu » : rien de reconnu, l'appelant doit le signaler. */
export type ClasseMessage = "securite" | "action_manuelle" | "autre" | "inconnu";

const OBJET_MAX = 500;
const RESUME_MAX = 2_000;

/** Minuscules, sans accents, tout séparateur ramené à une espace. */
function normaliser(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const SECURITE = [
  /\bproblemes? de securite\b/,
  /\bsecurity (issues?|problems?)\b/,
  /\b(contenu|site|pages?|url) (a ete )?pirates?e?s?\b/,
  /\bpiratages?\b/,
  /\b(hacked|hacking|malware|phishing|hameconnage)\b/,
  /\bingenierie sociale\b/,
  /\bsocial engineering\b/,
  /\blogiciels? (malveillants?|indesirables?)\b/,
  /\bunwanted software\b/,
  /\bharmful (downloads?|content)\b/,
  /\btelechargements? (dangereux|nuisibles?|malveillants?)\b/,
  /\bdeceptive (content|pages?|site)\b/,
];
const ACTION_MANUELLE = [
  /\b(actions?|mesures?) manuelles?\b/,
  /\bmanual (spam )?actions?\b/,
  /\bunnatural (inbound |outbound )?links?\b/,
  /\bliens? (artificiels?|non naturels?)\b/,
  /\b(pure|major) spam\b/,
  /\bspam (pur|majeur)\b/,
  /\breconsideration request\b/,
  /\bdemande de reexamen\b/,
  /\bthin content\b/,
];

/** Messages courants, sur l'OBJET seul : ce qui n'y figure pas est « inconnu », jamais écarté en silence. */
const COURANT = [
  /\bperformances?\b/,
  /\b(clics?|clicks?|impressions?)\b/,
  /\b(indexation|indexing|indexed|indexees?)\b/,
  /\b(sitemaps?|plans? du site)\b/,
  /\b(signaux web essentiels|core web vitals|ergonomie mobile|mobile usability)\b/,
  /\b(donnees structurees|structured data|resultats enrichis|rich results)\b/,
  /\b(fils? d ariane|breadcrumbs?|extraits? d avis|review snippets?|product snippets?|merchant listings?)\b/,
];

export function classer(objet: string, resume: string): ClasseMessage {
  const t = `${normaliser(objet.slice(0, OBJET_MAX))} | ${normaliser(resume.slice(0, RESUME_MAX))}`;
  if (SECURITE.some((r) => r.test(t))) return "securite";
  if (ACTION_MANUELLE.some((r) => r.test(t))) return "action_manuelle";
  return COURANT.some((r) => r.test(normaliser(objet.slice(0, OBJET_MAX)))) ? "autre" : "inconnu";
}

/** L'objet ou le résumé nomme-t-il axion-ia.com, et pas un domaine qui lui ressemble ? */
export function nommeNotreSite(objet: string, resume: string): boolean {
  const t = `${objet.slice(0, OBJET_MAX)} ${resume.slice(0, RESUME_MAX)}`.toLowerCase();
  return /(^|[^a-z0-9.-]|www\.)axion-ia\.com(?![a-z0-9-]|\.[a-z0-9])/.test(t);
}
