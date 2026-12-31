"use client";

import { Unavailable } from "@/components/unavailable";

export default function LinkError({ retry }: { error: unknown; retry: () => void }) {
  return <Unavailable retry={retry} />;
}
