"use client";
import { Button } from "@/components/ui";

import { Icon } from "@/components/ui/Icon";

export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return (
    <div className="wrap">
      <h1 className="t-h1 pt">This page didn’t load</h1>
      <div className="alert" role="alert">
        <Icon name="warn" />
        <div>
          <b>A source did not respond.</b>
          <p>Try again in a moment.</p>
          <Button variant="secondary" size="sm" type="button" onClick={reset}>
            <Icon name="retry" size="sm" />
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
