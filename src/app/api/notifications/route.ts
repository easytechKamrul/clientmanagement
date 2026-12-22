import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAdmin } from '@/lib/api-auth';
import { failure } from '@/lib/api-response';
import Notification from '@/models/Notification';

// GET /api/notifications  -> সব নোটিফিকেশনের লিস্ট (নতুনগুলো আগে)
export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    await connectDB();
    const notifications = await Notification.find().sort({ createdAt: -1 }).limit(500).lean();
    return NextResponse.json(notifications);
  } catch (error) {
    return failure(error);
  }
}

// DELETE /api/notifications  -> সব নোটিফিকেশন মুছে ফেলা (Delete all)
export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    await connectDB();
    const result = await Notification.deleteMany({});
    console.info(`[audit] all notifications deleted count=${result.deletedCount} by=${admin.userId}`);
    return NextResponse.json({ message: 'All notifications deleted', deletedCount: result.deletedCount });
  } catch (error) {
    return failure(error);
  }
}