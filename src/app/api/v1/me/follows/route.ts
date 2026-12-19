import { accountRoute } from "@/lib/api/account-route";
import { json } from "@/lib/api/http";
import { changeFollow } from "@/lib/users/follow-actions";
import { FOLLOW_LIMIT_MESSAGE } from "@/lib/users/follows";
import { listFollows } from "@/lib/users/store";

export const dynamic = "force-dynamic";

export const GET = accountRoute("listFollows", async sub => ({ follows: await listFollows(sub) }));

function write(remove: boolean) {
  return accountRoute("changeFollow", async (sub, body) => {
    const result = await changeFollow(sub, body, remove);
    if (result === "follow_limit") return json({ error: result, message: FOLLOW_LIMIT_MESSAGE }, 409);
    if (result === "bad_request") return json({ error: result }, 400);
    return { ok: true };
  }, true);
}

export const PUT = write(false);
export const DELETE = write(true);
