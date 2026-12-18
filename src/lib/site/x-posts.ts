export const X_BEARER_ENV = "X_BEARER_TOKEN";

export type XPost = {
  id: string;
  text: string;
  handle: string;
  name: string;
  createdAt: string;
  url: string;
};

export async function recentKentuckyPosts(): Promise<XPost[] | null> {
  const token = process.env[X_BEARER_ENV]?.trim();
  if (!token) return null;
  return [];
}
