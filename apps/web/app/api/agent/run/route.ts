import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * POST /api/agent/run
 *
 * Manually trigger the job-matching agent pipeline for the authenticated user.
 * Runs asynchronously in the background — returns immediately with a 202.
 *
 * SECURITY NOTES:
 * - Uses POST (not GET) — GET must be idempotent; triggering an agent is a side-effect.
 * - Validates the user session via Supabase auth before running anything.
 * - Does NOT use exec/shell — the orchestrator is imported and called in-process,
 *   eliminating any possibility of shell injection.
 * - Checks for an in-progress run to prevent duplicate triggers (basic rate limiting).
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Rate-limit check: block if an agent run is already in-progress for this user
    const { data: runningRun } = await supabase
      .from('agent_runs')
      .select('id, started_at')
      .eq('user_id', user.id)
      .eq('status', 'running')
      .order('started_at', { ascending: false })
      .limit(1)
      .single();

    if (runningRun) {
      return NextResponse.json(
        { error: 'An agent run is already in progress. Please wait for it to complete.' },
        { status: 429 }
      );
    }

    // Log the run trigger immediately so the UI can track it
    const { data: agentRun } = await supabase
      .from('agent_runs')
      .insert({
        user_id: user.id,
        agent_name: 'orchestrator',
        trigger: 'manual',
        status: 'running',
      })
      .select('id')
      .single();

    // SECURITY: Run orchestrator in-process — no shell/exec/child_process
    // This is done asynchronously using a non-blocking Promise so the HTTP
    // response returns quickly (202 Accepted) while the agent runs in the background.
    Promise.resolve().then(async () => {
      try {
        // Import from runner.ts (no dotenv, no process.exit — safe for Next.js)
        const { runOrchestratorForUser } = await import(
          '../../../../../../packages/agents/src/runner'
        );
        await runOrchestratorForUser({ userId: user.id, trigger: 'manual' });

        // Mark run as succeeded
        if (agentRun?.id) {
          await supabase
            .from('agent_runs')
            .update({ status: 'success', completed_at: new Date().toISOString() })
            .eq('id', agentRun.id);
        }
      } catch (err) {
        console.error('Background agent run failed:', err);
        if (agentRun?.id) {
          await supabase
            .from('agent_runs')
            .update({
              status: 'failed',
              error: 'Agent run failed — check server logs',
              completed_at: new Date().toISOString(),
            })
            .eq('id', agentRun.id);
        }
      }
    });

    return NextResponse.json(
      { success: true, runId: agentRun?.id, message: 'Agent run started in background' },
      { status: 202 }
    );
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
