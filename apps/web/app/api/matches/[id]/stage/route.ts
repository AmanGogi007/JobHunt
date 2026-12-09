import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    let stage: string;
    try {
      ({ stage } = await request.json());
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    if (!stage) {
      return NextResponse.json({ error: 'Stage is required' }, { status: 400 });
    }

    const validStages = ['new', 'saved', 'applied', 'interview', 'offer', 'rejected'];
    if (!validStages.includes(stage)) {
      return NextResponse.json({ error: 'Invalid stage value' }, { status: 400 });
    }

    const { error } = await supabase
      .from('job_matches')
      .update({
        stage,
        ...(stage === 'applied' ? { applied_at: new Date().toISOString() } : {}),
      })
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: 'Failed to update stage' }, { status: 500 });
    }

    // If moved to applied, let's auto-create an application entry
    if (stage === 'applied') {
      const { data: existingApp } = await supabase
        .from('applications')
        .select('id')
        .eq('match_id', id)
        .single();

      if (!existingApp) {
        await supabase
          .from('applications')
          .insert({
            match_id: id,
            user_id: user.id,
            status: 'applied',
            submitted_at: new Date().toISOString(),
          });
      }
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
