// ============================================================
// Job Finder Agent
// Fetches jobs from multiple sources, deduplicates, and stores to DB
// Sources: Adzuna API, RemoteOK API, HN "Who's Hiring"
// ============================================================

import type { JobHuntState, JobData } from '../state';
import { generateEmbedding } from '../lib/gemini';
import { supabase } from '../lib/supabase';


const ADZUNA_APP_ID = process.env.ADZUNA_APP_ID!;
const ADZUNA_API_KEY = process.env.ADZUNA_API_KEY!;
const JSEARCH_API_KEY = process.env.JSEARCH_API_KEY;

// ──────────────────────────────────────────────────────────────
// Adzuna API fetcher
// ──────────────────────────────────────────────────────────────
async function fetchFromAdzuna(queries: string[]): Promise<JobData[]> {
  const jobs: JobData[] = [];
  
  for (const query of queries.slice(0, 3)) { // Cap to 3 queries to stay in free tier
    try {
      const params = new URLSearchParams({
        app_id: ADZUNA_APP_ID,
        app_key: ADZUNA_API_KEY,
        results_per_page: '20',
        what: query,
        content_type: 'application/json',
      });

      const res = await fetch(
        `https://api.adzuna.com/v1/api/jobs/us/search/1?${params}`
      );
      if (!res.ok) {
        console.warn(`Adzuna error for query "${query}": ${res.status}`);
        continue;
      }

      const data = await res.json() as { results: AdzunaJob[] };
      
      for (const job of data.results ?? []) {
        jobs.push({
          externalId: `adzuna_${job.id}`,
          title: job.title,
          company: job.company?.display_name ?? 'Unknown',
          location: job.location?.display_name,
          remote: job.title?.toLowerCase().includes('remote') || 
                  job.description?.toLowerCase().includes('remote work') || false,
          jobType: job.contract_time === 'part_time' ? 'part-time' : 'full-time',
          description: job.description ?? '',
          requirements: [],
          skillsWanted: extractSkills(job.description ?? ''),
          salaryMin: job.salary_min ? Math.round(job.salary_min) : undefined,
          salaryMax: job.salary_max ? Math.round(job.salary_max) : undefined,
          source: 'adzuna',
          sourceUrl: job.redirect_url,
          applyUrl: job.redirect_url,
          postedAt: job.created,
        });
      }
    } catch (err) {
      console.error(`Adzuna fetch error:`, err);
    }
  }
  
  return jobs;
}

interface AdzunaJob {
  id: string;
  title: string;
  description?: string;
  company?: { display_name: string };
  location?: { display_name: string };
  contract_time?: string;
  salary_min?: number;
  salary_max?: number;
  redirect_url: string;
  created: string;
}

// ──────────────────────────────────────────────────────────────
// RemoteOK API (free, no auth required)
// ──────────────────────────────────────────────────────────────
async function fetchFromRemoteOK(tags: string[]): Promise<JobData[]> {
  const jobs: JobData[] = [];
  
  try {
    const res = await fetch('https://remoteok.com/api', {
      headers: { 'User-Agent': 'JobHuntAgent/1.0' },
    });
    if (!res.ok) return jobs;
    
    const data = await res.json() as RemoteOKJob[];
    
    for (const job of data.slice(1, 41)) { // Skip first element (legal notice)
      if (!job.position || !job.company) continue;
      
      const jobTags = (job.tags ?? []).map(t => t.toLowerCase());
      const matchesTags = tags.some(t => 
        jobTags.some(jt => jt.includes(t.toLowerCase()))
      );
      
      if (!matchesTags && tags.length > 0) continue;
      
      jobs.push({
        externalId: `remoteok_${job.id}`,
        title: job.position,
        company: job.company,
        companyLogo: job.company_logo,
        location: 'Remote',
        remote: true,
        jobType: 'full-time',
        description: job.description ?? '',
        requirements: [],
        skillsWanted: job.tags ?? [],
        salaryMin: job.salary_min ? parseInt(job.salary_min) : undefined,
        salaryMax: job.salary_max ? parseInt(job.salary_max) : undefined,
        source: 'remoteok',
        sourceUrl: `https://remoteok.com/remote-jobs/${job.id}`,
        applyUrl: job.apply_url ?? `https://remoteok.com/l/${job.id}`,
        postedAt: job.date,
      });
    }
  } catch (err) {
    console.error('RemoteOK fetch error:', err);
  }
  
  return jobs;
}

interface RemoteOKJob {
  id: string;
  position: string;
  company: string;
  company_logo?: string;
  description?: string;
  tags?: string[];
  salary_min?: string;
  salary_max?: string;
  apply_url?: string;
  date: string;
}

// ──────────────────────────────────────────────────────────────
// Skill extraction from job descriptions
// ──────────────────────────────────────────────────────────────
const COMMON_SKILLS = [
  'javascript', 'typescript', 'python', 'java', 'go', 'rust', 'c++', 'c#',
  'react', 'next.js', 'vue', 'angular', 'svelte', 'node.js', 'express',
  'django', 'fastapi', 'spring', 'rails', 'laravel',
  'postgresql', 'mysql', 'mongodb', 'redis', 'elasticsearch',
  'aws', 'gcp', 'azure', 'docker', 'kubernetes', 'terraform',
  'graphql', 'rest', 'grpc', 'kafka', 'rabbitmq',
  'machine learning', 'deep learning', 'pytorch', 'tensorflow', 'llm',
  'git', 'ci/cd', 'agile', 'scrum',
];

function extractSkills(text: string): string[] {
  const lower = text.toLowerCase();
  return COMMON_SKILLS.filter(skill => lower.includes(skill));
}

// ──────────────────────────────────────────────────────────────
// Main Job Finder Agent Node
// ──────────────────────────────────────────────────────────────
export async function jobFinderAgent(state: JobHuntState): Promise<Partial<JobHuntState>> {
  console.log('🔍 Job Finder Agent starting...');
  
  const startedAt = new Date().toISOString();
  const errors: string[] = [];

  // Aggregate all target roles from all users  
  const allRoles = [...new Set(state.users.flatMap(u => u.targetRoles))];
  const allLocations = [...new Set(state.users.flatMap(u => u.targetLocations))];
  
  // Build search queries
  const queries = allRoles.length > 0 ? allRoles : ['software engineer', 'developer'];
  const tags = queries.map(q => q.split(' ')[0].toLowerCase());

  // Fetch from all sources in parallel
  const [adzunaJobs, remoteOKJobs] = await Promise.allSettled([
    ADZUNA_APP_ID ? fetchFromAdzuna(queries) : Promise.resolve([]),
    fetchFromRemoteOK(tags),
  ]);

  const rawJobs: JobData[] = [
    ...(adzunaJobs.status === 'fulfilled' ? adzunaJobs.value : []),
    ...(remoteOKJobs.status === 'fulfilled' ? remoteOKJobs.value : []),
  ];

  if (adzunaJobs.status === 'rejected') {
    errors.push(`Adzuna fetch failed: ${adzunaJobs.reason}`);
  }
  if (remoteOKJobs.status === 'rejected') {
    errors.push(`RemoteOK fetch failed: ${remoteOKJobs.reason}`);
  }

  console.log(`📦 Fetched ${rawJobs.length} raw jobs`);

  // Store jobs to DB (upsert for dedup)
  const savedJobIds: string[] = [];
  let embedBatch = 0;

  for (const job of rawJobs) {
    try {
      // Generate embedding for the job description
      let embedding: number[] | undefined;
      if (job.description.length > 100) {
        embedding = await generateEmbedding(
          `${job.title} at ${job.company}\n${job.description}`
        );
        embedBatch++;
        // Rate limit: Gemini free tier allows 15 RPM
        if (embedBatch % 10 === 0) await sleep(4000);
      }

      const { data, error } = await supabase
        .from('jobs')
        .upsert({
          external_id: job.externalId,
          title: job.title,
          company: job.company,
          company_logo: job.companyLogo,
          location: job.location,
          remote: job.remote,
          job_type: job.jobType,
          description: job.description,
          requirements: job.requirements,
          skills_wanted: job.skillsWanted,
          salary_min: job.salaryMin,
          salary_max: job.salaryMax,
          source: job.source,
          source_url: job.sourceUrl,
          apply_url: job.applyUrl,
          posted_at: job.postedAt,
          ...(embedding ? { embedding: `[${embedding.join(',')}]` } : {}),
        }, { onConflict: 'external_id' })
        .select('id')
        .single();

      if (error) {
        errors.push(`DB upsert error for ${job.externalId}: ${error.message}`);
      } else if (data) {
        savedJobIds.push(data.id);
      }
    } catch (err) {
      errors.push(`Error processing job ${job.externalId}: ${String(err)}`);
    }
  }

  console.log(`✅ Job Finder complete: ${savedJobIds.length} jobs saved`);

  return {
    rawJobs,
    savedJobIds,
    errors: [...state.errors, ...errors],
    log: {
      ...state.log,
      jobsFound: savedJobIds.length,
    },
  };
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
