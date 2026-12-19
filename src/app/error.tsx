"use client";
import { Button, Icon } from "@/components/ui";
export default function ErrorBoundary({ reset }: { reset: () => void }) { return (<div className="wrap page-root"> <h1 >This page didn’t load</h1> <div className="flex gap-3 p-4" role="alert"> <Icon name="warn" />
        <div><b>A source did not respond.</b><p>Try again in a moment.</p><Button variant="secondary" size="sm" type="button" onClick={reset}><Icon name="retry" size="sm" />Try again</Button></div></div></div>); }
