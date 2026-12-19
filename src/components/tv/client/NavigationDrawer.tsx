"use client";

import { Sheet, SheetTrigger } from "@/components/ui";
export function NavigationDrawer({
  children
}: {
  children: React.ReactNode;
}) {
  return <SheetTrigger label="Menu" icon="menu" className="only-m hidden">{({
    open,
    setOpen
  }) => <Sheet title="Menu" open={open} onClose={() => setOpen(false)}>{children}</Sheet>}
  </SheetTrigger>;
}
