import type { Metadata, Viewport } from "next";
// Fuentes autoalojadas (sin peticiones a Google Fonts en build ni en runtime)
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import { FeedbackHost } from "@/components/kit/feedback";

export const metadata: Metadata = {
  title: "Personal Dashboard",
  description: "Finanzas, nutrición, armario, cerebro y tareas en un solo panel.",
};

export const viewport: Viewport = {
  themeColor: "#1f1d1a",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body className="min-h-dvh antialiased">
        {children}
        <FeedbackHost />
      </body>
    </html>
  );
}
