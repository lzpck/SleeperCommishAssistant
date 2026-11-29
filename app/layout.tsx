import type { Metadata } from "next";
import { Fira_Code, Fira_Sans } from "next/font/google";
import OverviewProvider from "./components/OverviewProvider";
import Sidebar from "./components/Sidebar";
import "./globals.css";

const firaSans = Fira_Sans({
  variable: "--font-fira-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  // Without a generic family the stack can resolve to the browser default serif where web fonts aren't available (native select popups).
  fallback: ["system-ui", "sans-serif"],
});

const firaCode = Fira_Code({
  variable: "--font-fira-code",
  subsets: ["latin"],
  fallback: ["ui-monospace", "monospace"],
});

export const metadata: Metadata = {
  title: "Commish Assistant",
  description: "Vigia de participação para suas ligas do Sleeper.",
};

// Runs before paint: saved choice, else the OS preference (dark when unknown), to avoid a theme flash.
const THEME_INIT = `try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      data-theme="dark"
      suppressHydrationWarning
      className={`${firaSans.variable} ${firaCode.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body className="min-h-full font-sans">
        <OverviewProvider>
          <Sidebar />
          <main className="pb-24 lg:pb-0 lg:pl-64">
            <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">{children}</div>
          </main>
        </OverviewProvider>
      </body>
    </html>
  );
}
