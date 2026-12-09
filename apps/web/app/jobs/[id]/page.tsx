import { createClient } from '@/lib/supabase/server';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import JobDetailActions from '@/components/jobs/JobDetailActions';

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ matchId?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const supabase = await createClient();
  const { id } = await params;
  const { data: job } = await supabase.from('jobs').select('title, company').eq('id', id).single();
  return { title: job ? `${job.title} at ${job.company}` : 'Job Detail' };
}

export default async function JobDetailPage({ params, searchParams }: Props) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { id } = await params;
  const { matchId } = await searchParams;

  const [{ data: job }, { data: match }] = await Promise.all([
    supabase.from('jobs').select('*').eq('id', id).single(),
    matchId
      ? supabase.from('job_matches')
          .select('id, match_score, stage, match_reasons, tailored_resume_url, cover_letter_url, notes, is_starred')
          .eq('id', matchId)
          .eq('user_id', user.id)
          .single()
      : supabase.from('job_matches')
          .select('id, match_score, stage, match_reasons, tailored_resume_url, cover_letter_url, notes, is_starred')
          .eq('job_id', id)
          .eq('user_id', user.id)
          .single(),
  ]);

  if (!job) notFound();

  const salary = job.salary_min
    ? `$${(job.salary_min / 1000).toFixed(0)}k${job.salary_max ? `–$${(job.salary_max / 1000).toFixed(0)}k` : '+'}`
    : null;

  const scoreColor = match?.match_score
    ? match.match_score >= 85 ? '#10b981' : match.match_score >= 70 ? '#6366f1' : '#f59e0b'
    : '#64748b';

  const reasons = match?.match_reasons as {
    strengths?: string[];
    gaps?: string[];
    skills_matched?: string[];
    skills_missing?: string[];
    recommendation?: string;
  } | null;

  return (
    <div className="animate-fade-in space-y-6 max-w-5xl">
      {/* Back */}
      <Link href="/jobs" className="btn-ghost text-sm -ml-2">
        ← Back to Jobs
      </Link>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Main content */}
        <div className="lg:col-span-2 space-y-5">
          {/* Job header */}
          <div className="card">
            <div className="flex items-start gap-4">
              {job.company_logo ? (
                <img src={job.company_logo} alt={job.company} className="w-14 h-14 rounded-xl object-contain bg-slate-800 flex-shrink-0" />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-indigo-700/40 to-violet-700/40 flex items-center justify-center text-xl font-black text-indigo-300 flex-shrink-0">
                  {job.company[0]?.toUpperCase()}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h1 className="text-xl font-extrabold text-slate-50 mb-1">{job.title}</h1>
                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
                  <span className="font-semibold text-slate-200">{job.company}</span>
                  <span>·</span>
                  <span>{job.remote ? '🏠 Remote' : `📍 ${job.location ?? 'Unknown'}`}</span>
                  {salary && <><span>·</span><span>💰 {salary}</span></>}
                  <span>·</span>
                  <span className="capitalize">{job.job_type}</span>
                </div>
              </div>
            </div>

            {/* Skills */}
            {job.skills_wanted?.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-slate-800">
                {(job.skills_wanted as string[]).map((skill) => (
                  <span key={skill} className={
                    reasons?.skills_matched?.includes(skill) ? 'skill-chip-matched' : 'skill-chip'
                  }>
                    {reasons?.skills_matched?.includes(skill) ? '✓ ' : ''}{skill}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Job description */}
          <div className="card">
            <h2 className="text-base font-bold text-slate-100 mb-4">Job Description</h2>
            <div className="prose prose-sm prose-invert max-w-none text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">
              {job.description || 'No description available.'}
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Match score */}
          {match && (
            <div className="card text-center">
              <p className="label mb-3">AI Match Score</p>
              <div
                className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-black text-white mx-auto mb-3"
                style={{ background: `conic-gradient(${scoreColor} ${match.match_score * 3.6}deg, #1e293b 0deg)` }}
              >
                <div className="w-14 h-14 rounded-full bg-slate-900 flex items-center justify-center text-lg font-extrabold">
                  {match.match_score}
                </div>
              </div>
              <p className="text-xs text-slate-400">
                {match.match_score >= 85 ? '🌟 Exceptional fit' :
                 match.match_score >= 70 ? '✅ Strong match' :
                 match.match_score >= 50 ? '⚠️ Moderate match' : '❌ Poor match'}
              </p>
            </div>
          )}

          {/* Match analysis */}
          {reasons && (
            <div className="card space-y-4">
              <h3 className="text-sm font-bold text-slate-200">Match Analysis</h3>

              {reasons.recommendation && (
                <div className="bg-indigo-950/40 border border-indigo-900/50 rounded-xl p-3">
                  <p className="text-xs text-indigo-300 leading-relaxed">{reasons.recommendation}</p>
                </div>
              )}

              {reasons.strengths?.length ? (
                <div>
                  <p className="label mb-2">✅ Strengths</p>
                  <ul className="space-y-1">
                    {reasons.strengths.map((s, i) => (
                      <li key={i} className="text-xs text-slate-300 flex gap-2">
                        <span className="text-emerald-500 flex-shrink-0">•</span> {s}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {reasons.gaps?.length ? (
                <div>
                  <p className="label mb-2">⚠️ Gaps</p>
                  <ul className="space-y-1">
                    {reasons.gaps.map((g, i) => (
                      <li key={i} className="text-xs text-slate-400 flex gap-2">
                        <span className="text-amber-500 flex-shrink-0">•</span> {g}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}

          {/* Actions */}
          {match && (
            <JobDetailActions
              matchId={match.id}
              jobId={job.id}
              currentStage={match.stage}
              applyUrl={job.apply_url ?? job.source_url}
              tailoredResumeUrl={match.tailored_resume_url}
              coverLetterUrl={match.cover_letter_url}
            />
          )}

          {/* Source link */}
          <a
            href={job.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary w-full justify-center"
            id="view-original-btn"
          >
            View Original Posting ↗
          </a>
        </div>
      </div>
    </div>
  );
}
