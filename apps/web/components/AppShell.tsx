'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useState } from 'react';

const NAV_ITEMS = [
  { href: '/dashboard',     label: 'Dashboard',    icon: '📊' },
  { href: '/jobs',          label: 'Job Explorer',  icon: '🔍' },
  { href: '/applications',  label: 'Applications',  icon: '📋' },
  { href: '/resume',        label: 'Resume Center', icon: '📄' },
  { href: '/settings',      label: 'Settings',      icon: '⚙️' },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [signingOut, setSigningOut] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="flex h-screen bg-[#020817] overflow-hidden">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-30 w-64 flex flex-col
        bg-[#0a1628] border-r border-slate-800/60
        transform transition-transform duration-300 ease-out
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Logo */}
        <div className="px-5 py-5 border-b border-slate-800/60">
          <Link href="/dashboard" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-lg shadow-lg shadow-indigo-900/30 group-hover:scale-105 transition-transform">
              🎯
            </div>
            <div>
              <div className="font-extrabold text-sm leading-tight">
                Job<span className="gradient-text">Hunt</span>
              </div>
              <div className="text-xs text-slate-500 font-medium">AI Agent</div>
            </div>
          </Link>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(item => {
            const active = pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                id={`nav-${item.label.toLowerCase().replace(' ', '-')}`}
                className={`nav-item group ${active ? 'active' : ''}`}

                onClick={() => setSidebarOpen(false)}
              >
                <span className="text-base w-6 text-center flex-shrink-0">{item.icon}</span>
                <span>{item.label}</span>
                {active && (
                  <span className="ml-auto w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Agent Status */}
        <div className="px-3 py-3 border-t border-slate-800/60">
          <div className="bg-slate-900/60 rounded-xl p-3 mb-2">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-semibold text-slate-300">Agent Active</span>
            </div>
            <p className="text-xs text-slate-500">Next run in ~4h via GitHub Actions</p>
          </div>

          {/* Sign out */}
          <button
            onClick={handleSignOut}
            disabled={signingOut}
            className="btn-ghost w-full justify-start text-slate-500 hover:text-slate-300 text-xs"
            id="sign-out-btn"
          >
            {signingOut ? (
              <span className="w-3 h-3 border border-slate-600 border-t-slate-400 rounded-full animate-spin" />
            ) : '↩'}
            Sign out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto min-w-0">
        {/* Mobile top bar */}
        <div className="lg:hidden flex items-center gap-3 px-4 py-3 border-b border-slate-800/60 bg-[#0a1628]">
          <button
            onClick={() => setSidebarOpen(true)}
            className="btn-ghost p-2"
            id="mobile-menu-btn"
            aria-label="Open navigation"
          >
            ☰
          </button>
          <span className="font-bold text-sm gradient-text">JobHunt Agent</span>
        </div>

        <div className="p-6 lg:p-8 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
