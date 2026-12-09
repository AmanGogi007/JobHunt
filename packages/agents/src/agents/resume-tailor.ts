// ============================================================
// Resume Tailor Agent
// Customizes resume for a specific job using Gemini Pro
// Triggered on-demand (user clicks "Tailor Resume" in UI)
// ============================================================

import { generateText } from '../lib/gemini';
import { supabase } from '../lib/supabase';


export interface TailorResumeInput {
  matchId: string;
  userId: string;
  jobId: string;
  resumeId: string;
}

export interface TailorResumeOutput {
  tailoredResumeMarkdown: string;
  tailoredResumeUrl: string;
  coverLetterMarkdown?: string;
  coverLetterUrl?: string;
}

// ──────────────────────────────────────────────────────────────
// Tailor resume for a specific job
// ──────────────────────────────────────────────────────────────
export async function tailorResume(input: TailorResumeInput): Promise<TailorResumeOutput> {
  console.log(`✍️  Tailoring resume for match ${input.matchId}...`);

  // Fetch resume and job data
  const [{ data: resume }, { data: job }, { data: promptTemplate }] = await Promise.all([
    supabase.from('resumes').select('raw_text, skills').eq('id', input.resumeId).single(),
    supabase.from('jobs').select('title, company, location, description, skills_wanted').eq('id', input.jobId).single(),
    supabase.from('prompt_templates').select('template').eq('name', 'resume_tailor').eq('is_active', true).single(),
  ]);

  if (!resume?.raw_text) throw new Error('Resume text not found');
  if (!job) throw new Error('Job not found');
  if (!promptTemplate?.template) throw new Error('Resume tailor prompt not found');

  // Build prompt
  const prompt = promptTemplate.template
    .replace('{{resume_text}}', resume.raw_text.slice(0, 4000))
    .replace('{{job_title}}', job.title)
    .replace('{{job_company}}', job.company)
    .replace('{{job_description}}', job.description?.slice(0, 2500) ?? '')
    .replace('{{required_skills}}', (job.skills_wanted ?? []).join(', '));

  // Generate tailored resume using Gemini Pro for quality
  const tailoredMarkdown = await generateText(prompt, true);

  // Store as text file in Supabase Storage
  const filePath = `${input.userId}/tailored/${input.matchId}.md`;
  const { error: uploadError } = await supabase.storage
    .from('tailored-resumes')
    .upload(filePath, new Blob([tailoredMarkdown], { type: 'text/markdown' }), {
      upsert: true,
      contentType: 'text/markdown',
    });

  if (uploadError) throw new Error(`Storage upload failed: ${uploadError.message}`);

  // Get signed URL (valid for 7 days)
  const { data: signedUrl } = await supabase.storage
    .from('tailored-resumes')
    .createSignedUrl(filePath, 60 * 60 * 24 * 7);

  const tailoredResumeUrl = signedUrl?.signedUrl ?? '';

  // Update job_matches record
  await supabase
    .from('job_matches')
    .update({ tailored_resume_url: tailoredResumeUrl })
    .eq('id', input.matchId);

  console.log(`✅ Resume tailored and stored at ${filePath}`);

  return {
    tailoredResumeMarkdown: tailoredMarkdown,
    tailoredResumeUrl,
  };
}
