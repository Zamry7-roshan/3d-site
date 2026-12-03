"use client";

import { useEffect, useState, type CSSProperties } from "react";

// =====================================
// LIVE CLOCK  (use it on the monitor, laptop and phone)
//
//   <LiveClock />                        -> Tue 1 Dec 11:56   (top bar)
//   <LiveClock variant="time" />         -> 11:56             (phone lock screen)
//   <LiveClock variant="date" />         -> Tuesday, 1 December
//   <LiveClock variant="dateShort" />    -> TUE 1 DEC         (phone lock screen)
//   <LiveClock variant="timeSeconds" />  -> 11:56:08
//
// Time zone: your CV says Dubai, so this uses Dubai (GST).
// Set CLOCK_TIMEZONE to undefined to show each visitor's own local time.
// =====================================

export const CLOCK_TIMEZONE: string | undefined = "Asia/Dubai";
export const CLOCK_LABEL = "GST";
export const CLOCK_CITY = "Dubai";

export type ClockVariant =
  "bar" | "time" | "timeSeconds" | "date" | "dateShort";

function formatClock(date: Date, variant: ClockVariant): string {
  const tz = CLOCK_TIMEZONE;

  if (variant === "time" || variant === "timeSeconds") {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: variant === "timeSeconds" ? "2-digit" : undefined,
      hourCycle: "h23",
      timeZone: tz,
    }).format(date);
  }

  if (variant === "date") {
    return new Intl.DateTimeFormat("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: tz,
    }).format(date);
  }

  if (variant === "dateShort") {
    const p = new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: tz,
    }).formatToParts(date);
    const g = (type: string) => p.find((x) => x.type === type)?.value ?? "";
    return `${g("weekday")} ${g("day")} ${g("month")}`.toUpperCase();
  }

  // "bar": Tue 1 Dec 11:56
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: tz,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")} ${get("hour")}:${get("minute")}`;
}

/** Returns the current time as text and keeps it ticking. */
export function useClock(variant: ClockVariant = "bar"): string {
  const [text, setText] = useState(() => formatClock(new Date(), variant));

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = formatClock(new Date(), variant);
      // only re-render when the text really changed (once a minute for "bar")
      setText((prev) => (prev === next ? prev : next));
    }, 1000);
    return () => window.clearInterval(id);
  }, [variant]);

  return text;
}

export function LiveClock({
  variant = "bar",
  className,
  style,
}: {
  variant?: ClockVariant;
  className?: string;
  style?: CSSProperties;
}) {
  const text = useClock(variant);
  return (
    <span className={className} style={style}>
      {text}
    </span>
  );
}
