'use client';

import axios from 'axios';
import { useEffect, useReducer, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createInitialFeedbackState,
  feedbackReducer,
} from '@/src/components/Feedback.reducer';
import { Button } from './ui/button';

export default function Feedback({
  id,
  initialMessage = '',
}: {
  id: string;
  initialMessage?: string;
}) {
  const router = useRouter();
  const [state, dispatch] = useReducer(
    feedbackReducer,
    initialMessage,
    createInitialFeedbackState,
  );
  const [hasSaved, setHasSaved] = useState(initialMessage !== '');
  const draftKey = `wig-feedback-draft:${id}`;

  // Restore a draft saved before the sign-in redirect. It is kept until the
  // feedback is actually submitted: signing in loads this page more than
  // once, and removing the draft on the first load lost it on the next.
  useEffect(() => {
    const draft = sessionStorage.getItem(draftKey);
    if (draft) {
      dispatch({ type: 'SET_MESSAGE', payload: draft });
    }
  }, [draftKey]);

  const handleSubmit = async () => {
    if (!state.message.trim()) return;

    dispatch({ type: 'SEND_START' });

    try {
      await axios.post('/api/feedback', {
        generationId: id,
        message: state.message,
      });

      dispatch({ type: 'SEND_SUCCESS' });
      setHasSaved(true);
      router.refresh();
      sessionStorage.removeItem(draftKey);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        try {
          sessionStorage.setItem(draftKey, state.message);
        } catch (storageError) {
          console.error('Unable to preserve feedback draft:', storageError);
          dispatch({
            type: 'SEND_ERROR',
            payload: 'כדי לשלוח משוב, עליך להתחבר למשתמש תחילה. הטיוטה שלך לא נשמרה.',
          });
          return;
        }

        router.push(`/login?next=${encodeURIComponent(`/result?id=${id}`)}`);
        return;
      }

      const message = axios.isAxiosError(error)
        ? (error.response?.data?.error?.message ?? 'נכשל בשליחת המשוב')
        : 'נכשל בשליחת המשוב';

      dispatch({ type: 'SEND_ERROR', payload: message });
    }
  };

  return (
    <div className="mt-6">
      <h2 className="text-lg mb-2">
        {hasSaved ? 'המשוב שלך' : 'השאר משוב'}
      </h2>

      <textarea
        value={state.message}
        onChange={(e) =>
          dispatch({ type: 'SET_MESSAGE', payload: e.target.value })
        }
        maxLength={1000}
        className="w-full border rounded p-2"
        placeholder="כתוב את חוות דעתך..."
      />

      <Button
        onClick={handleSubmit}
        disabled={state.sending}
        variant="default"
        className="mt-2 bg-secondary-foreground"
      >
        {state.sending ? 'שולח...' : hasSaved ? 'עדכון משוב' : 'שלח משוב'}
      </Button>

      {state.success && <p className="text-green-600 mt-2">המשוב נשמר!</p>}
      {state.error ? <p className="text-red-600 mt-2">{state.error}</p> : null}
    </div>
  );
}
