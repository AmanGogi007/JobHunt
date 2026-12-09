// ============================================================
// Cover Letter Agent
// Generates personalized cover letters using Gemini Pro
// ============================================================

import { generateText } from '../lib/gemini';
import { supabase } from '../lib/supabase';


export interface CoverLetterInput {
  matchId: string;
  userId: string;
  jobId: string;
  tailoredResumeText?: string; // If available, use tailored version
}

export async function generateCoverLetter(input: CoverLetterInput): Promise<{
  coverLetterMarkdown: string;
  coverLetterUrl: string;
}> {
  console.log(`📝 Generating cover letter for match ${input.matchId}...`);

  const [{ data: profile }, { data: resume }, { data: job }, { data: promptTemplate }] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', input.userId).single(),
    supabase.from('resumes').select('raw_text').eq('user_id', input.userId).eq('is_primary', true).single(),
    supabase.from('jobs').select('title, company, location, description').eq('id', input.jobId).single(),
    supabase.from('prompt_templates').select('template').eq('name', 'cover_letter').eq('is_active', true).single(),
  ]);

  if (!resume?.raw_text) throw new Error('Resume not found');
  if (!job) throw new Error('Job not found');
  if (!promptTemplate?.template) throw new Error('Cover letter prompt not found');

  const resumeText = input.tailoredResumeText ?? resume.raw_text;
  
  const prompt = promptTemplate.template
    .replace('{{resume_text}}', resumeText.slice(0, 3000))
    .replace('{{job_title}}', job.title)
    .replace('{{job_company}}', job.company)
    .replace('{{job_location}}', job.location ?? 'Remote')
    .replace('{{job_description}}', job.description?.slice(0, 2000) ?? '')
    .replace('{{candidate_name}}', profile?.full_name ?? 'Applicant');

  const coverLetterMarkdown = await generateText(prompt, true);

  // Store in Supabase Storage
  const filePath = `${input.userId}/cover-letters/${input.matchId}.md`;
  const { error } = await supabase.storage
    .from('cover-letters')
    .upload(filePath, new Blob([coverLetterMarkdown], { type: 'text/markdown' }), {
      upsert: true,
      contentType: 'text/markdown',
    });

  if (error) throw new Error(`Cover letter storage failed: ${error.message}`);

  const { data: signedUrl } = await supabase.storage
    .from('cover-letters')
    .createSignedUrl(filePath, 60 * 60 * 24 * 7);

  const coverLetterUrl = signedUrl?.signedUrl ?? '';

  // Update match record
  await supabase
    .from('job_matches')
    .update({ cover_letter_url: coverLetterUrl })
    .eq('id', input.matchId);

  console.log(`✅ Cover letter generated for match ${input.matchId}`);

  return { coverLetterMarkdown, coverLetterUrl };
}
