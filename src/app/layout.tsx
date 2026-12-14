import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SiteSidebar } from "@/components/site-sidebar";
import "./globals.css";

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ClearPath Review",
  description: "Compliance review for ClearPath Financial marketing assets.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full bg-background antialiased`}>
      <body className="min-h-full flex flex-col bg-muted/30">
        <TooltipProvider>
          <SiteSidebar />
          <div className="flex-1 md:pl-56">
            <main className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8">{children}</main>
          </div>
        </TooltipProvider>
      </body>
    </html>
  );
}
