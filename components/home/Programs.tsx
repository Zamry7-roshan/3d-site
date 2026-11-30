"use client";

import { motion } from "framer-motion";
import SectionTitle from "@/components/common/SectionTitle";
import Container from "@/components/common/Container";

const programs = [
  {
    title: "Fuel Solutions",
    description:
      "Reliable and efficient fuel solutions designed to support businesses with consistent supply and premium service.",
    number: "01",
  },
  {
    title: "Energy Management",
    description:
      "Smart energy strategies that improve efficiency, reduce waste, and create long-term value.",
    number: "02",
  },
  {
    title: "Industrial Support",
    description:
      "Professional support and customized solutions built around industrial and commercial requirements.",
    number: "03",
  },
  {
    title: "Sustainable Future",
    description:
      "Building cleaner and smarter solutions focused on innovation and responsible growth.",
    number: "04",
  },
];

export default function Programs() {
  return (
    <section
      className="
        relative
        overflow-hidden
        bg-[#16181d]
        py-24
      "
    >

      {/* Neon Background Glow */}

      <div
        className="
          absolute
          right-0
          top-0
          h-[450px]
          w-[450px]
          rounded-full
          bg-cyan-400/10
          blur-[120px]
        "
      />


      <Container>

        <SectionTitle
          title="Our Programs"
          subtitle="Designed to deliver reliable solutions, innovative technology, and sustainable growth."
        />


        <div
          className="
            mt-16
            grid
            gap-6
            md:grid-cols-2
          "
        >

          {programs.map((program,index)=>(

            <motion.div

              key={program.number}

              initial={{
                opacity:0,
                y:40
              }}

              whileInView={{
                opacity:1,
                y:0
              }}

              viewport={{
                once:true,
                amount:.2
              }}

              transition={{
                duration:.5,
                delay:index*.1
              }}


              className="
                group
                relative
                overflow-hidden
                rounded-3xl
                border
                border-white/10
                bg-[#0d1117]
                p-8
                transition-all
                duration-300
                hover:-translate-y-2
                hover:border-cyan-400/40
                hover:shadow-[0_20px_60px_rgba(0,229,255,.12)]
              "

            >


              {/* Number */}

              <span
                className="
                  text-sm
                  font-semibold
                  text-cyan-400
                "
              >

                {program.number}

              </span>





              {/* Title */}

              <h3
                className="
                  mt-5
                  text-2xl
                  font-semibold
                  text-white
                "
              >

                {program.title}

              </h3>





              {/* Description */}

              <p
                className="
                  mt-4
                  max-w-md
                  leading-relaxed
                  text-gray-400
                "
              >

                {program.description}

              </p>






              {/* Hover Line */}

              <div
                className="
                  absolute
                  bottom-0
                  left-8
                  right-8
                  h-[2px]
                  origin-left
                  scale-x-0
                  bg-cyan-400
                  transition-transform
                  duration-500
                  group-hover:scale-x-100
                "
              />


            </motion.div>

          ))}


        </div>


      </Container>

    </section>
  );
}