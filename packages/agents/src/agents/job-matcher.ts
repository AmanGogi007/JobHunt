// ============================================================
// Job Matcher Agent
// Scores each saved job against each user's primary resume
// using vector similarity + Gemini LLM scoring
// ============================================================

import type { JobHuntState, MatchResult } from '../state';
import { generateJSON, generateEmbedding } from '../lib/gemini';
import { supabase } from '../lib/supabase';


interface GeminiMatchResult {
  score: number;
  keyword_score: number;
  strengths: string[];
  gaps: string[];
  skills_matched: string[];
  skills_missing: string[];
  recommendation: string;
}

interface DBJob {
  id: string;
  title: string;
  company: string;
  description: string;
  skills_wanted: string[];
}

interface DBResume {
  id: string;
  raw_text: string;
  skills: string[];
}

// ──────────────────────────────────────────────────────────────
// Score a single job against a single resume using Gemini
// ──────────────────────────────────────────────────────────────
async function scoreJobResumePair(
  job: DBJob,
  resume: DBResume,
  promptTemplate: string
): Promise<GeminiMatchResult> {
  const prompt = promptTemplate
    .replace('{{resume_text}}', resume.raw_text.slice(0, 3000))
    .replace('{{job_title}}', job.title)
    .replace('{{job_company}}', job.company)
    .replace('{{job_description}}', job.description.slice(0, 2000));

  const result = await generateJSON<GeminiMatchResult>(prompt);
  
  // Validate and clamp score
  return {
    score: Math.max(0, Math.min(100, Math.round(result.score ?? 50))),
    keyword_score: Math.max(0, Math.min(100, Math.round(result.keyword_score ?? 50))),
    strengths: result.strengths ?? [],
    gaps: result.gaps ?? [],
    skills_matched: result.skills_matched ?? [],
    skills_missing: result.skills_missing ?? [],
    recommendation: result.recommendation ?? '',
  };
}

// ──────────────────────────────────────────────────────────────
// Main Job Matcher Agent Node
// ──────────────────────────────────────────────────────────────
export async function jobMatcherAgent(state: JobHuntState): Promise<Partial<JobHuntState>> {
  console.log('🎯 Job Matcher Agent starting...');
  
  const errors: string[] = [];
  const matchResults: MatchResult[] = [];
  const highScoreMatches: MatchResult[] = [];

  // Get the matching prompt template
  const { data: promptData } = await supabase
    .from('prompt_templates')
    .select('template')
    .eq('name', 'job_matching')
    .eq('is_active', true)
    .single();
  
  const promptTemplate = promptData?.template ?? '';
  if (!promptTemplate) {
    return {
      errors: [...state.errors, 'No job_matching prompt template found'],
    };
  }

  // Process each user
  for (const user of state.users) {
    console.log(`  Processing user ${user.id}...`);
    
    // Get user's primary resume
    const { data: resumes } = await supabase
      .from('resumes')
      .select('id, raw_text, skills, embedding')
      .eq('user_id', user.id)
      .eq('is_primary', true)
      .limit(1);

    if (!resumes?.length || !resumes[0].raw_text) {
      console.warn(`  User ${user.id} has no primary resume with text, skipping`);
      continue;
    }

    const resume = resumes[0] as DBResume & { embedding?: string };

    // Vector search: find top matching jobs from the newly saved batch
    let candidateJobIds = state.savedJobIds;
    
    if (resume.embedding) {
      // Use vector similarity to narrow candidates
      const { data: vectorMatches } = await supabase.rpc('match_jobs_for_resume', {
        resume_embedding: resume.embedding,
        match_threshold: 0.5,
        match_count: 30,
      });
      
      if (vectorMatches?.length) {
        // Intersect with newly found jobs for efficiency
        const vectorJobIds = new Set(vectorMatches.map((m: { id: string }) => m.id));
        candidateJobIds = state.savedJobIds.filter(id => vectorJobIds.has(id));
        
        // If too few from intersection, add top vector matches
        if (candidateJobIds.length < 5) {
          candidateJobIds = vectorMatches.slice(0, 20).map((m: { id: string }) => m.id);
        }
      }
    }

    // Fetch job details for candidates
    const { data: jobs } = await supabase
      .from('jobs')
      .select('id, title, company, description, skills_wanted')
      .in('id', candidateJobIds.slice(0, 25)); // Cap at 25 per user

    if (!jobs?.length) continue;

    let processed = 0;
    for (const job of jobs as DBJob[]) {
      try {
        // Check if already matched (don't re-score)
        const { data: existing } = await supabase
          .from('job_matches')
          .select('id')
          .eq('user_id', user.id)
          .eq('job_id', job.id)
          .single();
        
        if (existing) continue;

        const geminiResult = await scoreJobResumePair(job, resume, promptTemplate);
        
        // Calculate final blended score (70% LLM, 30% keyword)
        const finalScore = Math.round(
          geminiResult.score * 0.7 + geminiResult.keyword_score * 0.3
        );

        // Save to DB
        const { data: matchData, error: matchError } = await supabase
          .from('job_matches')
          .insert({
            user_id: user.id,
            job_id: job.id,
            resume_id: resume.id,
            match_score: finalScore,
            vector_score: 0, // Updated by vector search above
            keyword_score: geminiResult.keyword_score,
            match_reasons: {
              strengths: geminiResult.strengths,
              gaps: geminiResult.gaps,
              skills_matched: geminiResult.skills_matched,
              skills_missing: geminiResult.skills_missing,
              recommendation: geminiResult.recommendation,
            },
            stage: 'new',
          })
          .select('id')
          .single();

        if (matchError) {
          errors.push(`Match insert error: ${matchError.message}`);
          continue;
        }

        const matchResult: MatchResult = {
          jobId: job.id,
          userId: user.id,
          resumeId: resume.id,
          matchScore: finalScore,
          vectorScore: 0,
          keywordScore: geminiResult.keyword_score,
          matchReasons: {
            strengths: geminiResult.strengths,
            gaps: geminiResult.gaps,
            skillsMatched: geminiResult.skills_matched,
            skillsMissing: geminiResult.skills_missing,
            recommendation: geminiResult.recommendation,
          },
        };
        
        matchResults.push(matchResult);
        
        if (finalScore >= user.notifyMinScore) {
          highScoreMatches.push(matchResult);
        }

        processed++;
        // Rate limit: ~10 req/min for Gemini Flash free tier
        if (processed % 5 === 0) await sleep(3000);
        
      } catch (err) {
        errors.push(`Scoring error for job ${job.id}: ${String(err)}`);
      }
    }
    
    console.log(`  ✅ Matched ${processed} new jobs for user ${user.id}`);
  }

  console.log(`✅ Job Matcher complete: ${matchResults.length} matches, ${highScoreMatches.length} high-score`);

  return {
    matchResults,
    highScoreMatches,
    errors: [...state.errors, ...errors],
    log: {
      ...state.log,
      jobsMatched: matchResults.length,
    },
  };
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
