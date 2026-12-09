'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useDropzone } from 'react-dropzone';

const STEPS = ['Profile', 'Resume', 'Preferences', 'Done'] as const;
type Step = typeof STEPS[number];

const ROLE_SUGGESTIONS = [
  'Software Engineer', 'Full Stack Developer', 'Frontend Developer',
  'Backend Engineer', 'Data Scientist', 'ML Engineer', 'DevOps Engineer',
  'Product Manager', 'UX Designer', 'Data Analyst', 'Cloud Architect',
];

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = createClient();
  const [step, setStep] = useState<Step>('Profile');
  const [stepIndex, setStepIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Profile
  const [fullName, setFullName] = useState('');
  const [experienceYears, setExperienceYears] = useState('');

  // Resume
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploaded, setUploaded] = useState(false);

  // Preferences
  const [targetRoles, setTargetRoles] = useState<string[]>([]);
  const [customRole, setCustomRole] = useState('');
  const [targetLocations, setTargetLocations] = useState<string[]>([]);
  const [customLocation, setCustomLocation] = useState('');
  const [remotePreference, setRemotePreference] = useState('any');
  const [minSalary, setMinSalary] = useState('');

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles[0]) setResumeFile(acceptedFiles[0]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 1,
  } as any);


  async function uploadResume() {
    if (!resumeFile) return;
    setLoading(true);
    setUploadProgress(0);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      setUploadProgress(30);

      // Call our API route to handle upload + parsing
      const formData = new FormData();
      formData.append('file', resumeFile);

      const res = await fetch('/api/resume/upload', {
        method: 'POST',
        body: formData,
      });

      setUploadProgress(80);

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? 'Upload failed');
      }

      setUploadProgress(100);
      setUploaded(true);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }

  async function completeOnboarding() {
    setLoading(true);
    setError('');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      await supabase.from('profiles').update({
        full_name: fullName,
        experience_years: parseInt(experienceYears) || 0,
        target_roles: targetRoles,
        target_locations: targetLocations,
        remote_preference: remotePreference,
        min_salary: minSalary ? parseInt(minSalary) : null,
        onboarding_complete: true,
      }).eq('id', user.id);

      setStep('Done');
      setStepIndex(3);
      
      setTimeout(() => router.push('/dashboard'), 2000);
    } catch (err) {
      setError(String(err));
      setLoading(false);
    }
  }

  function addRole(role: string) {
    if (role && !targetRoles.includes(role)) {
      setTargetRoles([...targetRoles, role]);
    }
  }

  function addLocation(loc: string) {
    if (loc && !targetLocations.includes(loc)) {
      setTargetLocations([...targetLocations, loc]);
    }
  }

  return (
    <div className="min-h-screen bg-[#020817] flex items-center justify-center p-4 relative">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-indigo-600/8 rounded-full blur-[120px] pointer-events-none" />

      <div className="w-full max-w-2xl relative z-10">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 bg-indigo-950/60 border border-indigo-800/50 rounded-full px-4 py-1.5 text-sm text-indigo-300 mb-4">
            🚀 Let&apos;s set up your agent
          </div>
          <h1 className="text-3xl font-extrabold text-slate-50 mb-2">Welcome aboard</h1>

          {/* Step indicators */}
          <div className="flex items-center justify-center gap-2 mt-6">
            {STEPS.map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                <div className={`
                  w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300
                  ${i < stepIndex ? 'bg-emerald-600 text-white' :
                    i === stepIndex ? 'bg-indigo-600 text-white' :
                    'bg-slate-800 text-slate-500'}
                `}>
                  {i < stepIndex ? '✓' : i + 1}
                </div>
                <span className={`text-xs font-medium ${i === stepIndex ? 'text-slate-200' : 'text-slate-500'}`}>
                  {s}
                </span>
                {i < STEPS.length - 1 && (
                  <div className={`w-8 h-px mx-1 ${i < stepIndex ? 'bg-emerald-700' : 'bg-slate-800'}`} />
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="card p-8 animate-scale-in">
          {/* STEP 1: Profile */}
          {step === 'Profile' && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-slate-100">Your profile</h2>
              <div>
                <label htmlFor="ob-name" className="label block mb-2">Full Name</label>
                <input
                  id="ob-name"
                  type="text"
                  className="input"
                  placeholder="Alex Johnson"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="ob-exp" className="label block mb-2">Years of Experience</label>
                <select id="ob-exp" className="input" value={experienceYears} onChange={e => setExperienceYears(e.target.value)}>
                  <option value="">Select...</option>
                  {['0-1', '1-3', '3-5', '5-8', '8-12', '12+'].map(y => (
                    <option key={y} value={y}>{y} years</option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => { setStep('Resume'); setStepIndex(1); }}
                disabled={!fullName}
                className="btn-primary w-full justify-center"
                id="ob-next-profile"
              >
                Continue →
              </button>
            </div>
          )}

          {/* STEP 2: Resume */}
          {step === 'Resume' && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-slate-100">Upload your resume</h2>
              <p className="text-slate-400 text-sm">PDF format · Max 10MB · We&apos;ll extract your skills and experience automatically</p>

              {!uploaded ? (
                <>
                  <div
                    {...getRootProps()}
                    id="resume-dropzone"
                    className={`
                      border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer
                      transition-all duration-200
                      ${isDragActive
                        ? 'border-indigo-500 bg-indigo-950/30'
                        : resumeFile
                          ? 'border-emerald-700 bg-emerald-950/20'
                          : 'border-slate-700 hover:border-indigo-700 bg-slate-900/40'}
                    `}
                  >
                    <input {...(getInputProps() as any)} id="resume-file-input" />

                    <div className="text-4xl mb-3">{resumeFile ? '📄' : isDragActive ? '📂' : '⬆️'}</div>
                    {resumeFile ? (
                      <>
                        <p className="font-semibold text-emerald-300">{resumeFile.name}</p>
                        <p className="text-xs text-slate-500 mt-1">{(resumeFile.size / 1024).toFixed(0)} KB</p>
                      </>
                    ) : (
                      <>
                        <p className="text-slate-300 font-medium">Drop your PDF here</p>
                        <p className="text-slate-500 text-sm mt-1">or click to browse</p>
                      </>
                    )}
                  </div>

                  {uploadProgress > 0 && uploadProgress < 100 && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs text-slate-400">
                        <span>Uploading & parsing...</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-600 to-violet-600 rounded-full transition-all duration-500"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="bg-rose-950/50 border border-rose-800/50 rounded-xl px-4 py-3 text-rose-300 text-sm">{error}</div>
                  )}

                  <button
                    onClick={uploadResume}
                    disabled={!resumeFile || loading}
                    className="btn-primary w-full justify-center"
                    id="upload-resume-btn"
                  >
                    {loading ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : null}
                    Upload & Parse Resume
                  </button>
                </>
              ) : (
                <div className="text-center py-6">
                  <div className="text-5xl mb-4">✅</div>
                  <p className="text-emerald-300 font-semibold mb-1">Resume uploaded!</p>
                  <p className="text-slate-400 text-sm">Skills and experience extracted successfully</p>
                  <button
                    onClick={() => { setStep('Preferences'); setStepIndex(2); }}
                    className="btn-primary mt-6"
                    id="ob-next-resume"
                  >
                    Set Job Preferences →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Preferences */}
          {step === 'Preferences' && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-slate-100">Job preferences</h2>

              <div>
                <label className="label block mb-3">Target Roles (select all that apply)</label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {ROLE_SUGGESTIONS.map(role => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => targetRoles.includes(role)
                        ? setTargetRoles(targetRoles.filter(r => r !== role))
                        : addRole(role)
                      }
                      className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-all duration-150
                        ${targetRoles.includes(role)
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-indigo-600'
                        }`}
                    >
                      {role}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    className="input flex-1 py-2 text-sm"
                    placeholder="Add custom role..."
                    value={customRole}
                    onChange={e => setCustomRole(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { addRole(customRole); setCustomRole(''); } }}
                  />
                  <button className="btn-secondary" onClick={() => { addRole(customRole); setCustomRole(''); }}>Add</button>
                </div>
              </div>

              <div>
                <label className="label block mb-2">Remote Preference</label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { value: 'remote', label: '🏠 Remote' },
                    { value: 'hybrid', label: '🔀 Hybrid' },
                    { value: 'onsite', label: '🏢 On-site' },
                    { value: 'any', label: '✨ Any' },
                  ].map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRemotePreference(opt.value)}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all
                        ${remotePreference === opt.value
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-indigo-600'
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="min-salary" className="label block mb-2">Minimum Salary (USD/year, optional)</label>
                <input
                  id="min-salary"
                  type="number"
                  className="input"
                  placeholder="e.g. 80000"
                  value={minSalary}
                  onChange={e => setMinSalary(e.target.value)}
                  min="0"
                  step="5000"
                />
              </div>

              <div>
                <label className="label block mb-2">Target Locations (optional)</label>
                <div className="flex gap-2 mb-2">
                  <input
                    className="input flex-1 py-2 text-sm"
                    placeholder="e.g. San Francisco, CA or Remote"
                    value={customLocation}
                    onChange={e => setCustomLocation(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { addLocation(customLocation); setCustomLocation(''); } }}
                  />
                  <button className="btn-secondary" onClick={() => { addLocation(customLocation); setCustomLocation(''); }}>Add</button>
                </div>
                {targetLocations.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {targetLocations.map(loc => (
                      <span key={loc} className="skill-chip gap-1">
                        {loc}
                        <button onClick={() => setTargetLocations(targetLocations.filter(l => l !== loc))} className="text-slate-500 hover:text-rose-400 ml-1">×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {error && (
                <div className="bg-rose-950/50 border border-rose-800/50 rounded-xl px-4 py-3 text-rose-300 text-sm">{error}</div>
              )}

              <button
                onClick={completeOnboarding}
                disabled={loading || targetRoles.length === 0}
                className="btn-primary w-full justify-center"
                id="ob-complete-btn"
              >
                {loading ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : '🚀'}
                Launch My Agent
              </button>
            </div>
          )}

          {/* STEP 4: Done */}
          {step === 'Done' && (
            <div className="text-center py-8 animate-scale-in">
              <div className="text-6xl mb-5 animate-bounce">🎉</div>
              <h2 className="text-2xl font-extrabold text-slate-50 mb-2">You&apos;re all set!</h2>
              <p className="text-slate-400 mb-2">Your AI Job Hunt Agent is launching...</p>
              <p className="text-sm text-slate-500">Redirecting to dashboard</p>
              <div className="mt-6 w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
