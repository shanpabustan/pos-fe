// app/(console)/_screens/registry.tsx — maps a console URL to its screen.
"use client";

import { ResourceScreen } from "@/shared/screens/ResourceScreen";
import NotFound from "@/shared/ui/NotFound";
import { ConsoleOverview } from "./Overview";
import { Provision } from "./Provision";
import { CONSOLE_RESOURCES } from "./resources";
import { TenantDetail } from "./TenantDetail";

export function ConsoleRouter({ path }: { path: string }) {
	if (path === "") return <ConsoleOverview />;
	if (path === "tenants/new") return <Provision />;
	const detail = /^tenants\/([^/]+)$/.exec(path);
	if (detail) return <TenantDetail key={detail[1]} id={detail[1]} />;
	const config = CONSOLE_RESOURCES[path];
	if (config) return <ResourceScreen key={path} config={config} />;
	return <NotFound fullPage={false} />;
}
