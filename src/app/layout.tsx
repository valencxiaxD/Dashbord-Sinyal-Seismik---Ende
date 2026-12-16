import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "SeismoPulse • Ende Earthquake Signal Analysis",
  description:
    "Interactive Bento Grid Seismic Signal Processing Dashboard for Ende Earthquake (II.KAPI)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className={`${jakarta.className} antialiased min-h-screen`}>
        {children}
      </body>
    </html>
  );
}
