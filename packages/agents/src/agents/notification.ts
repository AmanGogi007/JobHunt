// ============================================================
// Notification Agent
// Sends email notifications for high-score job matches via Resend
// ============================================================

import type { JobHuntState, MatchResult } from '../state';
import { supabase } from '../lib/supabase';
import { sendEmail } from '../lib/mail';


const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

interface JobDetails {
  id: string;
  title: string;
  company: string;
  location?: string;
  remote: boolean;
  source_url: string;
  salary_min?: number;
  salary_max?: number;
}

// ──────────────────────────────────────────────────────────────
// Build email HTML for match notifications
// ──────────────────────────────────────────────────────────────
function buildMatchEmailHTML(
  userName: string,
  matches: Array<{ job: JobDetails; score: number; strengths: string[] }>
): string {
  const matchRows = matches.map(({ job, score, strengths }) => {
    const salary = job.salary_min
      ? `$${(job.salary_min / 1000).toFixed(0)}k${job.salary_max ? `–$${(job.salary_max / 1000).toFixed(0)}k` : '+'}`
      : 'Not specified';
    
    const scoreColor = score >= 90 ? '#10b981' : score >= 75 ? '#6366f1' : '#f59e0b';
    
    return `
      <div style="border:1px solid #1e293b;border-radius:12px;padding:20px;margin-bottom:16px;background:#0f172a;">
        <div style="display:flex;justify-content:space-between;align-items:start;">
          <div>
            <h3 style="color:#f1f5f9;margin:0 0 4px;font-size:16px;">${job.title}</h3>
            <p style="color:#94a3b8;margin:0 0 8px;font-size:14px;">${job.company} · ${job.remote ? 'Remote' : (job.location ?? 'Unknown')}</p>
            <p style="color:#64748b;margin:0;font-size:13px;">💰 ${salary}</p>
          </div>
          <div style="background:${scoreColor};color:white;font-weight:700;font-size:18px;border-radius:50%;width:52px;height:52px;display:flex;align-items:center;justify-content:center;flex-shrink:0;text-align:center;line-height:52px;">
            ${score}
          </div>
        </div>
        ${strengths.length ? `
        <div style="margin-top:12px;">
          <p style="color:#64748b;font-size:12px;margin:0 0 6px;text-transform:uppercase;letter-spacing:.05em;">Why you match:</p>
          <ul style="margin:0;padding-left:20px;color:#94a3b8;font-size:13px;">
            ${strengths.slice(0, 3).map(s => `<li style="margin-bottom:4px;">${s}</li>`).join('')}
          </ul>
        </div>` : ''}
        <a href="${APP_URL}/jobs/${job.id}" 
           style="display:inline-block;margin-top:14px;padding:8px 16px;background:#6366f1;color:white;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
          View & Apply →
        </a>
      </div>
    `;
  }).join('');

  return `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
    <body style="background:#020817;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;margin:0;padding:40px 0;">
      <div style="max-width:600px;margin:0 auto;padding:0 20px;">
        
        <!-- Header -->
        <div style="text-align:center;margin-bottom:32px;">
          <div style="display:inline-flex;align-items:center;gap:8px;background:#1e293b;padding:10px 20px;border-radius:100px;margin-bottom:24px;">
            <span style="font-size:20px;">🎯</span>
            <span style="color:#6366f1;font-weight:700;font-size:14px;letter-spacing:.05em;">JOB HUNT AGENT</span>
          </div>
          <h1 style="color:#f1f5f9;font-size:24px;font-weight:700;margin:0 0 8px;">
            ${matches.length} New Match${matches.length !== 1 ? 'es' : ''} Found!
          </h1>
          <p style="color:#64748b;margin:0;font-size:15px;">
            Hey ${userName}, your AI agent found these great opportunities 🚀
          </p>
        </div>

        <!-- Matches -->
        ${matchRows}

        <!-- CTA -->
        <div style="text-align:center;margin-top:24px;padding:24px;background:#0f172a;border-radius:12px;border:1px solid #1e293b;">
          <p style="color:#94a3b8;margin:0 0 16px;font-size:14px;">
            View all your matches and manage applications in your dashboard
          </p>
          <a href="${APP_URL}/dashboard" 
             style="display:inline-block;padding:12px 28px;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:white;text-decoration:none;border-radius:10px;font-weight:600;font-size:15px;">
            Open Dashboard
          </a>
        </div>

        <!-- Footer -->
        <p style="color:#334155;font-size:12px;text-align:center;margin-top:24px;">
          AI Job Hunt Agent · Automated by your GitHub Actions · 
          <a href="${APP_URL}/settings" style="color:#475569;text-decoration:underline;">Manage notifications</a>
        </p>
      </div>
    </body>
    </html>
  `;
}

// ──────────────────────────────────────────────────────────────
// Main Notification Agent Node
// ──────────────────────────────────────────────────────────────
export async function notificationAgent(state: JobHuntState): Promise<Partial<JobHuntState>> {
  console.log('🔔 Notification Agent starting...');
  
  if (!state.highScoreMatches.length) {
    console.log('  No high-score matches to notify about');
    return { notificationsSent: 0 };
  }

  const errors: string[] = [];
  let notificationsSent = 0;

  // Group matches by user
  const matchesByUser = state.highScoreMatches.reduce<Record<string, MatchResult[]>>(
    (acc, match) => {
      if (!acc[match.userId]) acc[match.userId] = [];
      acc[match.userId].push(match);
      return acc;
    },
    {}
  );

  for (const [userId, matches] of Object.entries(matchesByUser)) {
    const user = state.users.find(u => u.id === userId);
    if (!user?.emailNotifications) continue;

    try {
      // Fetch job details for the matches
      const jobIds = matches.map(m => m.jobId);
      const { data: jobs } = await supabase
        .from('jobs')
        .select('id, title, company, location, remote, source_url, salary_min, salary_max')
        .in('id', jobIds);

      if (!jobs?.length) continue;

      const jobMap = new Map(jobs.map((j: JobDetails) => [j.id, j]));
      
      const matchesWithJobs = matches.map(match => ({
        job: jobMap.get(match.jobId)!,
        score: match.matchScore,
        strengths: match.matchReasons.strengths,
      })).filter(m => m.job);

      if (!matchesWithJobs.length) continue;

      // Sort by score descending
      matchesWithJobs.sort((a, b) => b.score - a.score);

      // Send email via Gmail SMTP
      const { error: emailError } = await sendEmail({
        to: user.email,
        subject: `🎯 ${matches.length} New Job Match${matches.length !== 1 ? 'es' : ''} — Top Score: ${Math.max(...matches.map(m => m.matchScore))}%`,
        html: buildMatchEmailHTML(user.fullName ?? 'there', matchesWithJobs),
      });

      if (emailError) {
        errors.push(`Email failed for user ${userId}: ${emailError.message}`);
        continue;
      }

      // Store notification records in DB
      await supabase.from('notifications').insert(
        matchesWithJobs.map(({ job, score }) => ({
          user_id: userId,
          type: score >= 90 ? 'high_score' : 'new_match',
          title: `${score}% match: ${job.title} at ${job.company}`,
          body: `Your AI agent found a strong match for you. Click to view details and apply.`,
          job_id: job.id,
          action_url: `${APP_URL}/jobs/${job.id}`,
          email_sent: true,
        }))
      );

      notificationsSent += matchesWithJobs.length;
      console.log(`  ✅ Sent email with ${matchesWithJobs.length} matches`);
      
    } catch (err) {
      errors.push(`Notification error for user ${userId}: ${String(err)}`);
    }
  }

  console.log(`✅ Notification Agent complete: ${notificationsSent} notifications sent`);

  return {
    notificationsSent,
    errors: [...state.errors, ...errors],
  };
}
