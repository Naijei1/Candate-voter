import { liveChatDeps, postChat } from "@/lib/chat"; import { warmTableReads } from "@/lib/store";

warmTableReads();

export function POST(request: Request): Promise<Response> { warmTableReads(); return postChat(request, liveChatDeps()); }
