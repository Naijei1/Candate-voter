"use client";
import { Button, Select } from "@/components/ui";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";

export function CountyJump({ counties, initial, label = "County" }: { counties: Array<{ name: string; slug: string; }>; initial?: string; label?: string; }) {
  const id = useId();
  const router = useRouter();
  const [slug, setSlug] = useState(initial ?? counties[0]?.slug ?? "");
  return (
    <form
      className="cj flex flex-wrap items-end gap-[12px]"
      onSubmit={(event) => {
        event.preventDefault();
        if (slug) router.push(`/local/${slug}`);
      }}
    >
      <div className="field flex flex-col gap-[6px]">
        <Select
          label={label}
          id={id}
          value={slug}
          onChange={(value) => setSlug(value)}
          options={[...counties.map((county) => ({ value: county.slug, label: `${county.name} County` }))]}
        />
      </div>
      <Button variant="primary" type="submit">Open county</Button>
    </form>
  );
}
