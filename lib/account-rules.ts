/* Checks shared by the forms and the server. */

export const MIN_PASSWORD = 8;
export const validEmail = (v: string) => /^\S+@\S+\.\S+$/.test(v);

/** Accepts Arabic digits, spaces and dashes, and keeps only the number. */
export function cleanPhone(v: string) {
  return v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\s()-]/g, "");
}
export const validPhone = (v: string) => /^\+?[0-9]{8,15}$/.test(cleanPhone(v));
export const validText = (v: string) => v.trim().length > 0 && v.trim().length <= 120;

/** The largest photo the site accepts once it is shrunk, in bytes. */
export const MAX_PHOTO = 512 * 1024;
