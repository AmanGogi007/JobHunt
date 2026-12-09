import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'AI Job Hunt Agent',
    template: '%s | AI Job Hunt Agent',
  },
  description: 'Your autonomous AI-powered job hunting companion. Find matches, tailor resumes, and track applications — all on autopilot.',
  keywords: ['job hunting', 'AI', 'resume', 'job search', 'career', 'LangGraph', 'Gemini'],
  authors: [{ name: 'AI Job Hunt Agent' }],
  openGraph: {
    type: 'website',
    title: 'AI Job Hunt Agent',
    description: 'Autonomous AI job hunting with resume tailoring, smart matching, and application tracking.',
    siteName: 'AI Job Hunt Agent',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AI Job Hunt Agent',
    description: 'Your autonomous AI-powered job hunting companion.',
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
