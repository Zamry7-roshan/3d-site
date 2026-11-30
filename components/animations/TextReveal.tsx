"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

interface TextRevealProps {
  children: ReactNode;
  delay?: number;
  duration?: number;
  className?: string;
}

export default function TextReveal({
  children,
  delay = 0,
  duration = 0.7,
  className = "",
}: TextRevealProps) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{
        once: true,
        amount: 0.3,
      }}
      className={`overflow-hidden ${className}`}
    >
      <motion.div
        variants={{
          hidden: {
            y: "100%",
            opacity: 0,
          },
          visible: {
            y: 0,
            opacity: 1,
            transition: {
              duration,
              delay,
              ease: [0.22, 1, 0.36, 1],
            },
          },
        }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}