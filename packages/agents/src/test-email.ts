// ============================================================
// Quick test — sends a sample job-match email via Gmail SMTP
// Run: tsx --env-file=.env src/test-email.ts
// ============================================================

import { sendEmail } from './lib/mail';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="background:#020817;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;margin:0;padding:40px 0;">
  <div style="max-width:600px;margin:0 auto;padding:0 20px;">
    <div style="text-align:center;margin-bottom:32px;">
      <div style="display:inline-flex;align-items:center;gap:8px;background:#1e293b;padding:10px 20px;border-radius:100px;margin-bottom:24px;">
        <span style="font-size:20px;">🎯</span>
        <span style="color:#6366f1;font-weight:700;font-size:14px;letter-spacing:.05em;">JOB HUNT AGENT</span>
      </div>
      <h1 style="color:#f1f5f9;font-size:24px;font-weight:700;margin:0 0 8px;">Test Email</h1>
      <p style="color:#64748b;margin:0;font-size:15px;">Hey Amandeep, your AI agent is working! 🚀</p>
    </div>
    <div style="border:1px solid #1e293b;border-radius:12px;padding:20px;margin-bottom:16px;background:#0f172a;">
      <div style="display:flex;justify-content:space-between;align-items:start;">
        <div>
          <h3 style="color:#f1f5f9;margin:0 0 4px;font-size:16px;">Senior Software Engineer</h3>
          <p style="color:#94a3b8;margin:0 0 8px;font-size:14px;">Acme Corp · Remote</p>
          <p style="color:#64748b;margin:0;font-size:13px;">💰 $120k–$160k</p>
        </div>
        <div style="background:#10b981;color:white;font-weight:700;font-size:18px;border-radius:50%;width:52px;height:52px;display:flex;align-items:center;justify-content:center;flex-shrink:0;line-height:52px;">95</div>
      </div>
      <div style="margin-top:12px;">
        <p style="color:#64748b;font-size:12px;margin:0 0 6px;text-transform:uppercase;letter-spacing:.05em;">Why you match:</p>
        <ul style="margin:0;padding-left:20px;color:#94a3b8;font-size:13px;">
          <li style="margin-bottom:4px;">Strong TypeScript experience</li>
          <li style="margin-bottom:4px;">Remote work preference aligned</li>
          <li style="margin-bottom:4px;">Salary range matches target</li>
        </ul>
      </div>
    </div>
    <div style="text-align:center;margin-top:24px;padding:24px;background:#0f172a;border-radius:12px;border:1px solid #1e293b;">
      <p style="color:#94a3b8;margin:0 0 16px;font-size:14px;">This is a test email sent via Gmail SMTP</p>
      <a href="${APP_URL}/dashboard" style="display:inline-block;padding:12px 28px;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:white;text-decoration:none;border-radius:10px;font-weight:600;font-size:15px;">Open Dashboard</a>
    </div>
    <p style="color:#334155;font-size:12px;text-align:center;margin-top:24px;">AI Job Hunt Agent · Test Email</p>
  </div>
</body>
</html>
`;

console.log('📧 Sending test email via Gmail SMTP...');

const { id, error } = await sendEmail({
  subject: '🎯 Test: Job Hunt Agent Email Working!',
  html,
});

if (error) {
  console.error('❌ Failed:', error.message);
  process.exit(1);
}

console.log('✅ Email sent successfully! Message ID:', id);
