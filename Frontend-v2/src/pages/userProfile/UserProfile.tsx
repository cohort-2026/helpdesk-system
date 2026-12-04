import { useEffect, useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";

import { Avatar, AvatarFallback } from "#components/ui/avatar";
import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#components/ui/card";
import { Input } from "#components/ui/input";
import { Label } from "#components/ui/label";
import { useAuth } from "#context/AuthContext";
import { useUsers } from "#context/UsersContext";

/* ---------- Settings ---------- */

// The fields I expect on your user. If one is missing in your AuthContext,
// that row just shows a dash. Change the names below to match yours.
type ProfileUser = {
  name?: string;
  surname?: string;
  email?: string;
  role?: string;
  department_name?: string;
  created_at?: string;
};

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

/* ---------- A password box with an eye to show or hide it ---------- */

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  invalid?: boolean;
}) {
  const [show, setShow] = useState(false);

  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setShow((now) => !now)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/* ---------- Page ---------- */

export default function Profile() {
  // From your old page: the logged-in user, and the functions that save changes
  const { user, checkAuth, updateAuthUser } = useAuth();
  const {
    updateUser,
    actionLoading,
    error: userContextError,
    clearError,
  } = useUsers();

  const person = (user ?? {}) as ProfileUser;

  // Refresh the user's details when the page opens (same as your old page)
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const nameFromUser = `${person.name ?? ""} ${person.surname ?? ""}`.trim();
  const initials =
    `${person.name?.[0] ?? ""}${person.surname?.[0] ?? ""}`.toUpperCase() || "?";
  const memberSince = person.created_at
    ? new Date(person.created_at).toLocaleDateString("en-ZA", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "-";

  // Errors: one from this page, one from the server. Each is shown
  // only under the part of the page the person was using.
  const [lastAction, setLastAction] = useState<"name" | "password" | null>(null);
  const [formError, setFormError] = useState("");
  const shownError = formError || userContextError;
  const nameErrorText = lastAction === "name" ? shownError : "";
  const passwordErrorText = lastAction === "password" ? shownError : "";

  /* --- Editing the name --- */
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const fullName = nameFromUser;

  function startEditing() {
    setDraftName(fullName);
    setFormError("");
    clearError();
    setEditing(true);
  }

  function cancelEditing() {
    setFormError("");
    clearError();
    setEditing(false);
  }

  async function saveName() {
    setLastAction("name");
    setFormError("");
    clearError();

    const userId = user?.user_id || user?.id;
    if (!userId) {
      setFormError("Unable to locate your user ID. Please sign in again.");
      return;
    }

    // Your server keeps first name and surname apart:
    // the first word is the name, everything after it is the surname
    const parts = draftName.trim().split(/\s+/);
    const newName = parts[0] ?? "";
    const newSurname = parts.slice(1).join(" ");
    if (!newName || !newSurname) {
      setFormError("Please enter your first name and surname.");
      return;
    }

    const updatedUser = await updateUser(userId, {
      name: newName,
      surname: newSurname,
    });

    if (updatedUser) {
      // Update the name everywhere else on the screen too
      updateAuthUser({
        name: updatedUser.name,
        surname: updatedUser.surname,
      });
      setEditing(false);
    }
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

  async function updatePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!canUpdate) return;

    setLastAction("password");
    setFormError("");
    setPasswordMessage("");
    clearError();

    const userId = user?.user_id || user?.id;
    if (!userId) {
      setFormError("Unable to locate your user ID. Please sign in again.");
      return;
    }

    // Same as your old page: send the name, surname and the new password
    const updatedUser = await updateUser(userId, {
      name: person.name ?? "",
      surname: person.surname ?? "",
      password: newPassword,
    });

    if (updatedUser) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Password updated.");
    }
  }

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
        {/* Left side: details */}
        <div className="lg:col-span-3">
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
                    {person.department_name ? `${person.department_name} · ` : ""}
                    {person.role ?? ""}
                  </p>
                </div>
                <Badge className="bg-emerald-100 text-emerald-700">Active</Badge>
              </div>

              {/* Details list */}
              <DetailRow label="Full name">
                <div>
                  {editing ? (
                    <div className="flex items-center gap-2">
                      <Input
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        className="h-8"
                        aria-label="Full name"
                      />
                      <Button
                        size="sm"
                        onClick={saveName}
                        disabled={actionLoading}
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={cancelEditing}
                        disabled={actionLoading}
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
                  {nameErrorText && (
                    <p className="mt-1 text-xs text-red-600">{nameErrorText}</p>
                  )}
                </div>
              </DetailRow>

              <DetailRow label="Work email">
                <p>{person.email ?? "-"}</p>
                <p className="text-xs text-muted-foreground">
                  managed by your admin
                </p>
              </DetailRow>

              <DetailRow label="Role">{person.role ?? "-"}</DetailRow>
              <DetailRow label="Department">{person.department_name ?? "-"}</DetailRow>
              <DetailRow label="Member since">{memberSince}</DetailRow>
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
                  <PasswordInput
                    id="current-password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(value) => {
                      setCurrentPassword(value);
                      setPasswordMessage("");
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="new-password">New password</Label>
                  <PasswordInput
                    id="new-password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(value) => {
                      setNewPassword(value);
                      setPasswordMessage("");
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirm-password">Confirm new password</Label>
                  <PasswordInput
                    id="confirm-password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(value) => {
                      setConfirmPassword(value);
                      setPasswordMessage("");
                    }}
                    invalid={confirmPassword !== "" && !passwordsMatch}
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
                {passwordErrorText && (
                  <p className="text-sm text-red-600">{passwordErrorText}</p>
                )}

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!canUpdate || actionLoading}
                  >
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