import { createClient } from '@/lib/supabase/server';
import AppShell from '@/components/AppShell';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Job Explorer' };

const STAGE_COLORS: Record<string, string> = {
  new: 'stage-new',
  saved: 'stage-saved',
  applied: 'stage-applied',
  interview: 'stage-interview',
  offer: 'stage-offer',
  rejected: 'stage-rejected',
};

interface JobMatch {
  id: string;
  match_score: number;
  stage: string;
  is_starred: boolean;
  created_at: string;
  jobs: {
    id: string;
    title: string;
    company: string;
    company_logo?: string;
    location?: string;
    remote: boolean;
    job_type: string;
    salary_min?: number;
    salary_max?: number;
    skills_wanted: string[];
    source: string;
    source_url: string;
    posted_at?: string;
  };
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string; score?: string; q?: string }>;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const params = await searchParams;
  const stageFilter = params.stage ?? 'all';
  const minScore = parseInt(params.score ?? '0');
  const query = params.q ?? '';

  let dbQuery = supabase
    .from('job_matches')
    .select(`
      id, match_score, stage, is_starred, created_at,
      jobs (
        id, title, company, company_logo, location, remote, job_type,
        salary_min, salary_max, skills_wanted, source, source_url, posted_at
      )
    `)
    .eq('user_id', user.id)
    .order('match_score', { ascending: false });

  if (stageFilter !== 'all') dbQuery = dbQuery.eq('stage', stageFilter);
  if (minScore > 0) dbQuery = dbQuery.gte('match_score', minScore);

  const { data: matches } = await dbQuery.limit(50);

  const formattedMatches = (matches ?? []).map((m: any) => ({
    id: m.id,
    match_score: m.match_score,
    stage: m.stage,
    is_starred: m.is_starred,
    created_at: m.created_at,
    jobs: Array.isArray(m.jobs) ? m.jobs[0] : (m.jobs ?? null),
  }));

  const filtered = (formattedMatches as any[]).filter((m: JobMatch) => {

    if (!m.jobs) return false;
    if (!query) return true;
    const q = query.toLowerCase();
    return m.jobs.title.toLowerCase().includes(q) ||
      m.jobs.company.toLowerCase().includes(q) ||
      (m.jobs.skills_wanted ?? []).some((s: string) => s.toLowerCase().includes(q));
  }) as JobMatch[];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-heading">Job Explorer</h1>
          <p className="text-slate-400 text-sm mt-1">{filtered.length} matches · sorted by AI score</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        {/* Search */}
        <form className="flex-1 min-w-48 max-w-xs">
          <input
            name="q"
            defaultValue={query}
            className="input py-2 text-sm"
            placeholder="Search jobs, companies, skills..."
            id="jobs-search"
          />
        </form>

        {/* Stage filter */}
        <div className="flex gap-2 flex-wrap">
          {['all', 'new', 'saved', 'applied', 'interview', 'offer', 'rejected'].map(stage => (
            <Link
              key={stage}
              href={`/jobs?stage=${stage}${query ? `&q=${query}` : ''}`}
              className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-all duration-150 capitalize
                ${stageFilter === stage
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-indigo-600'
                }`}
            >
              {stage === 'all' ? '✨ All' : stage}
            </Link>
          ))}
        </div>

        {/* Score filter */}
        <div className="flex gap-2">
          {[0, 70, 80, 90].map(score => (
            <Link
              key={score}
              href={`/jobs?score=${score}${stageFilter !== 'all' ? `&stage=${stageFilter}` : ''}${query ? `&q=${query}` : ''}`}
              className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-all duration-150
                ${minScore === score
                  ? 'bg-emerald-700 border-emerald-600 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-emerald-600'
                }`}
            >
              {score === 0 ? 'All Scores' : `${score}%+`}
            </Link>
          ))}
        </div>
      </div>

      {/* Job Grid */}
      {filtered.length > 0 ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((match, i) => {
            if (!match.jobs) return null;
            const j = match.jobs;
            const scoreColor = match.match_score >= 85 ? '#10b981' :
              match.match_score >= 70 ? '#6366f1' : '#f59e0b';
            const salary = j.salary_min
              ? `$${(j.salary_min / 1000).toFixed(0)}k${j.salary_max ? `–$${(j.salary_max / 1000).toFixed(0)}k` : '+'}`
              : null;

            return (
              <Link
                key={match.id}
                href={`/jobs/${j.id}?matchId=${match.id}`}
                className="card-hover group animate-fade-in block"
                style={{ animationDelay: `${i * 40}ms` }}
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {j.company_logo ? (
                      <img src={j.company_logo} alt={j.company} className="w-9 h-9 rounded-lg object-contain bg-slate-800 flex-shrink-0" />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-700/40 to-violet-700/40 flex items-center justify-center text-sm font-bold text-indigo-300 flex-shrink-0">
                        {j.company[0]?.toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-100 text-sm leading-tight truncate group-hover:text-indigo-300 transition-colors">
                        {j.title}
                      </h3>
                      <p className="text-xs text-slate-400 truncate">{j.company}</p>
                    </div>
                  </div>

                  {/* Score ring */}
                  <div
                    className="score-badge text-white text-xs flex-shrink-0"
                    style={{ background: scoreColor, width: 40, height: 40, fontSize: '0.75rem' }}
                  >
                    {match.match_score}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500 mb-3">
                  <span>{j.remote ? '🏠 Remote' : `📍 ${j.location ?? 'Unknown'}`}</span>
                  {salary && <><span>·</span><span>💰 {salary}</span></>}
                  <span>·</span><span className="capitalize">{j.job_type}</span>
                </div>

                {/* Skills */}
                {j.skills_wanted?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {j.skills_wanted.slice(0, 4).map((skill: string) => (
                      <span key={skill} className="skill-chip">{skill}</span>
                    ))}
                    {j.skills_wanted.length > 4 && (
                      <span className="skill-chip text-slate-500">+{j.skills_wanted.length - 4}</span>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STAGE_COLORS[match.stage] ?? 'stage-new'}`}>
                    {match.stage}
                  </span>
                  <span className="text-xs text-slate-600">
                    {j.posted_at ? new Date(j.posted_at).toLocaleDateString() : j.source}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="card text-center py-16">
          <div className="text-5xl mb-4">🔍</div>
          <h3 className="text-lg font-bold text-slate-200 mb-2">No jobs found</h3>
          <p className="text-slate-400 text-sm max-w-sm mx-auto">
            {query ? `No matches for "${query}"` : 'Your agent hasn\'t found matches yet. Trigger a run to start.'}
          </p>
        </div>
      )}
    </div>
  );
}
