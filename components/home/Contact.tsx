"use client";

import { motion } from "framer-motion";
import {
  Mail,
  Phone,
  MapPin,
} from "lucide-react";

import Container from "@/components/common/Container";
import SectionTitle from "@/components/common/SectionTitle";


const contactInfo = [
  {
    icon: Mail,
    title: "Email",
    value: "info@fuelhouse.com",
  },
  {
    icon: Phone,
    title: "Phone",
    value: "+1 (000) 000-0000",
  },
  {
    icon: MapPin,
    title: "Location",
    value: "Your Business Address",
  },
];


export default function Contact() {

  return (

    <section
      className="
        relative
        overflow-hidden
        bg-[#0b0d12]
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
          bg-blue-600/10
          blur-[100px]
        "
      />



      <Container>


        <SectionTitle
          title="Get In Touch"
          subtitle="Have questions or want to learn more? Our team is ready to help you."
        />




        <div
          className="
            mt-16
            grid
            gap-10
            lg:grid-cols-2
          "
        >



          {/* Information */}


          <motion.div

            initial={{
              opacity:0,
              x:-40,
            }}

            whileInView={{
              opacity:1,
              x:0,
            }}

            viewport={{
              once:true,
            }}

            transition={{
              duration:.5,
            }}

          >


            <h3
              className="
                text-3xl
                font-semibold
                text-white
              "
            >

              Let&apos;s Start A Conversation

            </h3>



            <p
              className="
                mt-4
                max-w-lg
                leading-relaxed
                text-gray-400
              "
            >

              Whether you need more information about our programs,
              services, or membership options, we are here to support you.

            </p>




            <div
              className="
                mt-8
                space-y-5
              "
            >

              {contactInfo.map((item)=>{

                const Icon = item.icon;

                return (

                  <div

                    key={item.title}

                    className="
                      flex
                      items-center
                      gap-4
                      rounded-2xl
                      border
                      border-white/10
                      bg-white/5
                      p-5
                      backdrop-blur-xl
                    "

                  >


                    <div
                      className="
                        flex
                        h-12
                        w-12
                        items-center
                        justify-center
                        rounded-full
                        bg-cyan-400/20
                        text-cyan-400
                      "
                    >

                      <Icon className="h-5 w-5"/>

                    </div>




                    <div>

                      <h4
                        className="
                          font-semibold
                          text-white
                        "
                      >

                        {item.title}

                      </h4>



                      <p
                        className="
                          text-sm
                          text-gray-400
                        "
                      >

                        {item.value}

                      </p>


                    </div>


                  </div>

                );

              })}


            </div>


          </motion.div>








          {/* Form */}


          <motion.form

            initial={{
              opacity:0,
              x:40,
            }}

            whileInView={{
              opacity:1,
              x:0,
            }}

            viewport={{
              once:true,
            }}

            transition={{
              duration:.5,
            }}


            className="
              rounded-3xl
              border
              border-white/10
              bg-white/5
              p-8
              backdrop-blur-xl
            "

          >


            <div className="grid gap-5">


              <input
                type="text"
                placeholder="Your Name"
                className="
                  rounded-xl
                  border
                  border-white/10
                  bg-black/30
                  px-5
                  py-4
                  text-white
                  placeholder:text-gray-500
                  outline-none
                  transition
                  focus:border-cyan-400
                "
              />



              <input
                type="email"
                placeholder="Your Email"
                className="
                  rounded-xl
                  border
                  border-white/10
                  bg-black/30
                  px-5
                  py-4
                  text-white
                  placeholder:text-gray-500
                  outline-none
                  transition
                  focus:border-cyan-400
                "
              />



              <input
                type="text"
                placeholder="Subject"
                className="
                  rounded-xl
                  border
                  border-white/10
                  bg-black/30
                  px-5
                  py-4
                  text-white
                  placeholder:text-gray-500
                  outline-none
                  transition
                  focus:border-cyan-400
                "
              />



              <textarea
                rows={5}
                placeholder="Your Message"
                className="
                  resize-none
                  rounded-xl
                  border
                  border-white/10
                  bg-black/30
                  px-5
                  py-4
                  text-white
                  placeholder:text-gray-500
                  outline-none
                  transition
                  focus:border-cyan-400
                "
              />





              <button
                type="submit"
                className="
                  rounded-full
                  bg-cyan-400
                  px-8
                  py-4
                  font-semibold
                  text-black
                  transition
                  hover:bg-cyan-300
                  hover:shadow-[0_0_40px_rgba(0,229,255,.4)]
                "
              >

                Send Message

              </button>


            </div>


          </motion.form>



        </div>


      </Container>


    </section>

  );

}