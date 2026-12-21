import type { Metadata } from "next";
import "./globals.css";
import MusicToggle from "@/components/MusicToggle";
import HelpCenter from "@/components/HelpCenter";

export const metadata: Metadata = {
  title: "RifasGrau | RifasGrau no es la moto, eres tú",
  description: "Explora rifas, consulta tus tickets y sigue los resultados en RifasGrau.",
  applicationName: "RifasGrau"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>{children}<MusicToggle /><HelpCenter /></body></html>;
}