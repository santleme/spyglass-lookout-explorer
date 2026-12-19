import "@openuidev/react-ui/styles/index.css";

import ExplorerChat from "@/components/explorer-chat";
import { isDemoReadonly } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function Page() {
  return <ExplorerChat demoReadonly={isDemoReadonly()} />;
}
