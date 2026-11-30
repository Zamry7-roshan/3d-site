"use client";

import Image from "next/image";
import { motion } from "framer-motion";

import Container from "@/components/common/Container";
import SectionTitle from "@/components/common/SectionTitle";


const galleryImages = [
  {
    src: "/images/gallery-1.jpg",
    title: "Training Facility",
  },
  {
    src: "/images/gallery-2.jpg",
    title: "Professional Sessions",
  },
  {
    src: "/images/gallery-3.jpg",
    title: "Team Activities",
  },
  {
    src: "/images/gallery-4.jpg",
    title: "Modern Equipment",
  },
  {
    src: "/images/gallery-5.jpg",
    title: "Expert Guidance",
  },
  {
    src: "/images/gallery-6.jpg",
    title: "Community Events",
  },
];


export default function Gallery() {

  return (

    <section
      className="
        relative
        overflow-hidden
        bg-[#08090b]
        py-24
      "
    >


      {/* Neon Glow */}

      <div
        className="
          absolute
          left-0
          top-0
          h-[400px]
          w-[400px]
          rounded-full
          bg-cyan-400/10
          blur-[120px]
        "
      />

      <div
        className="
          absolute
          right-0
          bottom-0
          h-[300px]
          w-[300px]
          rounded-full
          bg-blue-500/10
          blur-[100px]
        "
      />



      <Container>


        <SectionTitle
          title="Our Gallery"
          subtitle="Explore our facilities, programs, and moments that showcase our commitment to excellence."
        />



        <div
          className="
            mt-16
            grid
            gap-6
            sm:grid-cols-2
            lg:grid-cols-3
          "
        >


          {galleryImages.map((image,index)=>(


            <motion.div

              key={image.src}


              initial={{
                opacity:0,
                y:40,
              }}


              whileInView={{
                opacity:1,
                y:0,
              }}


              viewport={{
                once:true,
                amount:.2,
              }}


              transition={{
                duration:.5,
                delay:index*.1,
              }}


              className="
                group
                relative
                overflow-hidden
                rounded-3xl
                border
                border-white/10
                bg-[#11151c]
              "

            >



              <div
                className="
                  relative
                  aspect-[4/3]
                  overflow-hidden
                "
              >



                <Image

                  src={image.src}

                  alt={image.title}

                  fill

                  className="
                    object-cover
                    transition
                    duration-700
                    group-hover:scale-110
                  "

                />




                {/* Dark Overlay */}

                <div
                  className="
                    absolute
                    inset-0
                    bg-gradient-to-t
                    from-black/80
                    via-black/20
                    to-transparent
                    opacity-60
                    transition
                    duration-500
                    group-hover:opacity-90
                  "
                />





                {/* Cyan Border Glow */}


                <div
                  className="
                    absolute
                    inset-0
                    rounded-3xl
                    border
                    border-cyan-400/0
                    transition
                    duration-500
                    group-hover:border-cyan-400/50
                    group-hover:shadow-[0_0_40px_rgba(0,229,255,.25)]
                  "
                />





                {/* Title */}


                <div
                  className="
                    absolute
                    bottom-0
                    left-0
                    right-0
                    p-6
                    translate-y-4
                    opacity-0
                    transition
                    duration-500
                    group-hover:translate-y-0
                    group-hover:opacity-100
                  "
                >

                  <h3
                    className="
                      text-xl
                      font-semibold
                      text-white
                    "
                  >
                    {image.title}
                  </h3>


                  <p
                    className="
                      mt-1
                      text-sm
                      text-cyan-300
                    "
                  >
                    Premium Experience
                  </p>


                </div>



              </div>


            </motion.div>


          ))}


        </div>


      </Container>


    </section>

  );

}