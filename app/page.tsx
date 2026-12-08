// "/" sends each signed-in user to their first permitted page. proxy.ts and the
// API client send signed-out visitors to /login.
import { Landing } from "@/shared/auth/Landing";

export default function HomePage() {
	return <Landing />;
}
