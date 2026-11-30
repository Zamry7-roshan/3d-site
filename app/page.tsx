// import Hero from "@/components/home/Hero";
// import About from "@/components/home/About";
// import Programs from "@/components/home/Programs";
// import Trainers from "@/components/home/Trainers";
// import Membership from "@/components/home/Membership";
// import Gallery from "@/components/home/Gallery";
// import Testimonials from "@/components/home/Testimonials";
// import CTA from "@/components/home/CTA";
// import Contact from "@/components/home/Contact";

// export default function Home() {
//   return (
//     <main>
//       <Hero />

//       <About />

//       <Programs />

//       <Trainers />

//       <Membership />

//       <Gallery />

//       <Testimonials />

//       <CTA />

//       <Contact />
//     </main>
//   );
// }


"use client";

import dynamic from "next/dynamic";

const DigitalDesk = dynamic(
  () => import("@/components/DigitalDesk"),
  { ssr: false }
);

export default function Home() {
  return <DigitalDesk />;
}
