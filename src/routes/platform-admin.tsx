import { createFileRoute } from "@tanstack/react-router";

import { PlatformAdminDashboard } from "@/components/admin/platform-admin-dashboard";
import { createPageHead } from "@/lib/seo";

export const Route = createFileRoute("/platform-admin")({
  head: () => {
    const metadata = createPageHead({
      title: { ar: "إدارة المنصة | ذوقلي", en: "Platform administration | DAWQLY" },
      description: {
        ar: "واجهة محمية لمراجعة المطاعم وإدارة ظهورها في منصة ذوقلي.",
        en: "A protected workspace for reviewing restaurants and managing their visibility on DAWQLY.",
      },
    });
    return {
      ...metadata,
      meta: [...metadata.meta, { name: "robots", content: "noindex,nofollow" }],
    };
  },
  component: PlatformAdminPage,
});

function PlatformAdminPage() {
  return <PlatformAdminDashboard />;
}
