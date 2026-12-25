import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Montserrat, Overpass_Mono } from "next/font/google";
import "./globals.css";

// Thân bài: Be Vietnam Pro được thiết kế cho tiếng Việt — dấu không chồng nhau
// ở cỡ 12–14px. Jost (geometric display) trước đây dùng cho toàn bộ body text
// khiến chữ có dấu khó đọc, và tệ hơn: Tailwind trỏ tới tên font 'Jost' chứ không
// phải biến của next/font nên 3 file woff2 tải về không hề được dùng.
const bodyFont = Be_Vietnam_Pro({
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

// Chỉ dùng cho h1/h2/h3 và .font-display. Phải có bộ "vietnamese": Jost thiếu bộ này
// nên các chữ như ữ, ả, ớ rơi về font hệ thống, to nhỏ lẫn lộn trong cùng một từ.
const displayFont = Montserrat({
  subsets: ["latin", "latin-ext", "vietnamese"],
  variable: "--font-display",
  display: "swap",
});

const monoFont = Overpass_Mono({
  subsets: ["latin", "latin-ext"],
  variable: "--font-mono",
  display: "swap",
});
import { ThemeProvider } from '@/components/theme-provider'
import { OnlineSessionTracker } from '@/components/auth/OnlineSessionTracker'
import { AuthProvider } from '@/components/auth/AuthProvider'
import { MonetizationProvider } from '@/components/monetization/MonetizationProvider'
import { AppChrome } from '@/components/AppChrome'
import { SiteTheme } from '@/components/appearance/SiteTheme'
import { getNavigationData } from '@/lib/navigation-data'

export const metadata: Metadata = {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
    title: "CineMind - Cinema meets Mind",
    description: "Khám phá bộ phim hoàn hảo dựa trên tâm trạng của bạn. Nơi Cinema meets Mind.",
    keywords: "phim, movie, cinema, entertainment, AI recommendation, mood-based",
    authors: [{ name: "CineMind Team" }],
    icons: {
        icon: '/favicon.ico',
    },
    openGraph: {
        title: "CineMind - Cinema meets Mind",
        description: "Khám phá bộ phim hoàn hảo dựa trên tâm trạng của bạn",
        type: "website",
        locale: "vi_VN",
    },
    twitter: {
        card: "summary_large_image",
        title: "CineMind - Cinema meets Mind",
        description: "Khám phá bộ phim hoàn hảo dựa trên tâm trạng của bạn",
    },
};

const PAINT_THEME = `try{var t=localStorage.getItem('cinemind:site-theme');if(/^(classic|midnight|neon|galaxy|retro)$/.test(t))document.documentElement.dataset.theme=t}catch(e){}`

export const viewport: Viewport = {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
};

export default async function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    const navigation = await getNavigationData()
    return (
        <html lang="vi" suppressHydrationWarning className="dark">
            {/* Before the first paint, or members with their own colours would see the default ones flash. Looks only: SiteTheme checks the plan. */}
            <head><script dangerouslySetInnerHTML={{ __html: PAINT_THEME }} /></head>
            <body
                className={`antialiased ${bodyFont.variable} ${displayFont.variable} ${monoFont.variable} font-sans min-h-screen bg-bg flex flex-col`}
            >
                <AuthProvider><OnlineSessionTracker /><MonetizationProvider><ThemeProvider
                    attribute="class"
                    defaultTheme="dark"
                    enableSystem={false}
                    disableTransitionOnChange
                    forcedTheme="dark"
                >
                    <SiteTheme />
                    <AppChrome genres={navigation.genres} countries={navigation.countries}>{children}</AppChrome>
                </ThemeProvider></MonetizationProvider></AuthProvider>
            </body>
        </html>
    );
}
