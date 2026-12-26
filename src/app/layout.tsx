import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "MediPack — Never Miss Your Medicines Again",
    template: "%s · MediPack",
  },
  description:
    "MediPack organizes prescribed medicines into labelled morning, afternoon and night packets. Verified pharmacy partners pack and deliver 30, 60 or 90-day plans to your home.",
};

export const viewport: Viewport = {
  themeColor: "#0b2545",
  width: "device-width",
  initialScale: 1,
};

const a11yBootstrap = `try{
  var t=localStorage.getItem('mp_text')||'standard';
  document.documentElement.dataset.text=t;
  if(localStorage.getItem('mp_contrast')==='true') document.documentElement.dataset.contrast='true';
  if(localStorage.getItem('mp_motion')==='reduced') document.documentElement.dataset.motion='reduced';
}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full scroll-smooth">
      <head>
        <script dangerouslySetInnerHTML={{ __html: a11yBootstrap }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
