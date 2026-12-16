'use client';

import { ModuleRoute } from '@/routes/guards';
import ConsoleOrderDetailPage from '@/features/console/pages/ConsoleOrderDetailPage';

export default function Route() {
  return (
    <ModuleRoute module={['orders','finance']}>
      <ConsoleOrderDetailPage />
    </ModuleRoute>
  );
}
