import UserProfile from "@/pages/userProfile/UserProfile";
import { AgentSidebar } from "./agentsidebar";

export default function AgentProfile() {
  return (
    <div className="flex h-screen">
      <AgentSidebar activePath="/agent/profile" />
      <main className="flex-1 overflow-y-auto">
        <UserProfile />
      </main>
    </div>
  );
}
