// ============================================================
// Shared LangGraph State Schema for AI Job Hunt Agent Pipeline
// ============================================================

export interface JobData {
  externalId: string;
  title: string;
  company: string;
  companyLogo?: string;
  location?: string;
  remote: boolean;
  jobType: string;
  description: string;
  requirements: string[];
  skillsWanted: string[];
  salaryMin?: number;
  salaryMax?: number;
  source: 'adzuna' | 'jsearch' | 'remoteok' | 'hn';
  sourceUrl: string;
  applyUrl?: string;
  postedAt?: string;
}

export interface ResumeData {
  id: string;
  userId: string;
  rawText: string;
  skills: string[];
  fileUrl: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName?: string;
  targetRoles: string[];
  targetLocations: string[];
  experienceYears: number;
  minSalary?: number;
  jobTypes: string[];
  remotePreference: string;
  emailNotifications: boolean;
  notifyMinScore: number;
}

export interface MatchResult {
  jobId: string;
  userId: string;
  resumeId: string;
  matchScore: number;
  vectorScore: number;
  keywordScore: number;
  matchReasons: {
    strengths: string[];
    gaps: string[];
    skillsMatched: string[];
    skillsMissing: string[];
    recommendation: string;
  };
}

export interface AgentRunLog {
  agentName: string;
  status: 'running' | 'success' | 'failed' | 'partial';
  jobsFound: number;
  jobsMatched: number;
  errors: string[];
  startedAt: string;
}

// LangGraph State
export interface JobHuntState {
  // Config
  runId: string;
  trigger: 'cron' | 'manual' | 'api';
  targetUserId?: string; // If set, only run for this user

  // Job Finder output
  rawJobs: JobData[];
  savedJobIds: string[]; // UUIDs of saved/updated jobs in DB

  // Users to process
  users: UserProfile[];

  // Matcher output
  matchResults: MatchResult[];
  highScoreMatches: MatchResult[]; // score >= user.notifyMinScore

  // Notification output
  notificationsSent: number;

  // Audit
  log: AgentRunLog;
  errors: string[];
}
