'use client';

import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useDropzone } from 'react-dropzone';

interface Resume {
  id: string;
  file_name: string;
  file_url: string;
  skills: string[];
  is_primary: boolean;
  created_at: string;
}

export default function ResumeCenterPage() {
  const supabase = createClient();
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const loadResumes = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from('resumes')
      .select('id, file_name, file_url, skills, is_primary, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    setResumes((data ?? []) as Resume[]);
    setLoading(false);
  };

  useEffect(() => {
    loadResumes();
  }, []);

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setUploading(true);
    setError('');
    setUploadProgress(10);

    try {
      const formData = new FormData();
      formData.append('file', file);

      setUploadProgress(30);

      const res = await fetch('/api/resume/upload', {
        method: 'POST',
        body: formData,
      });

      setUploadProgress(70);

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? 'Failed to upload resume');
      }

      setUploadProgress(100);
      setTimeout(() => {
        setUploading(false);
        setUploadProgress(0);
        loadResumes();
      }, 1000);
    } catch (err: any) {
      setError(err.message ?? 'Failed to upload');
      setUploading(false);
      setUploadProgress(0);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 1,
    disabled: uploading,
  } as any);


  const makePrimary = async (resumeId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Reset current primary
    await supabase
      .from('resumes')
      .update({ is_primary: false })
      .eq('user_id', user.id);

    // Set new primary
    await supabase
      .from('resumes')
      .update({ is_primary: true })
      .eq('id', resumeId);

    loadResumes();
  };

  const deleteResume = async (resumeId: string) => {
    const confirm = window.confirm('Are you sure you want to delete this resume?');
    if (!confirm) return;

    await supabase.from('resumes').delete().eq('id', resumeId);
    loadResumes();
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="page-heading mb-1">Resume Center</h1>
        <p className="text-slate-400 text-sm">Upload, manage, and inspect your resume versions used for job matching.</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Upload area */}
        <div className="space-y-4">
          <h2 className="section-heading text-lg">Upload New Version</h2>
          <div className="card space-y-4">
            <div
              {...getRootProps()}
              id="resume-center-dropzone"
              className={`
                border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-200
                ${isDragActive ? 'border-indigo-500 bg-indigo-950/20' : 'border-slate-800 hover:border-slate-700 bg-slate-900/40'}
                ${uploading ? 'opacity-50 pointer-events-none' : ''}
              `}
            >
              <input {...(getInputProps() as any)} />

              <div className="text-3xl mb-3">📄</div>
              <p className="text-sm font-semibold text-slate-200">Drag & drop your PDF resume here</p>
              <p className="text-xs text-slate-500 mt-1">PDF format up to 10MB</p>
            </div>

            {uploading && (
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Parsing and saving...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="bg-rose-950/40 border border-rose-900/50 rounded-xl p-3 text-rose-300 text-xs">
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Resumes List */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="section-heading text-lg">Your Resumes</h2>

          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="shimmer h-28 rounded-xl" />
              ))}
            </div>
          ) : resumes.length > 0 ? (
            <div className="space-y-3">
              {resumes.map((resume) => (
                <div key={resume.id} className="card flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xl">📄</span>
                      <h3 className="font-bold text-slate-100 text-sm">{resume.file_name}</h3>
                      {resume.is_primary ? (
                        <span className="bg-indigo-600 text-white font-extrabold text-[10px] px-2 py-0.5 rounded-full tracking-wider">
                          PRIMARY
                        </span>
                      ) : (
                        <button
                          onClick={() => makePrimary(resume.id)}
                          className="text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-2 py-0.5 rounded-full transition-colors"
                        >
                          SET PRIMARY
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      Uploaded on {new Date(resume.created_at).toLocaleDateString()}
                    </p>

                    {resume.skills && resume.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {resume.skills.slice(0, 8).map((skill) => (
                          <span key={skill} className="skill-chip text-[10px] py-0.5 px-2">
                            {skill}
                          </span>
                        ))}
                        {resume.skills.length > 8 && (
                          <span className="text-[10px] text-slate-500 self-center ml-1">
                            +{resume.skills.length - 8} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-end md:self-center">
                    <a
                      href={resume.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary py-1.5 px-3 text-xs"
                    >
                      View Original
                    </a>
                    {!resume.is_primary && (
                      <button
                        onClick={() => deleteResume(resume.id)}
                        className="btn-ghost py-1.5 px-3 text-xs text-slate-500 hover:text-rose-400 hover:bg-rose-950/20"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="card text-center py-16">
              <div className="text-4xl mb-3">📁</div>
              <p className="text-slate-400 font-medium">No resumes uploaded yet</p>
              <p className="text-slate-500 text-sm mt-1">Upload a resume to enable job finding and matching.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
