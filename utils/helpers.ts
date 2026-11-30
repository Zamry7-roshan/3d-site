/* ==========================================
   HELPER FUNCTIONS
   Fuel House UI System
========================================== */


/**
 * Create a delay
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}


/**
 * Check if value exists
 */
export function isDefined<T>(
  value: T | null | undefined
): value is T {
  return value !== null && value !== undefined;
}


/**
 * Convert string into URL slug
 */
export function createSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}


/**
 * Capitalize first letter
 */
export function capitalize(
  value: string
): string {
  return (
    value.charAt(0).toUpperCase() +
    value.slice(1)
  );
}


/**
 * Format currency
 */
export function formatCurrency(
  amount: number,
  currency = "USD"
): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(amount);
}


/**
 * Format date
 */
export function formatDate(
  date: Date | string
): string {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(date));
}


/**
 * Generate random ID
 */
export function generateId(
  length = 8
): string {
  const characters =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

  let result = "";

  for (let i = 0; i < length; i++) {
    result += characters.charAt(
      Math.floor(
        Math.random() * characters.length
      )
    );
  }

  return result;
}


/**
 * Calculate percentage
 */
export function percentage(
  value: number,
  total: number
): number {
  if (total === 0) return 0;

  return Math.round(
    (value / total) * 100
  );
}


/**
 * Clamp number between range
 */
export function clamp(
  value: number,
  min: number,
  max: number
): number {
  return Math.min(
    Math.max(value, min),
    max
  );
}


/**
 * Check mobile device
 */
export function isMobile(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  return window.innerWidth < 768;
}


/**
 * Scroll to element smoothly
 */
export function scrollToElement(
  id: string
): void {
  const element =
    document.getElementById(id);

  if (!element) return;

  element.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}


/**
 * Get image URL safely
 */
export function getImageUrl(
  src?: string
): string {
  return src || "/images/placeholder.jpg";
}