// app/(private)/_screens/registry.tsx — maps a URL path to its screen.
// Most screens are a ResourceConfig (see resources.tsx); the rest are custom
// components. To add a page: add it here, then to shared/layout/navigation.ts.
"use client";

import type { ReactNode } from "react";
import { ResourceScreen } from "@/shared/screens/ResourceScreen";
import NotFound from "@/shared/ui/NotFound";
import { Dashboard } from "./custom/Dashboard";
import { FloorPlan } from "./custom/FloorPlan";
import { Imports } from "./custom/Imports";
import { NoModules } from "./custom/NoModules";
import { OrgTree } from "./custom/OrgTree";
import { PriceCheck } from "./custom/PriceCheck";
import { SiteProducts } from "./custom/SiteProducts";
import { FeatureModules, SettingsKeys, TenantProfile } from "./custom/Settings";
import { SuggestedOrders } from "./custom/SuggestedOrders";
import { Terminals } from "./custom/Terminals";
import { RESOURCES } from "./resources";

const CUSTOM: Record<string, () => ReactNode> = {
	dashboard: () => <Dashboard />,
	account: () => <NoModules />,
	"pricing/price-check": () => <PriceCheck />,
	"catalog/site-products": () => <SiteProducts />,
	"purchasing/suggested-orders": () => <SuggestedOrders />,
	"organisation/units": () => <OrgTree />,
	"organisation/terminals": () => <Terminals />,
	"fnb/floor": () => <FloorPlan />,
	"integrations/imports": () => <Imports />,
	"settings/tenant": () => <TenantProfile />,
	"settings/features": () => <FeatureModules />,
	"settings/keys": () => <SettingsKeys />,
};

export function ScreenRouter({ path }: { path: string }) {
	const custom = CUSTOM[path];
	if (custom) return <>{custom()}</>;
	const config = RESOURCES[path];
	if (config) return <ResourceScreen key={path} config={config} />;
	return <NotFound fullPage={false} />;
}
