// ============================================================
// LangGraph Orchestrator — Main Entry Point
// Wires all agents into a sequential pipeline
// Run via: tsx packages/agents/src/orchestrator.ts
// Or triggered by GitHub Actions every 6 hours
// ============================================================

// dotenv is only needed when running via tsx CLI (GitHub Actions / local dev).
// When imported by Next.js (API routes), environment vars are already injected.
// Env is loaded via --env-file=.env in the npm run script (Node 20.6+)
import { StateGraph, END, START } from '@langchain/langgraph';
import { v4 as uuidv4 } from 'uuid';
import type { JobHuntState } from './state';
import { jobFinderAgent } from './agents/job-finder';
import { jobMatcherAgent } from './agents/job-matcher';
import { notificationAgent } from './agents/notification';
import { supabase } from './lib/supabase';



// ──────────────────────────────────────────────────────────────
// Load all active users with primary resumes
// ──────────────────────────────────────────────────────────────
async function loadUsers(targetUserId?: string) {
  let query = supabase
    .from('profiles')
    .select('id, email, full_name, target_roles, target_locations, experience_years, min_salary, job_types, remote_preference, email_notifications, notify_min_score')
    .eq('onboarding_complete', true);
  
  if (targetUserId) {
    query = query.eq('id', targetUserId);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Failed to load users: ${error.message}`);
  
  return (data ?? []).map(u => ({
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    targetRoles: u.target_roles ?? [],
    targetLocations: u.target_locations ?? [],
    experienceYears: u.experience_years ?? 0,
    minSalary: u.min_salary,
    jobTypes: u.job_types ?? ['full-time'],
    remotePreference: u.remote_preference ?? 'any',
    emailNotifications: u.email_notifications ?? true,
    notifyMinScore: u.notify_min_score ?? 70,
  }));
}

// ──────────────────────────────────────────────────────────────
// Build the LangGraph pipeline
// ──────────────────────────────────────────────────────────────
function buildGraph() {
  const graph = new StateGraph<JobHuntState>({
    channels: {
      runId: { value: (a: string, b: string) => b ?? a, default: () => uuidv4() },
      trigger: { value: (a: string, b: string) => b ?? a, default: () => 'cron' as const },
      targetUserId: { value: (a: string | undefined, b: string | undefined) => b ?? a, default: () => undefined },
      rawJobs: { value: (a: [], b: []) => [...a, ...b], default: () => [] },
      savedJobIds: { value: (a: string[], b: string[]) => [...new Set([...a, ...b])], default: () => [] },
      users: { value: (_: unknown, b: unknown) => b, default: () => [] },
      matchResults: { value: (a: [], b: []) => [...a, ...b], default: () => [] },
      highScoreMatches: { value: (a: [], b: []) => [...a, ...b], default: () => [] },
      notificationsSent: { value: (a: number, b: number) => a + b, default: () => 0 },
      errors: { value: (a: string[], b: string[]) => [...a, ...b], default: () => [] },
      log: {
        value: (a: unknown, b: unknown) => ({ ...(a as object), ...(b as object) }),
        default: () => ({
          agentName: 'orchestrator',
          status: 'running' as const,
          jobsFound: 0,
          jobsMatched: 0,
          errors: [],
          startedAt: new Date().toISOString(),
        }),
      },
    },
  });

  // Add nodes
  graph.addNode('job_finder', jobFinderAgent);
  graph.addNode('job_matcher', jobMatcherAgent);
  graph.addNode('notification', notificationAgent);

  // Define edges (sequential pipeline)
  graph.addEdge(START, 'job_finder');
  graph.addEdge('job_finder', 'job_matcher');
  graph.addEdge('job_matcher', 'notification');
  graph.addEdge('notification', END);

  return graph.compile();
}

// ──────────────────────────────────────────────────────────────
// Main runner
// ──────────────────────────────────────────────────────────────
async function main() {
  const runId = uuidv4();
  const trigger = (process.env.AGENT_TRIGGER as 'cron' | 'manual') ?? 'cron';
  const targetUserId = process.env.TARGET_USER_ID;
  
  console.log(`\n🚀 AI Job Hunt Agent Pipeline Starting`);
  console.log(`   Run ID: ${runId}`);
  console.log(`   Trigger: ${trigger}`);
  console.log(`   Time: ${new Date().toISOString()}\n`);

  const startedAt = new Date();
  
  // Log the agent run start
  const { data: runRecord } = await supabase
    .from('agent_runs')
    .insert({
      agent_name: 'orchestrator',
      trigger,
      status: 'running',
      input: { targetUserId },
    })
    .select('id')
    .single();
  
  const runRecordId = runRecord?.id;

  try {
    // Load users
    const users = await loadUsers(targetUserId);
    
    if (!users.length) {
      console.log('⚠️  No active users with completed onboarding found');
      return;
    }
    
    console.log(`👥 Processing ${users.length} user(s)\n`);

    // Build and run the pipeline
    const app = buildGraph();
    const finalState = await app.invoke({
      runId,
      trigger,
      targetUserId,
      users,
    });

    const durationMs = Date.now() - startedAt.getTime();
    
    console.log('\n========================================');
    console.log('📊 Pipeline Summary:');
    console.log(`   Jobs Found:    ${finalState.savedJobIds?.length ?? 0}`);
    console.log(`   Matches Made:  ${finalState.matchResults?.length ?? 0}`);
    console.log(`   Notifications: ${finalState.notificationsSent ?? 0}`);
    console.log(`   Errors:        ${finalState.errors?.length ?? 0}`);
    console.log(`   Duration:      ${(durationMs / 1000).toFixed(1)}s`);
    console.log('========================================\n');

    // Update run record with results
    if (runRecordId) {
      await supabase
        .from('agent_runs')
        .update({
          status: finalState.errors?.length > 3 ? 'partial' : 'success',
          output: {
            jobsFound: finalState.savedJobIds?.length ?? 0,
            jobsMatched: finalState.matchResults?.length ?? 0,
            notificationsSent: finalState.notificationsSent ?? 0,
          },
          jobs_found: finalState.savedJobIds?.length ?? 0,
          jobs_matched: finalState.matchResults?.length ?? 0,
          error: finalState.errors?.join('\n') || null,
          duration_ms: durationMs,
          completed_at: new Date().toISOString(),
        })
        .eq('id', runRecordId);
    }

    process.exit(finalState.errors?.length > 5 ? 1 : 0);
    
  } catch (err) {
    console.error('❌ Pipeline failed:', err);
    
    if (runRecordId) {
      await supabase
        .from('agent_runs')
        .update({
          status: 'failed',
          error: String(err),
          duration_ms: Date.now() - startedAt.getTime(),
          completed_at: new Date().toISOString(),
        })
        .eq('id', runRecordId);
    }
    
    process.exit(1);
  }
}

main().catch(console.error);
