import React, { Suspense, lazy } from 'react';
import { MotionConfig } from 'motion/react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Skeleton } from './components/ui/Skeleton';
import DashboardLayout from './layouts/DashboardLayout';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const LiveDetectionPage = lazy(() => import('./pages/LiveDetectionPage'));
const ImageAnalysisPage = lazy(() => import('./pages/ImageAnalysisPage'));
const VideoAnalysisPage = lazy(() => import('./pages/VideoAnalysisPage'));
const RoadDamageMapPage = lazy(() => import('./pages/RoadDamageMapPage'));
const DetectionHistoryPage = lazy(() => import('./pages/DetectionHistoryPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function RouteFallback() {
  return (
    <div className="p-6 space-y-4">
      <Skeleton className="h-28 w-full" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<OverviewPage />} />
            <Route path="/live" element={<LiveDetectionPage />} />
            <Route path="/analyze/image" element={<ImageAnalysisPage />} />
            <Route path="/analyze/video" element={<VideoAnalysisPage />} />
            <Route path="/map" element={<RoadDamageMapPage />} />
            <Route path="/history" element={<DetectionHistoryPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </MotionConfig>
  );
}
