import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Link,
} from '@tanstack/react-router';
import { type Period, periodSchema } from '../contract/numbers.ts';
import { ConsolePage, stateQuery } from './console.tsx';
import { nowQuery, numbersQuery, runsQuery } from './numbers.ts';

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  notFoundComponent: NotFound,
});

const consoleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  // A day is not in the address, and neither is what is no period.
  validateSearch: ({ period }: Record<string, unknown>): { period?: Period } => {
    const given = periodSchema.safeParse(period);
    return given.success && given.data !== 'day' ? { period: given.data } : {};
  },
  loaderDeps: ({ search: { period = 'day' } }) => ({ period }),
  // Starts the request as soon as the address matches, before React renders.
  // Not awaited: the page shows its own waiting and error states.
  loader: ({ context: { queryClient }, deps: { period } }) => {
    void queryClient.prefetchQuery(stateQuery);
    void queryClient.prefetchQuery(numbersQuery(period));
    void queryClient.prefetchQuery(nowQuery);
    void queryClient.prefetchQuery(runsQuery);
  },
  component: ConsolePage,
});

function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-5 py-12 sm:px-8">
      <h1 className="text-4xl font-semibold tracking-tight">Nothing here</h1>
      <p className="text-lg text-muted-foreground">This address does not lead anywhere.</p>
      <p>
        <Link to="/" className="font-medium underline underline-offset-4">
          Back to the start
        </Link>
      </p>
    </main>
  );
}

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree: rootRoute.addChildren([consoleRoute]),
    context: { queryClient },
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
