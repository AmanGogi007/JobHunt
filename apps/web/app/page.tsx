import Link from 'next/link';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#020817] text-slate-100 relative overflow-hidden">
      {/* Background effects */}
      <div className="absolute inset-0 dot-grid opacity-30 pointer-events-none" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-violet-600/8 rounded-full blur-[100px] pointer-events-none" />

      {/* Nav */}
      <nav className="relative z-10 max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-lg shadow-lg shadow-indigo-900/40">
            🎯
          </div>
          <span className="font-extrabold text-lg tracking-tight">
            Job<span className="gradient-text">Hunt</span> Agent
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/login" className="btn-ghost text-slate-300 hover:text-white">
            Sign in
          </Link>
          <Link href="/register" className="btn-primary">
            Get Started Free
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative z-10 max-w-5xl mx-auto px-6 pt-24 pb-32 text-center">
        {/* Badge */}
        <div className="inline-flex items-center gap-2 bg-indigo-950/60 border border-indigo-800/50 rounded-full px-4 py-1.5 text-sm font-medium text-indigo-300 mb-8 animate-fade-in">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          Powered by Gemini 1.5 + LangGraph
        </div>

        <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6 animate-fade-in delay-100">
          Your AI Agent That
          <br />
          <span className="gradient-text">Never Stops Hunting</span>
        </h1>

        <p className="text-xl text-slate-400 max-w-2xl mx-auto mb-10 leading-relaxed animate-fade-in delay-200">
          Automatically finds jobs matching your profile every 6 hours, scores them against your resume, 
          tailors your applications, and tracks everything — all on autopilot.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 animate-fade-in delay-300">
          <Link href="/register" className="btn-primary text-base px-8 py-3.5">
            Start Hunting for Free
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
            </svg>
          </Link>
          <Link href="/login" className="btn-secondary text-base px-8 py-3.5">
            View Demo
          </Link>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-6 max-w-lg mx-auto mt-16 animate-fade-in delay-400">
          {[
            { value: '500+', label: 'Jobs Scanned Daily' },
            { value: '6h', label: 'Auto-refresh Cycle' },
            { value: '100%', label: 'Free Tier Hosted' },
          ].map((stat) => (
            <div key={stat.label} className="text-center">
              <div className="text-3xl font-extrabold gradient-text mb-1">{stat.value}</div>
              <div className="text-xs text-slate-500 font-medium">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Cards */}
      <section className="relative z-10 max-w-6xl mx-auto px-6 pb-24">
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((feature, i) => (
            <div
              key={feature.title}
              className="card animate-fade-in group"
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600/20 to-violet-600/20 border border-indigo-800/30 flex items-center justify-center text-2xl mb-4 group-hover:scale-110 transition-transform duration-200">
                {feature.icon}
              </div>
              <h3 className="text-base font-bold text-slate-100 mb-2">{feature.title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="relative z-10 max-w-4xl mx-auto px-6 pb-32">
        <h2 className="text-3xl font-extrabold text-center mb-3 tracking-tight">How It Works</h2>
        <p className="text-slate-400 text-center mb-12">Upload once. Sit back. Get hired.</p>

        <div className="space-y-4">
          {STEPS.map((step, i) => (
            <div key={step.title} className="flex items-start gap-5 card animate-fade-in" style={{ animationDelay: `${i * 100}ms` }}>
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-sm font-extrabold text-white shadow-lg shadow-indigo-900/40">
                {i + 1}
              </div>
              <div>
                <h3 className="font-bold text-slate-100 mb-1">{step.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{step.description}</p>
              </div>
              <div className="ml-auto text-2xl flex-shrink-0 opacity-60 group-hover:opacity-100">{step.icon}</div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="relative z-10 max-w-3xl mx-auto px-6 pb-24 text-center">
        <div className="card gradient-border p-10">
          <h2 className="text-3xl font-extrabold mb-3 tracking-tight">
            Ready to automate your job search?
          </h2>
          <p className="text-slate-400 mb-8">
            Free forever. No credit card required. Powered by open-source AI.
          </p>
          <Link href="/register" className="btn-primary text-base px-10 py-4">
            Launch Your Agent →
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-slate-900 py-8 text-center text-sm text-slate-600">
        <p>Built with Next.js · Supabase · LangGraph · Gemini 1.5 · GitHub Actions</p>
      </footer>
    </div>
  );
}

const FEATURES = [
  {
    icon: '🔍',
    title: 'Autonomous Job Discovery',
    description: 'Scans Adzuna, RemoteOK, and more every 6 hours via GitHub Actions — finding fresh opportunities while you sleep.',
  },
  {
    icon: '🎯',
    title: 'AI Match Scoring',
    description: 'Gemini 1.5 Flash scores each job against your resume using semantic understanding + keyword analysis. See exactly why you fit.',
  },
  {
    icon: '✍️',
    title: 'Resume Tailoring',
    description: 'One click generates a version of your resume optimized for a specific role, using Gemini Pro quality writing.',
  },
  {
    icon: '📝',
    title: 'Cover Letter Generation',
    description: 'Personalized, compelling cover letters generated in seconds, tuned to the company culture and role requirements.',
  },
  {
    icon: '📋',
    title: 'Kanban Application Tracker',
    description: 'Drag-and-drop Kanban board to track every application from "New Match" through "Offer" or "Rejected".',
  },
  {
    icon: '🔔',
    title: 'Smart Notifications',
    description: 'Instant email alerts when high-match jobs appear (≥70% score), with match reasoning in a beautiful digest.',
  },
];

const STEPS = [
  {
    icon: '📤',
    title: 'Upload Your Resume',
    description: 'Drop your PDF resume and set your target roles, locations, and salary preferences.',
  },
  {
    icon: '⚙️',
    title: 'Agent Runs Automatically',
    description: 'GitHub Actions triggers the LangGraph pipeline every 6 hours — fetching and scoring jobs while you sleep.',
  },
  {
    icon: '📩',
    title: 'Receive High-Match Alerts',
    description: 'Get an email digest of your best matches with match scores and reasons, direct links to tailor and apply.',
  },
  {
    icon: '🚀',
    title: 'Apply with AI-Tailored Materials',
    description: 'Click "Tailor & Apply" to generate a customized resume + cover letter, then apply directly.',
  },
];
