import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Link,
  redirect,
} from '@tanstack/react-router';
import { type Period, periodSchema } from '../contract/numbers.ts';
import { ConsolePage, stateQuery } from './console.tsx';
import { nowQuery, numbersQuery, runsQuery } from './numbers.ts';
import { keepView, lastView, type ViewName, viewNameOf } from './view.ts';

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  notFoundComponent: NotFound,
});

const consoleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  // A day is not in the address, and neither is what is no period.
  validateSearch: (search: Record<string, unknown>): { view?: ViewName; period?: Period } => {
    const view = viewNameOf(search.view);
    const period = periodSchema.safeParse(search.period);
    return {
      ...(view && { view }),
      ...(period.success && period.data !== 'day' && { period: period.data }),
    };
  },
  // An address without a view opens with the one of last time. Only when the page opens:
  // another tab can have changed it since.
  beforeLoad: ({ cause, search }) => {
    if (!search.view && cause === 'enter' && lastView() === 'timeline') {
      throw redirect({ to: '/', search: { ...search, view: 'timeline' }, replace: true });
    }
    // A new period says nothing about the view.
    if (search.view || cause === 'enter') keepView(search.view ?? 'overview');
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
