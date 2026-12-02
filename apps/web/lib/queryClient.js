'use client';

// TanStack Query, per CLAUDE.md's stack: server state lives here, not in
// component state or context.
//
// One client per browser tab, created lazily inside the provider rather than at
// module scope, so a server render never shares a cache between two visitors.

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // A 401 or 422 is an answer, not a fault worth asking again. Only a
        // dropped connection (status 0) earns one retry.
        retry: (failureCount, error) => error?.status === 0 && failureCount < 1,
        refetchOnWindowFocus: false,
        staleTime: 30_000,
      },
      mutations: {
        // Never retried: a mutation here sends an email or burns a token.
        retry: false,
      },
    },
  });
}

export function QueryProvider({ children }) {
  const [client] = useState(makeQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
