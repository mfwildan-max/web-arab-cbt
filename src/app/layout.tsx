import type { Metadata, Viewport } from "next";
import { Amiri, Plus_Jakarta_Sans } from "next/font/google";
import AppShell from "@/components/AppShell";
import { StudentProfileProvider } from "@/components/StudentProfileProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const amiri = Amiri({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-amiri",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Nurul Islam Arabic Learning & CBT | Nurul Islam Tengaran",
  description:
    "Platform pembelajaran Bahasa Arab modern dan Computer-Based Test (CBT) 4 Maharah untuk santri Pesantren Nurul Islam Tengaran.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const instant = false;

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('alquds-theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = saved === 'dark' || (!saved && prefersDark);
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${amiri.variable} h-full antialiased overflow-x-hidden`}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full bg-[#F8FAFC] text-[#0F172A] dark:bg-[#09090B] dark:text-[#FAFAFA] font-sans overflow-x-hidden transition-colors duration-200">
        <ThemeProvider>
          <StudentProfileProvider>
            <AppShell>{children}</AppShell>
          </StudentProfileProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
