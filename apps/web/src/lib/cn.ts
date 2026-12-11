import clsx, { type ClassValue } from 'clsx';

/** Class joiner. Deliberately no merge step: our scale has custom tokens (text-mega, text-fg) that merge libraries misread. */
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}
