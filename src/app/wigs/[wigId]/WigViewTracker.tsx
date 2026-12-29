'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';

// Counted from the browser so that link prefetching never adds views.
export default function WigViewTracker({ wigId }: { wigId: string }) {
  const router = useRouter();
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;

    axios
      .post(`/api/wigs/${encodeURIComponent(wigId)}/view`)
      .then(() => router.refresh())
      // A missed view must never disturb the page.
      .catch(() => {});
  }, [wigId, router]);

  return null;
}
