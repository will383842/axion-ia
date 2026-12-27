// Objets du formulaire de contact : seules valeurs lues par le navigateur. Séparées du schéma pour ne
// pas lui livrer Zod. ⛔ Aucun import de `zod` ici.

// 13 types couvrant 100 % des demandes possibles (v2 2026-05-28 ; + journee_ia).
//
// Organisation en 2 groupes visuels côté UI (TYPE_GROUPS ci-dessous), mais le
// schema reste à plat (discriminant unique). Les nouveaux types (presse,
// recrutement, speaker, investisseur, support_client) s'inscrivent dans le
// pattern polymorphe Submission — pas de migration DB nécessaire, dispatch
// notif/email/Telegram routé via les helpers de actions.ts.
export const UNIFIED_CONTACT_TYPES = [
  // Groupe 1 — Projet IA pour mon entreprise (intent commercial)
  "journee_ia",
  "audit",
  "implementation",
  "formation",
  "un_a_un",
  "devis",
  // Groupe 2 — Autres demandes (non-commercial / périphérique)
  "partenariat",
  "presse",
  "recrutement",
  "speaker",
  "investisseur",
  "support_client",
  "autre",
] as const;
export type UnifiedContactType = (typeof UNIFIED_CONTACT_TYPES)[number];
