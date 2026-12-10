'use client';

import { ModuleRoute } from '@/routes/guards';
import ConsoleOrdersPage from '@/features/console/pages/ConsoleOrdersPage';

export default function Route() {
  return (
    <ModuleRoute module="orders">
      <ConsoleOrdersPage />
    </ModuleRoute>
  );
}
