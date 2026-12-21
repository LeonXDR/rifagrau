import type { Metadata, Viewport } from "next";
import "./globals.css";
import MusicToggle from "@/components/MusicToggle";
import HelpCenter from "@/components/HelpCenter";

export const metadata: Metadata = {
  title: "RifasGrau | RifasGrau no es la moto, eres tú",
  description: "Explora rifas, consulta tus tickets y sigue los resultados en RifasGrau.",
  applicationName: "RifasGrau"
};
export const viewport: Viewport = { themeColor: "#090504", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es">
    <head>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,700;1,800&family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
    </head>
    <body>{children}<MusicToggle /><HelpCenter /></body>
  </html>;
}
