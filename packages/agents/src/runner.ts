// ============================================================
// Runner — Next.js-safe entry point for the agent pipeline
//
// This module is imported by Next.js API routes. It does NOT
// import dotenv (Next.js already provides env vars at runtime)
// and does NOT call process.exit().
//
// The actual orchestration logic lives in orchestrator.ts which
// is used as a CLI entry point (GitHub Actions / local tsx).
// ============================================================

import { supabase } from './lib/supabase';
import { jobFinderAgent } from './agents/job-finder';
import { jobMatcherAgent } from './agents/job-matcher';
import { notificationAgent } from './agents/notification';
import { v4 as uuidv4 } from 'uuid';
import type { JobHuntState } from './state';

interface RunOptions {
  userId: string;
  trigger: 'manual' | 'api';
}

interface RunResult {
  jobsFound: number;
  jobsMatched: number;
  notificationsSent: number;
  errors: string[];
}

async function loadUserById(userId: string) {
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, email, full_name, target_roles, target_locations, experience_years, min_salary, job_types, remote_preference, email_notifications, notify_min_score'
    )
    .eq('id', userId)
    .eq('onboarding_complete', true)
    .single();

  if (error || !data) return null;

  return {
    id: data.id,
    email: data.email,
    fullName: data.full_name,
    targetRoles: data.target_roles ?? [],
    targetLocations: data.target_locations ?? [],
    experienceYears: data.experience_years ?? 0,
    minSalary: data.min_salary,
    jobTypes: data.job_types ?? ['full-time'],
    remotePreference: data.remote_preference ?? 'any',
    emailNotifications: data.email_notifications ?? true,
    notifyMinScore: data.notify_min_score ?? 70,
  };
}

/**
 * Run the agent pipeline for a single user without building a StateGraph.
 * Sequentially calls each agent function and accumulates state — safe for
 * import from Next.js API routes (no dotenv, no process.exit).
 */
export async function runOrchestratorForUser({ userId, trigger }: RunOptions): Promise<RunResult> {
  const user = await loadUserById(userId);
  if (!user) {
    throw new Error('User not found or onboarding not complete');
  }

  // Build initial state
  let state: Partial<JobHuntState> = {
    runId: uuidv4(),
    trigger,
    targetUserId: userId,
    users: [user as any],
    rawJobs: [],
    savedJobIds: [],
    matchResults: [],
    highScoreMatches: [],
    notificationsSent: 0,
    errors: [],
    log: {
      agentName: 'orchestrator',
      status: 'running',
      jobsFound: 0,
      jobsMatched: 0,
      errors: [],
      startedAt: new Date().toISOString(),
    },
  };

  // Run agents sequentially (replicates LangGraph pipeline)
  state = { ...state, ...(await jobFinderAgent(state as JobHuntState)) };
  state = { ...state, ...(await jobMatcherAgent(state as JobHuntState)) };
  state = { ...state, ...(await notificationAgent(state as JobHuntState)) };

  return {
    jobsFound: state.savedJobIds?.length ?? 0,
    jobsMatched: state.matchResults?.length ?? 0,
    notificationsSent: (state.notificationsSent as number) ?? 0,
    errors: (state.errors as string[]) ?? [],
  };
}
