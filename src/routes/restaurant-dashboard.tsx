import { createFileRoute } from "@tanstack/react-router";

import { RestaurantWorkspaceDashboard } from "@/components/restaurant/restaurant-workspace-dashboard";
import { createPageHead } from "@/lib/seo";

export const Route = createFileRoute("/restaurant-dashboard")({
  head: () =>
    createPageHead({
      title: { ar: "بوابة المطعم | ذوقلي", en: "Restaurant portal | DAWQLY" },
      description: {
        ar: "لوحة تشغيل لإدارة أقسام المطعم ووجباته ضمن صلاحيات حسابك.",
        en: "A restaurant workspace for managing menu categories and items within your account role.",
      },
    }),
  component: RestaurantDashboardPage,
});

function RestaurantDashboardPage() {
  return <RestaurantWorkspaceDashboard />;
}
