'use client';

import { useState } from 'react';

interface Props {
  matchId: string;
  jobId: string;
  currentStage: string;
  applyUrl: string;
  tailoredResumeUrl?: string;
  coverLetterUrl?: string;
}

const STAGES = ['new', 'saved', 'applied', 'interview', 'offer', 'rejected'] as const;

export default function JobDetailActions({
  matchId, jobId, currentStage, applyUrl,
  tailoredResumeUrl, coverLetterUrl,
}: Props) {
  const [stage, setStage] = useState(currentStage);
  const [tailoringLoading, setTailoringLoading] = useState(false);
  const [tailoredUrl, setTailoredUrl] = useState(tailoredResumeUrl ?? '');
  const [clUrl, setCLUrl] = useState(coverLetterUrl ?? '');
  const [error, setError] = useState('');

  async function updateStage(newStage: string) {
    setStage(newStage);
    await fetch(`/api/matches/${matchId}/stage`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: newStage }),
    });
  }

  async function tailorAndGenerate() {
    setTailoringLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/resume/tailor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matchId, jobId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to generate materials');
      }
      const data = await res.json();
      setTailoredUrl(data.tailoredResumeUrl);
      setCLUrl(data.coverLetterUrl);
    } catch (err) {
      // Show a user-friendly message — never expose raw error internals
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setTailoringLoading(false);
    }
  }

  return (
    <div className="card space-y-4">
      <h3 className="text-sm font-bold text-slate-200">Actions</h3>

      {/* Stage selector */}
      <div>
        <p className="label mb-2">Kanban Stage</p>
        <div className="grid grid-cols-3 gap-1.5">
          {STAGES.map(s => (
            <button
              key={s}
              onClick={() => updateStage(s)}
              className={`text-xs px-2 py-1.5 rounded-lg border font-medium transition-all capitalize
                ${stage === s
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-indigo-600'
                }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* AI Materials */}
      <div>
        <p className="label mb-2">AI Application Materials</p>
        {!tailoredUrl ? (
          <button
            onClick={tailorAndGenerate}
            disabled={tailoringLoading}
            className="btn-primary w-full justify-center text-sm"
            id="tailor-resume-btn"
          >
            {tailoringLoading ? (
              <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : '✍️'}
            {tailoringLoading ? 'Tailoring with Gemini Pro...' : 'Tailor Resume + Cover Letter'}
          </button>
        ) : (
          <div className="space-y-2">
            <a
              href={tailoredUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary w-full justify-center text-sm"
              id="download-resume-btn"
            >
              📄 Download Tailored Resume
            </a>
            {clUrl && (
              <a
                href={clUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary w-full justify-center text-sm"
                id="download-cl-btn"
              >
                📝 Download Cover Letter
              </a>
            )}
            <button
              onClick={tailorAndGenerate}
              disabled={tailoringLoading}
              className="btn-ghost w-full justify-center text-xs text-slate-500"
            >
              ↺ Regenerate
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="bg-rose-950/50 border border-rose-800/50 rounded-xl px-3 py-2 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {/* Apply button */}
      <a
        href={applyUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => { if (stage === 'new' || stage === 'saved') updateStage('applied'); }}
        className="btn-primary w-full justify-center"
        id="apply-now-btn"
      >
        🚀 Apply Now
      </a>
    </div>
  );
}
