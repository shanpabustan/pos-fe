import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { ToastContainer } from "@/shared/ui/ToastContainer";
import { appFont } from "@/shared/fonts";
import { themeInitScript } from "@/shared/lib/theme";

export const metadata: Metadata = {
  title: { default: "POS / MMS", template: "%s · POS / MMS" },
  description: "Point of sale and merchandise management: Back Office, POS terminal and kitchen display.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={appFont.variable} suppressHydrationWarning>
      <head>
        {/* Applies the saved theme before first paint (no flash). */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">
        <Providers>{children}</Providers>
        <ToastContainer />
      </body>
    </html>
  );
}
