"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import Logo from "@/components/layout/navbar/Logo";

const footerLinks = [
  {
    title: "Company",
    links: [
      {
        name: "About Us",
        href: "/about",
      },
      {
        name: "Services",
        href: "/services",
      },
      {
        name: "Projects",
        href: "/projects",
      },
      {
        name: "Contact",
        href: "/contact",
      },
    ],
  },
  {
    title: "Support",
    links: [
      {
        name: "Privacy Policy",
        href: "/privacy",
      },
      {
        name: "Terms & Conditions",
        href: "/terms",
      },
      {
        name: "FAQ",
        href: "/faq",
      },
    ],
  },
];

const socialLinks = [
  {
    name: "Instagram",
    href: "#",
  },
  {
    name: "LinkedIn",
    href: "#",
  },
  {
    name: "Facebook",
    href: "#",
  },
];

export default function Footer() {
  return (
    <footer className="border-t border-neutral-200 bg-white">
      <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8">

        {/* Top Section */}
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-4">

          {/* Brand */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            <Logo />

            <p className="mt-5 max-w-xs text-sm leading-6 text-neutral-500">
              Building modern solutions with quality, innovation, and
              commitment.
            </p>
          </motion.div>


          {/* Links */}
          {footerLinks.map((section) => (
            <div key={section.title}>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-900">
                {section.title}
              </h3>

              <ul className="mt-5 space-y-3">
                {section.links.map((link) => (
                  <li key={link.name}>
                    <Link
                      href={link.href}
                      className="
                        text-sm 
                        text-neutral-500 
                        transition
                        hover:text-green-600
                      "
                    >
                      {link.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}


          {/* Social */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-900">
              Follow Us
            </h3>

            <ul className="mt-5 space-y-3">
              {socialLinks.map((social) => (
                <li key={social.name}>
                  <Link
                    href={social.href}
                    className="
                      text-sm
                      text-neutral-500
                      transition
                      hover:text-green-600
                    "
                  >
                    {social.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

        </div>


        {/* Bottom */}
        <div
          className="
            mt-14
            flex
            flex-col
            gap-4
            border-t
            border-neutral-200
            pt-8
            text-sm
            text-neutral-500
            md:flex-row
            md:items-center
            md:justify-between
          "
        >
          <p>
            © {new Date().getFullYear()} Fuel House. All rights reserved.
          </p>

          <p>
            Designed with modern technology.
          </p>
        </div>

      </div>
    </footer>
  );
}