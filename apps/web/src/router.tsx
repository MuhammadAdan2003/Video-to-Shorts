import {
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { RootLayout } from './routes/RootLayout.js';
import { DashboardPage } from './routes/DashboardPage.js';
import { AllShortsPage } from './routes/AllShortsPage.js';
import { VideoGalleryPage } from './routes/VideoGalleryPage.js';
import { PresetsPage } from './routes/PresetsPage.js';
import { SettingsPage } from './routes/SettingsPage.js';

const rootRoute = createRootRoute({
  component: RootLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: DashboardPage,
});

const allShortsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/shorts',
  component: AllShortsPage,
});

const videoGalleryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/videos/$videoId',
  component: VideoGalleryPage,
});

const presetsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/presets',
  component: PresetsPage,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: SettingsPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  allShortsRoute,
  videoGalleryRoute,
  presetsRoute,
  settingsRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
