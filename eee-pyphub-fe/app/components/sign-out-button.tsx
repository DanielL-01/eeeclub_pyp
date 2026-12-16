"use client";

import { clearSession } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return (
    <Button variant="ghost" size="sm" onClick={clearSession}>
      Sign out
    </Button>
  );
}
