// app/(private)/[...slug]/page.tsx — every Back Office screen. The path is
// looked up in _screens/registry.tsx; unknown paths show the 404 panel.
import { ScreenRouter } from "../_screens/registry";

export default async function ScreenPage({ params }: PageProps<"/[...slug]">) {
	const { slug } = await params;
	return <ScreenRouter path={slug.join("/")} />;
}
