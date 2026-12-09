import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { tailorResume } from '../../../../../../packages/agents/src/agents/resume-tailor';
import { generateCoverLetter } from '../../../../../../packages/agents/src/agents/cover-letter';

/**
 * POST /api/resume/tailor
 *
 * Generates a tailored resume + cover letter for a specific job match.
 *
 * SECURITY NOTES:
 * - Auth check via Supabase session (must be logged in).
 * - Ownership check: verifies matchId belongs to the authenticated user before
 *   running any AI — prevents IDOR (Insecure Direct Object Reference) attacks.
 * - Error messages never expose internal stack traces or DB error details.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let matchId: string, jobId: string;
    try {
      ({ matchId, jobId } = await request.json());
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    if (!matchId || !jobId) {
      return NextResponse.json({ error: 'matchId and jobId are required' }, { status: 400 });
    }

    // SECURITY: Verify the matchId belongs to the authenticated user (IDOR prevention)
    const { data: match, error: matchError } = await supabase
      .from('job_matches')
      .select('id, job_id, resume_id')
      .eq('id', matchId)
      .eq('user_id', user.id) // <-- Critical ownership check
      .single();

    if (matchError || !match) {
      // Return 404 (not 403) to avoid leaking that the resource exists
      return NextResponse.json({ error: 'Match not found' }, { status: 404 });
    }

    // Verify jobId matches what's stored (prevents parameter tampering)
    if (match.job_id !== jobId) {
      return NextResponse.json({ error: 'Match not found' }, { status: 404 });
    }

    // Get the user's primary resume
    const { data: resume } = await supabase
      .from('resumes')
      .select('id')
      .eq('user_id', user.id)
      .eq('is_primary', true)
      .single();

    if (!resume) {
      return NextResponse.json(
        { error: 'Primary resume not found. Please upload a resume first.' },
        { status: 400 }
      );
    }

    // Run Resume Tailor Agent
    const tailorResult = await tailorResume({
      matchId,
      userId: user.id,
      jobId,
      resumeId: resume.id,
    });

    // Run Cover Letter Agent
    const clResult = await generateCoverLetter({
      matchId,
      userId: user.id,
      jobId,
      tailoredResumeText: tailorResult.tailoredResumeMarkdown,
    });

    return NextResponse.json({
      success: true,
      tailoredResumeUrl: tailorResult.tailoredResumeUrl,
      coverLetterUrl: clResult.coverLetterUrl,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to generate application materials' }, { status: 500 });
  }
}
