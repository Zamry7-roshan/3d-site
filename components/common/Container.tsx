import { ReactNode } from "react";
import clsx from "clsx";
import { twMerge } from "tailwind-merge";

interface ContainerProps {
  children: ReactNode;
  className?: string;

  /**
   * Default: 1440px
   */
  size?: "sm" | "md" | "lg" | "xl" | "full";
}

const sizes = {
  sm: "max-w-4xl",
  md: "max-w-6xl",
  lg: "max-w-7xl",
  xl: "max-w-[1440px]",
  full: "max-w-full",
};

export default function Container({
  children,
  className,
  size = "xl",
}: ContainerProps) {
  return (
    <div
      className={twMerge(
        clsx(
          "mx-auto",
          "w-full",
          "px-5",
          "sm:px-6",
          "lg:px-8",
          "xl:px-10",
          sizes[size],
          className
        )
      )}
    >
      {children}
    </div>
  );
}