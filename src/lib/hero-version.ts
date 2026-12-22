export const HERO_VIDEO_VERSION = "2";
export const versioned = (url: string): string => `${url}?v=${HERO_VIDEO_VERSION}`;
export const HERO_OG_IMAGE = versioned("/video/vote-hero.jpg");
