import { Inbox, LogOut } from "lucide-react";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { cn } from "#lib/utils";
import { Link, useLocation, useNavigate } from "react-router";
import { useAuth } from "#context/AuthContext";

const navItems = [
  { label: "My requests", href: "/employee/my-requests" },
  { label: "New request", href: "/employee/submit-request" },
];

export default function EmployeeHeader({ initials = "LM" }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Use the logged-in person's initials. If they are not there yet, use the one passed in.
  const fromUser =
    `${user?.name?.[0] ?? ""}${user?.surname?.[0] ?? ""}`.toUpperCase();
  const shownInitials = fromUser || initials;

  const onProfilePage = location.pathname === "/employee/profile";

  return (
    <header className="border-b bg-white">
      <div className="flex h-14 items-center gap-6 px-6">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Inbox className="size-4" />
          </div>
          <div className="leading-tight">
            <p className="text-xs font-semibold text-slate-900">Helpdesk</p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex items-center gap-1" aria-label="Main">
          {navItems.map((item) => {
            // The address in the browser decides which item is highlighted
            const isActive = location.pathname.startsWith(item.href);
            return (
              <Link
                key={item.label}
                to={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex h-8 items-center rounded-md px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                  isActive && "bg-slate-100 font-semibold text-slate-900",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right side */}
        <div className="ml-auto flex items-center gap-3">
          {/* The round initials now open the profile page */}
          <Link
            to="/employee/profile"
            aria-label="Your profile"
            className={cn(
              "rounded-full",
              onProfilePage && "ring-2 ring-indigo-600 ring-offset-2",
            )}
          >
            <Avatar className="size-8">
              <AvatarFallback className="bg-emerald-700 text-[11px] font-semibold text-white">
                {shownInitials}
              </AvatarFallback>
            </Avatar>
          </Link>

          <button
            type="button"
            onClick={() => {
              void logout().then(() => navigate("/", { replace: true }));
            }}
            className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
          >
            <LogOut className="size-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}