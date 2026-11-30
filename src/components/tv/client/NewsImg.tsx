"use client";

import { useState } from "react";

/** News thumbnail. A picture that fails to load is dropped so the headline takes the full row. */
export function NewsImg({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      className="nimg"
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
