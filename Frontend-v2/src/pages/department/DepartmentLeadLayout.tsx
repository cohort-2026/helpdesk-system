import { Outlet } from "react-router";
import {
  House,
  ListOrdered,
  CheckSquare,
  Users as UsersIcon,
  BarChart3,
  Zap,
} from "lucide-react";
import Sidebar, { type NavItem } from "#components/Sidebar";

export const departmentLeadNavItems: NavItem[] = [
  { label: "Overview", icon: House, href: "/department-lead" },
  {
    label: "Ticket Queue",
    icon: ListOrdered,
    href: "/department-lead/ticket-queue",
  },
  { label: "Approvals", icon: CheckSquare, href: "/department-lead/approvals" },
  { label: "Team & Agents", icon: UsersIcon, href: "/department-lead/team" },
  { label: "Macros", icon: Zap, href: "/department-lead/macros" },
  { label: "Reports", icon: BarChart3, href: "/department-lead/reports" },
];

export default function DepartmentLeadLayout() {
  return (
    <div className="flex h-screen overflow-hidden bg-white">
      <Sidebar navItems={departmentLeadNavItems} userRole="Department Lead" />
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
