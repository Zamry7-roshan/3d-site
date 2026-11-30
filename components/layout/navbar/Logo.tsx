"use client";

import Link from "next/link";
import { motion } from "framer-motion";

export default function Logo() {
  return (
    <Link href="/" className="group flex items-center">
      <motion.div
        initial={{
          opacity: 0,
          y: -10,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        transition={{
          duration: 0.5,
          ease: "easeOut",
        }}
        className="flex flex-col leading-none"
      >
        {/* Main Logo Text */}
        <span
          className="
            text-2xl 
            font-extrabold 
            tracking-tight 
            text-neutral-900
            transition-colors
            duration-300
            group-hover:text-green-600
          "
        >
          FUEL
        </span>

        {/* Sub Logo Text */}
        <span
          className="
            text-[10px]
            font-medium
            uppercase
            tracking-[0.25em]
            text-neutral-500
          "
        >
          House
        </span>
      </motion.div>
    </Link>
  );
}