import type { CongressMember } from "./legislators";

/**
 * Official accounts for a member of Congress, from legislators-social-media.json
 * (unitedstates/congress-legislators). Handles are checked before they become part of a URL,
 * so a malformed value in the dataset is dropped instead of linked.
 */

export type SocialPlatform = "x" | "facebook" | "youtube" | "instagram";

export type SocialLink = {
  platform: SocialPlatform;
  /** Platform name as people say it: "X", "Facebook", "YouTube", "Instagram". */
  network: string;
  href: string;
  handle: string;
};

const NETWORK: Record<SocialPlatform, string> = { x: "X", facebook: "Facebook", youtube: "YouTube", instagram: "Instagram" };

const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/;
const FACEBOOK_HANDLE = /^[A-Za-z0-9.\-]{1,80}$/;
const INSTAGRAM_HANDLE = /^[A-Za-z0-9._]{1,30}$/;
const YOUTUBE_NAME = /^[A-Za-z0-9._\-]{1,100}$/;
const YOUTUBE_CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;

/** Links in a fixed order: X, Facebook, YouTube, Instagram. Only accounts the dataset lists. */
export function socialLinks(social: CongressMember["social"] | undefined): SocialLink[] {
  const links: SocialLink[] = [];
  if (!social) return links;
  const { twitter, facebook, youtube, youtubeId, instagram } = social;
  if (twitter && X_HANDLE.test(twitter)) links.push({ platform: "x", network: NETWORK.x, href: `https://x.com/${twitter}`, handle: `@${twitter}` });
  if (facebook && FACEBOOK_HANDLE.test(facebook)) links.push({ platform: "facebook", network: NETWORK.facebook, href: `https://www.facebook.com/${facebook}`, handle: facebook });
  if (youtubeId && YOUTUBE_CHANNEL_ID.test(youtubeId)) {
    links.push({ platform: "youtube", network: NETWORK.youtube, href: `https://www.youtube.com/channel/${youtubeId}`, handle: youtube && YOUTUBE_NAME.test(youtube) ? youtube : youtubeId });
  } else if (youtube && YOUTUBE_NAME.test(youtube)) {
    links.push({ platform: "youtube", network: NETWORK.youtube, href: `https://www.youtube.com/user/${youtube}`, handle: youtube });
  }
  if (instagram && INSTAGRAM_HANDLE.test(instagram)) links.push({ platform: "instagram", network: NETWORK.instagram, href: `https://www.instagram.com/${instagram}/`, handle: `@${instagram}` });
  return links;
}

/** Screen-reader label for one link: "Tommy Tuberville on X, @SenTuberville". */
export function socialLabel(name: string, link: SocialLink): string {
  return `${name} on ${link.network}, ${link.handle}`;
}
