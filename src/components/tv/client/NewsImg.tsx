"use client";

import { useState } from "react";

export function NewsImg({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      className="nimg w-[160px] h-[107px] object-cover flex-none [order:2] ml-auto [@media(max-width:760px)]:w-[96px] [@media(max-width:760px)]:h-[72px] rounded-[12px] [background:none]"
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      width={160}
      height={107}
      ref={(img) => {
        if (img?.complete && img.naturalWidth === 0) setFailed(true);
      }}
      onError={() => setFailed(true)}
    />
  );
}
