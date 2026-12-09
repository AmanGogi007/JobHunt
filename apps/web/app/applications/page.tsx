'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';
import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
} from '@dnd-kit/core';
import type { Metadata } from 'next';

const COLUMNS = [
  { id: 'new',       label: 'New Matches',  icon: '✨', color: 'border-slate-600' },
  { id: 'saved',     label: 'Saved',        icon: '🔖', color: 'border-indigo-700' },
  { id: 'applied',   label: 'Applied',      icon: '📤', color: 'border-blue-700' },
  { id: 'interview', label: 'Interview',    icon: '🗓️', color: 'border-amber-700' },
  { id: 'offer',     label: 'Offer',        icon: '🎉', color: 'border-emerald-700' },
  { id: 'rejected',  label: 'Rejected',     icon: '❌', color: 'border-rose-900' },
] as const;

type Stage = typeof COLUMNS[number]['id'];

interface Match {
  id: string;
  match_score: number;
  stage: Stage;
  jobs: {
    id: string;
    title: string;
    company: string;
    location?: string;
    remote: boolean;
  } | null;
}

function KanbanCard({ match, isDragging }: { match: Match; isDragging?: boolean }) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({ id: match.id });
  const style = transform
    ? { transform: `translate3d(${transform.x}px,${transform.y}px,0)`, opacity: isDragging ? 0.5 : 1 }
    : undefined;

  const scoreColor = match.match_score >= 85 ? '#10b981' : match.match_score >= 70 ? '#6366f1' : '#f59e0b';

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="bg-slate-900 border border-slate-800 rounded-xl p-3 cursor-grab active:cursor-grabbing hover:border-indigo-700/50 transition-all duration-150 group"
    >
      <div className="flex items-start gap-2 mb-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-slate-100 leading-tight truncate group-hover:text-indigo-300 transition-colors">
            {match.jobs?.title ?? 'Unknown Job'}
          </p>
          <p className="text-xs text-slate-500 truncate">{match.jobs?.company}</p>
        </div>
        <div
          className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-xs"
          style={{ background: scoreColor }}
        >
          {match.match_score}
        </div>
      </div>
      <p className="text-xs text-slate-600">
        {match.jobs?.remote ? '🏠 Remote' : `📍 ${match.jobs?.location ?? '?'}`}
      </p>
      <Link
        href={`/jobs/${match.jobs?.id}?matchId=${match.id}`}
        className="mt-2 text-xs text-indigo-500 hover:text-indigo-300 transition-colors block"
        onClick={e => e.stopPropagation()}
      >
        View details →
      </Link>
    </div>
  );
}

function KanbanColumn({
  column,
  matches,
}: {
  column: typeof COLUMNS[number];
  matches: Match[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <div className="flex-shrink-0 w-60">
      <div className={`mb-3 flex items-center gap-2 pb-3 border-b-2 ${column.color}`}>
        <span>{column.icon}</span>
        <span className="text-sm font-bold text-slate-200">{column.label}</span>
        <span className="ml-auto text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full font-medium">
          {matches.length}
        </span>
      </div>
      <div
        ref={setNodeRef}
        className={`space-y-2 min-h-[120px] rounded-xl p-2 transition-all duration-150 ${
          isOver ? 'bg-indigo-950/30 ring-1 ring-indigo-700/50' : ''
        }`}
      >
        {matches.map(match => (
          <KanbanCard key={match.id} match={match} />
        ))}
        {matches.length === 0 && (
          <div className="text-center text-xs text-slate-700 py-6">
            Drop here
          </div>
        )}
      </div>
    </div>
  );
}

export default function ApplicationsPage() {
  const supabase = createClient();
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data } = await supabase
        .from('job_matches')
        .select(`id, match_score, stage, jobs (id, title, company, location, remote)`)
        .eq('user_id', user.id)
        .order('match_score', { ascending: false })
        .limit(100);

      const formattedMatches: Match[] = (data ?? []).map((m: any) => ({
        id: m.id,
        match_score: m.match_score,
        stage: m.stage,
        jobs: Array.isArray(m.jobs) ? m.jobs[0] : (m.jobs ?? null),
      }));
      setMatches(formattedMatches);
      setLoading(false);

    }
    load();
  }, []);

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const newStage = over.id as Stage;
    const matchId = active.id as string;

    // Optimistic update
    setMatches(prev => prev.map(m => m.id === matchId ? { ...m, stage: newStage } : m));

    // Persist to DB
    await fetch(`/api/matches/${matchId}/stage`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: newStage }),
    });

    setActiveId(null);
  }

  const matchByStage = (stage: Stage) => matches.filter(m => m.stage === stage);
  const activeMatch = activeId ? matches.find(m => m.id === activeId) : null;

  if (loading) {
    return (
      <div className="animate-fade-in">
        <div className="flex gap-4 overflow-x-auto pb-4">
          {COLUMNS.map(col => (
            <div key={col.id} className="flex-shrink-0 w-60">
              <div className="shimmer h-6 rounded mb-3 w-3/4" />
              {[1,2,3].map(i => (
                <div key={i} className="shimmer h-20 rounded-xl mb-2" />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-6">
      <div>
        <h1 className="page-heading">Applications</h1>
        <p className="text-slate-400 text-sm mt-1">Drag cards to update your application status</p>
      </div>

      <DndContext
        sensors={sensors}
        onDragStart={(event: any) => setActiveId(event.active.id as string)}

        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="flex gap-4 overflow-x-auto pb-4 -mx-4 px-4 lg:mx-0 lg:px-0">
          {COLUMNS.map(column => (
            <KanbanColumn
              key={column.id}
              column={column}
              matches={matchByStage(column.id)}
            />
          ))}
        </div>

        <DragOverlay>
          {activeMatch && (
            <div className="rotate-2 shadow-2xl shadow-black/50 opacity-90">
              <KanbanCard match={activeMatch} isDragging />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
