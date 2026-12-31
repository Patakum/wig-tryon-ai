'use client';

import { useEffect, useRef } from 'react';
import axios from 'axios';

// Counted from the browser so that link prefetching never adds views.
export default function WigViewTracker({ wigId }: { wigId: string }) {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;

    axios
      .post(`/api/wigs/${encodeURIComponent(wigId)}/view`)
      // A missed view must never disturb the page.
      .catch(() => {});
  }, [wigId]);

  return null;
}
