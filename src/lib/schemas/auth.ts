// Zod schemas pour Auth.js v5 + 2FA TOTP (Sprint 15 / M8).
//
// signInSchema   : payload Credentials provider (login + password + 2fa optionnel)
// setup2FASchema : verification du code 2FA lors du setup initial
// secondFacteurSchema : mot de passe + code (TOTP ou de secours), changement d'appareil

import { z } from "zod";
import { MOTIF_CODE_SECOURS, normaliserCodeSecours } from "@/lib/auth-codes-secours";

/**
 * Champ de formulaire optionnel, tel que Auth.js le rend : `undefined` arrive
 * sous la forme du texte « undefined » ; vide et absent valent « non renseigné ».
 */
export function champOptionnel(brut: unknown): string | undefined {
  return typeof brut === "string" && brut !== "" && brut !== "undefined" ? brut : undefined;
}

const codeSecoursSaisi = z
  .string()
  .transform(normaliserCodeSecours)
  .pipe(z.string().regex(MOTIF_CODE_SECOURS, "Code de secours invalide."));

export const signInSchema = z
  .object({
    email: z.string().email("Email invalide."),
    password: z.string().min(8, "Mot de passe trop court."),
    totp: z
      .string()
      .regex(/^\d{6}$/, "Code 2FA invalide.")
      .optional(),
    codeSecours: codeSecoursSaisi.optional(),
  })
  .refine((v) => !(v.totp && v.codeSecours), {
    message: "Un seul code à la fois.",
    path: ["codeSecours"],
  });
export type SignInInput = z.infer<typeof signInSchema>;

export const setup2FASchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Code 2FA invalide."),
});
export type Setup2FAInput = z.infer<typeof setup2FASchema>;

/** Changement de téléphone et régénération des codes : mot de passe + un code. */
export const secondFacteurSchema = z.object({
  password: z.string().min(8),
  code: z
    .string()
    .max(64, "Code invalide.")
    .refine(
      (c) => /^\d{6}$/.test(c) || MOTIF_CODE_SECOURS.test(normaliserCodeSecours(c)),
      "Code invalide.",
    ),
});
export type SecondFacteurInput = z.infer<typeof secondFacteurSchema>;
