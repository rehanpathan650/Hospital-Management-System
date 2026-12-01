import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function guestName(g: { firstName: string; lastName: string }) {
  return `${g.firstName} ${g.lastName}`.trim();
}
