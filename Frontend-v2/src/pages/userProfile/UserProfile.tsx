import { useState } from "react";
import { Check } from "lucide-react";

import { Avatar, AvatarFallback } from "#components/ui/avatar";
import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#components/ui/card";
import { Input } from "#components/ui/input";
import { Label } from "#components/ui/label";
import { Switch } from "#components/ui/switch";
import { useAuth } from "../../context/AuthContext";

/* ---------- Settings ---------- */

// The fields I expect on your user. If one is missing in your AuthContext,
// that row just shows a dash. Change the names below to match yours.
type ProfileUser = {
  name?: string;
  surname?: string;
  email?: string;
  role?: string;
  department?: string;
  createdAt?: string;
};

const notificationTypes = [
  { key: "replies", title: "Someone replies to my request", note: "Email and in-app" },
  { key: "status", title: "My request changes status", note: "Email and in-app" },
  { key: "weekly", title: "Weekly summary", note: "Monday 08:00" },
] as const;

/* ---------- One row in the details list ---------- */

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-4 border-b py-3 text-sm last:border-b-0">
      <span className="w-28 shrink-0 text-muted-foreground">{label}</span>
      <div className="flex-1">{children}</div>
    </div>
  );
}

/* ---------- Page ---------- */

export default function Profile() {
  const { user } = useAuth();
  const person = (user ?? {}) as ProfileUser;

  const nameFromUser = `${person.name ?? ""} ${person.surname ?? ""}`.trim();
  const initials =
    `${person.name?.[0] ?? ""}${person.surname?.[0] ?? ""}`.toUpperCase() || "?";
  const memberSince = person.createdAt
    ? new Date(person.createdAt).toLocaleDateString("en-ZA", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "-";

  /* --- Editing the name --- */
  const [savedName, setSavedName] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const fullName = savedName ?? nameFromUser;

  function startEditing() {
    setDraftName(fullName);
    setEditing(true);
  }

  function saveName() {
    if (draftName.trim().length < 2) return;
    // TODO: send the new name to your API here
    setSavedName(draftName.trim());
    setEditing(false);
  }

  /* --- Changing the password --- */
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");

  const rules = [
    { label: "At least 8 characters", ok: newPassword.length >= 8 },
    {
      label: "Upper- and lower-case letters",
      ok: /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword),
    },
    { label: "At least one number", ok: /\d/.test(newPassword) },
  ];
  const allRulesMet = rules.every((rule) => rule.ok);
  const passwordsMatch = newPassword === confirmPassword;
  const canUpdate =
    currentPassword !== "" &&
    allRulesMet &&
    confirmPassword !== "" &&
    passwordsMatch;

  function updatePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!canUpdate) return;
    // TODO: send currentPassword and newPassword to your API here
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordMessage("Password updated.");
  }

  /* --- Notification switches --- */
  const [notify, setNotify] = useState({
    replies: true,
    status: true,
    weekly: false,
  });

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold">Your profile</h1>
        <p className="text-sm text-muted-foreground">
          How you appear to the support team.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* Left side: details + notifications */}
        <div className="space-y-4 lg:col-span-3">
          <Card>
            <CardContent className="p-5">
              {/* Name and badge */}
              <div className="flex items-center gap-4 border-b pb-4">
                <Avatar className="size-12">
                  <AvatarFallback className="bg-emerald-600 text-base font-semibold text-white">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <p className="font-semibold">{fullName || "Your name"}</p>
                  <p className="text-xs text-muted-foreground">
                    {person.department ? `${person.department} · ` : ""}
                    {person.role ?? ""}
                  </p>
                </div>
                <Badge className="bg-emerald-100 text-emerald-700">Active</Badge>
              </div>

              {/* Details list */}
              <DetailRow label="Full name">
                {editing ? (
                  <div className="flex items-center gap-2">
                    <Input
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="h-8"
                      aria-label="Full name"
                    />
                    <Button size="sm" onClick={saveName}>
                      Save
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditing(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <span className="flex items-center gap-3">
                    {fullName || "-"}
                    <button
                      type="button"
                      onClick={startEditing}
                      className="text-xs font-medium text-indigo-600 hover:underline"
                    >
                      Edit
                    </button>
                  </span>
                )}
              </DetailRow>

              <DetailRow label="Work email">
                <p>{person.email ?? "-"}</p>
                <p className="text-xs text-muted-foreground">
                  managed by your admin
                </p>
              </DetailRow>

              <DetailRow label="Role">{person.role ?? "-"}</DetailRow>
              <DetailRow label="Department">{person.department ?? "-"}</DetailRow>
              <DetailRow label="Member since">{memberSince}</DetailRow>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Notifications</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {notificationTypes.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 border-t px-5 py-3"
                >
                  <div>
                    <Label htmlFor={item.key} className="text-sm">
                      {item.title}
                    </Label>
                    <p className="text-xs text-muted-foreground">{item.note}</p>
                  </div>
                  <Switch
                    id={item.key}
                    checked={notify[item.key]}
                    onCheckedChange={(on) =>
                      setNotify((now) => ({ ...now, [item.key]: on }))
                    }
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right side: change password */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Change password</CardTitle>
              <p className="text-xs text-muted-foreground">
                Same rules as everywhere else in Helpdesk.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={updatePassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="current-password">Current password</Label>
                  <Input
                    id="current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      setPasswordMessage("");
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="new-password">New password</Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setPasswordMessage("");
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirm-password">Confirm new password</Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setPasswordMessage("");
                    }}
                    aria-invalid={confirmPassword !== "" && !passwordsMatch}
                  />
                  {confirmPassword !== "" && !passwordsMatch && (
                    <p className="text-xs text-red-600">
                      The two passwords don&apos;t match.
                    </p>
                  )}
                </div>

                {/* The rules turn green as they are met */}
                <ul className="space-y-1 text-xs">
                  {rules.map((rule) => (
                    <li
                      key={rule.label}
                      className={`flex items-center gap-2 ${
                        rule.ok ? "text-emerald-700" : "text-muted-foreground"
                      }`}
                    >
                      <Check className="size-3.5" />
                      {rule.label}
                    </li>
                  ))}
                </ul>

                {passwordMessage && (
                  <p className="text-sm text-emerald-700">{passwordMessage}</p>
                )}

                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={!canUpdate}>
                    Update password
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
