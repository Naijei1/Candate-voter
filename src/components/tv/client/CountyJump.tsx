"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";

/** County select that opens that county's local page. */
export function CountyJump({ counties, initial, label = "County" }: { counties: Array<{ name: string; slug: string }>; initial?: string; label?: string }) {
  const id = useId();
  const router = useRouter();
  const [slug, setSlug] = useState(initial ?? counties[0]?.slug ?? "");
  return (
    <form
      className="cj"
      onSubmit={(event) => {
        event.preventDefault();
        if (slug) router.push(`/local/${slug}`);
      }}
    >
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <select id={id} className="input" value={slug} onChange={(event) => setSlug(event.target.value)}>
          {counties.map((county) => (
            <option key={county.slug} value={county.slug}>
              {county.name} County
            </option>
          ))}
        </select>
      </div>
      <button className="btn red" type="submit">
        Open county
      </button>
    </form>
  );
}
