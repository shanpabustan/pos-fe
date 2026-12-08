// Example: the 404 screen inside the app shell (the real 404 is app/not-found.tsx).
import NotFound from "@/shared/ui/NotFound";

export default function NotFoundExamplePage() {
	return <NotFound fullPage={false} message="Oops! The page you're looking for doesn't exist or has been moved." />;
}
