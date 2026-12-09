import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import AppShell from '@/components/AppShell';
import { redirect } from 'next/navigation';
import Link from 'next/link';


export const metadata: Metadata = { title: 'Dashboard' };

async function getStats(userId: string) {
  const supabase = await createClient();

  const [
    { count: totalJobs },
    { count: newMatches },
    { count: applied },
    { count: interviews },
    { data: agentRun },
    { data: recentMatches },
  ] = await Promise.all([
    supabase.from('job_matches').select('*', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('job_matches').select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('stage', 'new'),
    supabase.from('job_matches').select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('stage', 'applied'),
    supabase.from('job_matches').select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('stage', 'interview'),
    supabase.from('agent_runs')
      .select('status, completed_at, jobs_found, jobs_matched, duration_ms')
      .order('started_at', { ascending: false })
      .limit(1)
      .single(),
    supabase.from('job_matches')
      .select(`
        id, match_score, stage, created_at,
        jobs (id, title, company, location, remote, source_url)
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(8),
  ]);

  return {
    totalJobs,
    newMatches,
    applied,
    interviews,
    agentRun,
    recentMatches: (recentMatches ?? []).map((m: any) => ({
      id: m.id,
      match_score: m.match_score,
      stage: m.stage,
      created_at: m.created_at,
      jobs: Array.isArray(m.jobs) ? m.jobs[0] : (m.jobs ?? null),
    })),
  };
}


export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).single();
  const stats = await getStats(user.id);

  const firstName = profile?.full_name?.split(' ')[0] ?? 'there';

  const STAT_CARDS = [
    { label: 'Total Matches', value: stats.totalJobs ?? 0, icon: '🎯', color: 'from-indigo-600/20 to-indigo-600/5', border: 'border-indigo-800/30' },
    { label: 'New Matches', value: stats.newMatches ?? 0, icon: '✨', color: 'from-violet-600/20 to-violet-600/5', border: 'border-violet-800/30', badge: true },
    { label: 'Applied', value: stats.applied ?? 0, icon: '📤', color: 'from-blue-600/20 to-blue-600/5', border: 'border-blue-800/30' },
    { label: 'Interviews', value: stats.interviews ?? 0, icon: '🗓️', color: 'from-amber-600/20 to-amber-600/5', border: 'border-amber-800/30' },
  ];

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="page-heading mb-1">Good morning, {firstName} 👋</h1>
        <p className="text-slate-400 text-sm">Here&apos;s what your AI agent found for you</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {STAT_CARDS.map((card, i) => (
          <div
            key={card.label}
            className={`card bg-gradient-to-br ${card.color} border ${card.border} animate-fade-in`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className="flex items-start justify-between mb-3">
              <span className="text-2xl">{card.icon}</span>
              {card.badge && (stats.newMatches ?? 0) > 0 && (
                <span className="text-xs bg-violet-600 text-white font-bold px-2 py-0.5 rounded-full">NEW</span>
              )}
            </div>
            <div className="text-3xl font-extrabold text-slate-50 mb-1">{card.value}</div>
            <div className="text-xs text-slate-500 font-medium">{card.label}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Recent Matches */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="section-heading text-lg">Recent Matches</h2>
            <Link href="/jobs" className="text-indigo-400 hover:text-indigo-300 text-sm font-medium transition-colors">View all →</Link>

          </div>

          {stats.recentMatches && stats.recentMatches.length > 0 ? (
            <div className="space-y-3">
              {stats.recentMatches.map((match: {
                id: string;
                match_score: number;
                stage: string;
                jobs: { id: string; title: string; company: string; location?: string; remote: boolean; source_url: string } | null;
              }, i) => {
                if (!match.jobs) return null;
                const scoreColor = match.match_score >= 85 ? '#10b981' : match.match_score >= 70 ? '#6366f1' : '#f59e0b';
                return (
                  <div key={match.id} className="card-hover animate-fade-in flex items-center gap-4" style={{ animationDelay: `${i * 50}ms` }}>
                    <div className="score-badge flex-shrink-0 text-white text-sm font-bold" style={{ background: scoreColor }}>
                      {match.match_score}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-slate-100 text-sm truncate">{match.jobs.title}</h3>
                      <p className="text-xs text-slate-400">{match.jobs.company} · {match.jobs.remote ? 'Remote' : (match.jobs.location ?? 'Unknown')}</p>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full font-medium flex-shrink-0 stage-${match.stage}`}>
                      {match.stage}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="card text-center py-12">
              <div className="text-4xl mb-3">🤖</div>
              <p className="text-slate-400 font-medium mb-1">Agent hasn&apos;t run yet</p>
              <p className="text-sm text-slate-500 mb-4">It runs automatically every 6 hours via GitHub Actions, or trigger it manually</p>
              <a href="/api/agent/run" className="btn-primary inline-flex text-sm">
                ⚡ Run Agent Now
              </a>
            </div>
          )}
        </div>

        {/* Agent Status Panel */}
        <div className="space-y-4">
          <h2 className="section-heading text-lg">Agent Status</h2>

          <div className="card space-y-4">
            {stats.agentRun ? (
              <>
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                    stats.agentRun.status === 'success' ? 'bg-emerald-400' :
                    stats.agentRun.status === 'running' ? 'bg-amber-400 animate-pulse' :
                    'bg-rose-400'
                  }`} />
                  <span className="text-sm font-semibold text-slate-200 capitalize">{stats.agentRun.status}</span>
                  <span className="text-xs text-slate-500 ml-auto">
                    {stats.agentRun.completed_at
                      ? new Date(stats.agentRun.completed_at).toLocaleDateString()
                      : 'Running...'}
                  </span>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Jobs found</span>
                    <span className="text-slate-200 font-medium">{stats.agentRun.jobs_found}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Matches made</span>
                    <span className="text-slate-200 font-medium">{stats.agentRun.jobs_matched}</span>
                  </div>
                  {stats.agentRun.duration_ms && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Duration</span>
                      <span className="text-slate-200 font-medium">{(stats.agentRun.duration_ms / 1000).toFixed(1)}s</span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="text-center py-4">
                <div className="text-3xl mb-2">⏳</div>
                <p className="text-sm text-slate-400">No runs yet</p>
              </div>
            )}

            <div className="pt-2 border-t border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-3">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Scheduled: every 6 hours (UTC 0, 6, 12, 18)</span>
              </div>
              <a href="/api/agent/run" className="btn-secondary w-full justify-center text-sm">
                ⚡ Trigger Manually
              </a>
            </div>
          </div>

          {/* Quick stats */}
          <div className="card">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Pipeline</h3>
            <div className="space-y-2">
              {[
                { label: 'Job Finder', status: 'Adzuna + RemoteOK', icon: '🔍' },
                { label: 'AI Matcher', status: 'Gemini 1.5 Flash', icon: '🎯' },
                { label: 'Notifications', status: 'Resend Email', icon: '📧' },
              ].map(item => (
                <div key={item.label} className="flex items-center gap-3 py-1.5">
                  <span className="text-sm w-5">{item.icon}</span>
                  <div className="flex-1">
                    <div className="text-xs font-medium text-slate-300">{item.label}</div>
                    <div className="text-xs text-slate-500">{item.status}</div>
                  </div>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
