import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || 'dummy_key');

// Security constants
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = ['application/pdf'];
const MAX_TEXT_DB_CHARS = 50_000;

interface ExtractedResumeDetails {
  skills: string[];
  experience: Array<{
    title: string;
    company: string;
    duration: string;
    description: string;
  }>;
  education: Array<{
    degree: string;
    institution: string;
    year: string;
  }>;
}

/** Sanitize a filename — strip path components and keep only safe characters */
function sanitizeFilename(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .slice(0, 200);
}

export async function POST(request: NextRequest) {
  const pdf = require('pdf-parse');
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // SECURITY: Validate file size (max 10 MB)
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'File too large. Maximum size is 10 MB.' },
        { status: 413 }
      );
    }

    // SECURITY: Validate declared MIME type
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Invalid file type. Only PDF files are accepted.' },
        { status: 415 }
      );
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer());

    // SECURITY: Validate actual PDF magic bytes — prevents disguised files
    if (!fileBuffer.slice(0, 5).toString('ascii').startsWith('%PDF-')) {
      return NextResponse.json(
        { error: 'File content does not appear to be a valid PDF.' },
        { status: 415 }
      );
    }

    // SECURITY: Sanitize filename to prevent path traversal attacks
    const safeFilename = sanitizeFilename(file.name);
    // Scope every file under the user's own UUID folder
    const filePath = `${user.id}/${Date.now()}_${safeFilename}`;

    const { error: uploadError } = await supabase.storage
      .from('resumes')
      .upload(filePath, fileBuffer, {
        contentType: 'application/pdf',
        upsert: true,
      });

    if (uploadError) {
      // Never leak storage error details to client
      return NextResponse.json({ error: 'Storage upload failed' }, { status: 500 });
    }

    // SECURITY: Use signed URL (1-hour expiry) — resumes bucket is private, NOT public
    const { data: signedUrlData } = await supabase.storage
      .from('resumes')
      .createSignedUrl(filePath, 3600);

    const fileUrl = signedUrlData?.signedUrl ?? filePath;

    // Parse PDF text
    let parsedText = '';
    try {
      const pdfData = await pdf(fileBuffer);
      parsedText = pdfData.text;
    } catch {
      return NextResponse.json({ error: 'Failed to extract text from PDF' }, { status: 500 });
    }

    if (!parsedText || parsedText.trim().length === 0) {
      return NextResponse.json(
        { error: 'PDF appears to be empty or a scanned image. Please upload a text-based PDF.' },
        { status: 400 }
      );
    }

    const textForAI = parsedText.slice(0, 8000);
    const textForDB = parsedText.slice(0, MAX_TEXT_DB_CHARS);

    // Extract structured details with Gemini
    let extractedDetails: ExtractedResumeDetails = { skills: [], experience: [], education: [] };
    try {
      const model = genAI.getGenerativeModel({
        model: 'gemini-1.5-flash',
        generationConfig: { responseMimeType: 'application/json' },
      });

      const prompt = `You are an expert ATS parser. Parse the following plain text extracted from a resume and format it as JSON.

RESUME TEXT:
${textForAI}

Return exactly this JSON schema:
{
  "skills": ["skill1", "skill2"],
  "experience": [{"title": "Job Title", "company": "Company Name", "duration": "Duration", "description": "Short description"}],
  "education": [{"degree": "Degree", "institution": "University Name", "year": "Graduation Year"}]
}`;

      const response = await model.generateContent(prompt);
      extractedDetails = JSON.parse(response.response.text()) as ExtractedResumeDetails;
    } catch {
      // Graceful fallback — don't surface AI errors to users
    }

    // Generate embedding for vector similarity search
    let embedding: number[] | null = null;
    try {
      const embedModel = genAI.getGenerativeModel({ model: 'text-embedding-004' });
      const embedRes = await embedModel.embedContent(textForAI);
      embedding = embedRes.embedding.values;
    } catch {
      // Non-fatal — resume still stored without embedding
    }

    // Reset any existing primary resume
    await supabase
      .from('resumes')
      .update({ is_primary: false })
      .eq('user_id', user.id);

    const { data: dbResume, error: dbError } = await supabase
      .from('resumes')
      .insert({
        user_id: user.id,
        file_name: safeFilename,
        file_url: fileUrl,
        raw_text: textForDB,
        skills: extractedDetails.skills ?? [],
        experience: extractedDetails.experience ?? [],
        education: extractedDetails.education ?? [],
        is_primary: true,
        embedding: embedding ? `[${embedding.join(',')}]` : null,
      })
      .select('id')
      .single();

    if (dbError) {
      return NextResponse.json({ error: 'Failed to save resume' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      resumeId: dbResume.id,
      skillsCount: (extractedDetails.skills ?? []).length,
    });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
