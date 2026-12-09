import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * GET /api/notifications — Fetch authenticated user's notifications
 * PATCH /api/notifications — Mark notification(s) as read
 *
 * SECURITY NOTES:
 * - Both routes verify auth before any DB access.
 * - PATCH always scopes updates to `user_id = user.id` — prevents marking
 *   another user's notifications as read (IDOR).
 * - The original code had a bug: it called `.eq('id', notificationId)` on
 *   a separate variable (query) but never awaited the result — meaning the
 *   filter was silently ignored and ALL user notifications were marked read.
 *   Fixed with a single, properly chained query.
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data } = await supabase
      .from('notifications')
      .select('id, type, title, body, read, created_at, action_url')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30);

    return NextResponse.json(data ?? []);
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let notificationId: string | undefined;
    try {
      ({ notificationId } = await request.json());
    } catch {
      // Body is optional for "mark all as read"
    }

    // SECURITY: Always scope to user_id — prevents cross-user IDOR
    const baseQuery = supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', user.id);

    if (notificationId) {
      // Mark specific notification as read — ownership is enforced via user_id filter above
      const { error } = await baseQuery.eq('id', notificationId);
      if (error) {
        return NextResponse.json({ error: 'Failed to update notification' }, { status: 500 });
      }
    } else {
      // Mark all notifications as read
      const { error } = await baseQuery;
      if (error) {
        return NextResponse.json({ error: 'Failed to update notifications' }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
