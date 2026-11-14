import "./globals.css";

export const metadata = {
  title: "UpMind - Điểm danh & Quản lý",
  description: "Hệ thống điểm danh và quản lý học phí UpMind",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#2B465C",
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="UpMind" />
      </head>
      <body className="font-sans min-h-screen">{children}</body>
    </html>
  );
}
