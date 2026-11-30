

import CustomCursor from "@/components/layout/CustomCursor";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
     <body>
  <CustomCursor>
    {children}
  </CustomCursor>
</body>
    </html>
  );
}