import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function PlatformAdminHome() {
  const users: any[] = [];
  const tickets: any[] = [];

  const systemAdmins = users.filter((u) => u.role === "System Admin");
  const lockedAdmins = systemAdmins.filter((a) => a.status === "Locked").length;
  const activeUsers = users.filter((u) => u.status === "Active").length;

  const ticketsThisMonth = tickets.filter((t) => {
    const d = new Date(t.createdAt);
    const now = new Date();
    return (
      d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    );
  });

  return (
    <div className="space-y-6 p-6">
      <Alert>
        <AlertTitle>Platform Admin</AlertTitle>
      </Alert>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>System admins</CardDescription>
            <CardTitle className="text-2xl">{systemAdmins.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {lockedAdmins} locked out
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Total users</CardDescription>
            <CardTitle className="text-2xl">{users.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {activeUsers} active
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Tickets this month</CardDescription>
            <CardTitle className="text-2xl">
              {ticketsThisMonth.length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">storage —</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Uptime (30 days)</CardDescription>
            <CardTitle className="text-2xl">—</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              No monitoring data yet
            </p>
          </CardContent>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>System health</CardTitle>
            <CardDescription>Live status of Helpdesk</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm">Application</span>
              <Badge>-</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Database</span>
              <Badge>-</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Last incident</span>
              <span className="text-sm text-muted-foreground">-</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Audit log</CardTitle>
            <CardDescription>Latest admin actions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <Avatar>
                <AvatarFallback>SY</AvatarFallback>
              </Avatar>
              <div>
                <p className="text-sm font-medium">No admin actions yet</p>
                <p className="text-xs text-muted-foreground">
                  Actions will appear here when admins make changes
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
