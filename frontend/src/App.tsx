import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import DashboardLayout from './layouts/DashboardLayout';
import AnalyticsPage from './pages/AnalyticsPage';
import DetectionHistoryPage from './pages/DetectionHistoryPage';
import ImageAnalysisPage from './pages/ImageAnalysisPage';
import LiveDetectionPage from './pages/LiveDetectionPage';
import OverviewPage from './pages/OverviewPage';
import RoadDamageMapPage from './pages/RoadDamageMapPage';
import SettingsPage from './pages/SettingsPage';
import VideoAnalysisPage from './pages/VideoAnalysisPage';

export default function App() {
  return (
    <Routes>
      <Route element={<DashboardLayout />}>
        <Route path="/" element={<OverviewPage />} />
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
  );
}
