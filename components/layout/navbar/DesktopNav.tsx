"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { motion } from "framer-motion";

import Button from "@/components/common/Button";

const navItems = [
  {
    label: "Home",
    href: "#hero",
  },
  {
    label: "About",
    href: "#about",
  },
  {
    label: "Programs",
    href: "#programs",
  },
  {
    label: "Membership",
    href: "#membership",
  },
  {
    label: "Trainers",
    href: "#trainers",
  },
  {
    label: "Contact",
    href: "#contact",
  },
];

export default function DesktopNav() {
  return (
    <nav className="hidden items-center gap-10 xl:flex ">
      <ul className="flex items-center gap-8">
        {navItems.map((item, index) => (
          <motion.li
            key={item.label}
            initial={{
              opacity: 0,
              y: -20,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              delay: 0.08 * index,
              duration: 0.5,
            }}
          >
            <Link
              href={item.href}
              className="group relative text-sm font-medium uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:text-lime-400"
            >
              {item.label}

              <span
                className="
                  absolute
                  -bottom-2
                  left-0
                  h-[2px]
                  w-0
                  bg-lime-400
                  transition-all
                  duration-300
                  group-hover:w-full
                  
                "
              />
            </Link>
          </motion.li>
        ))}
      </ul>

      <Button
      className="text-white transition-colors duration-300 hover:text-gradient-to-r from-cyan-300 via-cyan-400 to-blue-500 bg-clip-text  "
        size="md"
        
        rightIcon={<ArrowUpRight size={18} />}
      >
        Join Now
      </Button>
    </nav>
  );
}