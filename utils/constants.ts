/* ==========================================
   GLOBAL CONSTANTS
   Fuel House UI System
========================================== */


/* ==========================
   Site Information
========================== */

export const SITE_CONFIG = {
  name: "Fuel House",
  description:
    "Premium solutions built for performance, innovation, and sustainable growth.",
  url: "https://fuelhouse.com",

  email: "info@fuelhouse.com",
  phone: "+1 (000) 000-0000",

  social: {
    instagram: "#",
    facebook: "#",
    linkedin: "#",
    twitter: "#",
  },
};


/* ==========================
   Navigation
========================== */

export const NAV_LINKS = [
  {
    name: "Home",
    href: "/",
  },
  {
    name: "About",
    href: "/about",
  },
  {
    name: "Programs",
    href: "/programs",
  },
  {
    name: "Trainers",
    href: "/trainers",
  },
  {
    name: "Membership",
    href: "/membership",
  },
  {
    name: "Gallery",
    href: "/gallery",
  },
  {
    name: "Contact",
    href: "/contact",
  },
];


/* ==========================
   Programs
========================== */

export const PROGRAMS = [
  {
    title: "Fuel Solutions",
    description:
      "Reliable solutions designed to support businesses with efficient and professional services.",
  },
  {
    title: "Energy Management",
    description:
      "Smart strategies focused on improving efficiency and creating long-term value.",
  },
  {
    title: "Industrial Support",
    description:
      "Customized services built around commercial and industrial requirements.",
  },
  {
    title: "Sustainable Growth",
    description:
      "Future-focused solutions designed for responsible development.",
  },
];


/* ==========================
   Membership Plans
========================== */

export const MEMBERSHIP_PLANS = [
  {
    title: "Basic",
    price: "$49",
    features: [
      "Basic programs access",
      "Community support",
      "Progress tracking",
    ],
  },
  {
    title: "Premium",
    price: "$99",
    popular: true,
    features: [
      "Advanced programs",
      "Expert guidance",
      "Priority support",
    ],
  },
  {
    title: "Enterprise",
    price: "$199",
    features: [
      "Custom solutions",
      "Dedicated support",
      "Advanced reporting",
    ],
  },
];


/* ==========================
   Animation Settings
========================== */

export const ANIMATION = {
  duration: {
    fast: 0.3,
    normal: 0.6,
    slow: 1,
  },

  easing: {
    smooth: [0.22, 1, 0.36, 1],
  },

  viewport: {
    once: true,
    amount: 0.2,
  },
};


/* ==========================
   Breakpoints
========================== */

export const BREAKPOINTS = {
  mobile: 640,
  tablet: 768,
  desktop: 1024,
  large: 1280,
};


/* ==========================
   Routes
========================== */

export const ROUTES = {
  home: "/",
  about: "/about",
  programs: "/programs",
  trainers: "/trainers",
  membership: "/membership",
  gallery: "/gallery",
  contact: "/contact",
};