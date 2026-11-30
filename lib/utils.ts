import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge Tailwind classes safely
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format numbers with commas
 */
export function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

/**
 * Clamp a number between min and max values
 */
export function clamp(
  value: number,
  min: number,
  max: number
) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Linear interpolation
 */
export function lerp(
  start: number,
  end: number,
  amount: number
) {
  return start * (1 - amount) + end * amount;
}

/**
 * Convert degrees to radians
 */
export function degreesToRadians(degrees: number) {
  return degrees * (Math.PI / 180);
}

/**
 * Delay helper
 */
export function delay(ms: number) {
  return new Promise((resolve) =>
    setTimeout(resolve, ms)
  );
}