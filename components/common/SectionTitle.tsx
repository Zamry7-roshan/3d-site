"use client";

import { motion } from "framer-motion";

interface SectionTitleProps {
  badge?: string;
  title: string;
  subtitle?: string;
  align?: "left" | "center";
  dark?: boolean;
  className?: string;
}

export default function SectionTitle({
  badge,
  title,
  subtitle,
  align = "left",
  dark = false,
  className = "",
}: SectionTitleProps) {

  const center = align === "center";

  return (
    <motion.div
      initial={{
        opacity: 0,
        y: 40,
      }}
      whileInView={{
        opacity: 1,
        y: 0,
      }}
      viewport={{
        once: true,
      }}
      transition={{
        duration: 0.7,
      }}
      className={`
        mb-16
        ${center ? "mx-auto text-center" : ""}
        ${className}
      `}
    >

      {badge && (
        <span
          className={`
            inline-flex
            mb-5
            rounded-full
            border
            px-4
            py-2
            text-xs
            font-semibold
            uppercase
            tracking-[0.25em]

            ${
              dark
              ? 
              "border-cyan-400/30 bg-cyan-400/10 text-cyan-400"
              :
              "border-cyan-500/20 bg-cyan-500/10 text-cyan-600"
            }
          `}
        >
          {badge}
        </span>
      )}



      <h2
        className={`
          font-[var(--font-bebas)]
          uppercase
          leading-[0.9]
          tracking-[0.03em]

          text-5xl
          sm:text-6xl
          md:text-7xl
          lg:text-8xl

          ${
            dark
            ?
            "text-white"
            :
            "text-neutral-900"
          }

        `}
        style={{
          WebkitTextStroke: "1px rgba(255,255,255,0.9)",
          textShadow:
            "0 0 00px rgba(0,229,255,0.25)",
        }}
      >
        {title}
      </h2>




      {subtitle && (
        <p
          className={`
            mt-6
            max-w-2xl
            text-base
            leading-8
            md:text-lg

            ${
              dark
              ?
              "text-gray-400"
              :
              "text-neutral-500"
            }

            ${center ? "mx-auto" : ""}
          `}
        >
          {subtitle}
        </p>
      )}

    </motion.div>
  );
}