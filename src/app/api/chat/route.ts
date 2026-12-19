import { liveChatDeps, postChat } from "@/lib/chat";
import { warmTableReads } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

warmTableReads();

export function POST(request: Request): Promise<Response> { warmTableReads(); return postChat(request, liveChatDeps()); }
