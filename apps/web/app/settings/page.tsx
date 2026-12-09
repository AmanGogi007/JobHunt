'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function SettingsPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  // Preferences state
  const [fullName, setFullName] = useState('');
  const [targetRoles, setTargetRoles] = useState<string[]>([]);
  const [customRole, setCustomRole] = useState('');
  const [targetLocations, setTargetLocations] = useState<string[]>([]);
  const [customLocation, setCustomLocation] = useState('');
  const [experienceYears, setExperienceYears] = useState(0);
  const [minSalary, setMinSalary] = useState('');
  const [remotePreference, setRemotePreference] = useState('any');
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [notifyMinScore, setNotifyMinScore] = useState(70);

  useEffect(() => {
    async function loadProfile() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (data) {
        setFullName(data.full_name ?? '');
        setTargetRoles(data.target_roles ?? []);
        setTargetLocations(data.target_locations ?? []);
        setExperienceYears(data.experience_years ?? 0);
        setMinSalary(data.min_salary ? String(data.min_salary) : '');
        setRemotePreference(data.remote_preference ?? 'any');
        setEmailNotifications(data.email_notifications ?? true);
        setNotifyMinScore(data.notify_min_score ?? 70);
      }
      setLoading(false);
    }
    loadProfile();
  }, []);

  const addRole = () => {
    if (customRole && !targetRoles.includes(customRole)) {
      setTargetRoles([...targetRoles, customRole]);
      setCustomRole('');
    }
  };

  const addLocation = () => {
    if (customLocation && !targetLocations.includes(customLocation)) {
      setTargetLocations([...targetLocations, customLocation]);
      setCustomLocation('');
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);
    setError('');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName,
          target_roles: targetRoles,
          target_locations: targetLocations,
          experience_years: experienceYears,
          min_salary: minSalary ? parseInt(minSalary) : null,
          remote_preference: remotePreference,
          email_notifications: emailNotifications,
          notify_min_score: notifyMinScore,
        })
        .eq('id', user.id);

      if (error) throw error;
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      setError(err.message ?? 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="shimmer h-10 w-1/4 rounded" />
        <div className="grid md:grid-cols-3 gap-6">
          <div className="shimmer h-80 rounded-xl md:col-span-2" />
          <div className="shimmer h-80 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in max-w-4xl">
      {/* Header */}
      <div>
        <h1 className="page-heading mb-1">Settings</h1>
        <p className="text-slate-400 text-sm">Manage your profile, job agent search terms, and email notification preferences.</p>
      </div>

      <form onSubmit={saveSettings} className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-2 space-y-6">
          {/* Profile Details */}
          <div className="card space-y-4">
            <h2 className="section-heading text-lg">Agent Parameters</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-name" className="label block mb-2">Full Name</label>
                <input
                  id="set-name"
                  type="text"
                  className="input"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="set-exp" className="label block mb-2">Years of Experience</label>
                <input
                  id="set-exp"
                  type="number"
                  className="input"
                  value={experienceYears}
                  onChange={e => setExperienceYears(parseInt(e.target.value) || 0)}
                  min="0"
                />
              </div>
            </div>

            {/* Target Roles */}
            <div>
              <label className="label block mb-2">Target Roles</label>
              <div className="flex gap-2 mb-2">
                <input
                  className="input flex-1 py-2 text-sm"
                  placeholder="e.g. Frontend Developer"
                  value={customRole}
                  onChange={e => setCustomRole(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addRole(); } }}
                />
                <button type="button" className="btn-secondary" onClick={addRole}>Add</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {targetRoles.map(role => (
                  <span key={role} className="skill-chip gap-1">
                    {role}
                    <button type="button" onClick={() => setTargetRoles(targetRoles.filter(r => r !== role))} className="text-slate-500 hover:text-rose-400 ml-1">×</button>
                  </span>
                ))}
              </div>
            </div>

            {/* Target Locations */}
            <div>
              <label className="label block mb-2">Target Locations</label>
              <div className="flex gap-2 mb-2">
                <input
                  className="input flex-1 py-2 text-sm"
                  placeholder="e.g. San Francisco, CA"
                  value={customLocation}
                  onChange={e => setCustomLocation(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addLocation(); } }}
                />
                <button type="button" className="btn-secondary" onClick={addLocation}>Add</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {targetLocations.map(loc => (
                  <span key={loc} className="skill-chip gap-1">
                    {loc}
                    <button type="button" onClick={() => setTargetLocations(targetLocations.filter(l => l !== loc))} className="text-slate-500 hover:text-rose-400 ml-1">×</button>
                  </span>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label block mb-2">Remote Preference</label>
                <select className="input" value={remotePreference} onChange={e => setRemotePreference(e.target.value)}>
                  <option value="any">Any (Remote/On-site/Hybrid)</option>
                  <option value="remote">Remote Only</option>
                  <option value="hybrid">Hybrid Only</option>
                  <option value="onsite">On-site Only</option>
                </select>
              </div>
              <div>
                <label htmlFor="set-salary" className="label block mb-2">Minimum Salary (USD/year)</label>
                <input
                  id="set-salary"
                  type="number"
                  className="input"
                  placeholder="e.g. 100000"
                  value={minSalary}
                  onChange={e => setMinSalary(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Notifications & Action card */}
        <div className="space-y-6">
          <div className="card space-y-4">
            <h2 className="section-heading text-lg">Notifications</h2>

            <div className="flex items-center justify-between py-2">
              <div>
                <span className="text-sm font-semibold text-slate-200 block">Email Alerts</span>
                <span className="text-xs text-slate-500">Receive new high-match job logs</span>
              </div>
              <input
                type="checkbox"
                checked={emailNotifications}
                onChange={e => setEmailNotifications(e.target.checked)}
                className="w-4 h-4 rounded bg-slate-900 border-slate-800 text-indigo-600 focus:ring-indigo-500 focus:ring-offset-slate-900"
              />
            </div>

            {emailNotifications && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <label htmlFor="set-min-score" className="label block mb-1">Minimum score for alert</label>
                <div className="flex items-center gap-3">
                  <input
                    id="set-min-score"
                    type="range"
                    min="50"
                    max="95"
                    step="5"
                    value={notifyMinScore}
                    onChange={e => setNotifyMinScore(parseInt(e.target.value))}
                    className="flex-1 accent-indigo-500 bg-slate-800 h-1.5 rounded-lg appearance-none cursor-pointer"
                  />
                  <span className="text-sm font-bold text-indigo-400 w-8">{notifyMinScore}%</span>
                </div>
              </div>
            )}
          </div>

          {success && (
            <div className="bg-emerald-950/40 border border-emerald-900/50 rounded-xl px-4 py-3 text-emerald-300 text-xs text-center font-medium animate-scale-in">
              ✓ Settings saved successfully!
            </div>
          )}

          {error && (
            <div className="bg-rose-950/40 border border-rose-900/50 rounded-xl px-4 py-3 text-rose-300 text-xs text-center font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="btn-primary w-full justify-center py-3"
            id="save-settings-btn"
          >
            {saving ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : null}
            Save Configuration
          </button>
        </div>
      </form>
    </div>
  );
}
