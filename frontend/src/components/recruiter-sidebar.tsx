import { NavLink } from "react-router";
import { LayoutGrid, LogOut, Users } from "lucide-react";
import { Button } from "./ui/button";
import { useSelector } from "react-redux";
import { selectUser } from "@/store/userSlice";
import { useQuery } from "@tanstack/react-query";
import { fetchRecruiterJobs } from "@/lib/jobs-api";
import { useLogout } from "@/hooks/use-logout";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/utils";

const iconClass = "size-5 shrink-0";

const RecruiterSidebar = () => {
  const user = useSelector(selectUser);
  const { logout, isLoggingOut } = useLogout();
  const { data: jobs } = useQuery({
    queryKey: ["recruiterJobs", user.id],
    queryFn: () => fetchRecruiterJobs(user.id),
    enabled: !!user.id,
  });

  const firstJobId = jobs && jobs.length > 0 ? jobs[0].id : "";

  const itemClass = (isActive: boolean) =>
    cn(
      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
      isActive
        ? "bg-purple/10 font-semibold text-purple"
        : "text-foreground hover:bg-muted"
    );

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 flex h-14 items-center justify-between gap-2 border-b border-border bg-background px-3 md:hidden">
        <Logo variant="icon" className="sm:hidden" />
        <Logo className="hidden gap-2 sm:inline-flex [&_img]:size-7 [&_span]:text-base" />
        <nav className="flex items-center gap-1">
          <NavLink to="/dashboard" end aria-label="Dashboard" className={({ isActive }) => cn("inline-flex size-10 items-center justify-center rounded-lg", isActive ? "bg-purple/10 text-purple" : "text-foreground")}>
            <LayoutGrid className={iconClass} />
          </NavLink>
          <NavLink to={`/dashboard/applicants/${firstJobId}`} end aria-label="Applicants" className={({ isActive }) => cn("inline-flex size-10 items-center justify-center rounded-lg", isActive ? "bg-purple/10 text-purple" : "text-foreground")}>
            <Users className={iconClass} />
          </NavLink>
          <Button variant="primary" size="sm" asChild>
            <NavLink to="/dashboard/screenings/new">New</NavLink>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={logout}
            disabled={isLoggingOut}
            aria-label={isLoggingOut ? "Logging out" : "Log out"}
          >
            <LogOut className="size-5 text-destructive" />
          </Button>
        </nav>
      </header>

      <aside className="fixed inset-y-0 left-0 z-50 hidden w-60 flex-col border-r border-border bg-background px-4 md:flex">
        <div className="pt-6">
          <Logo className="gap-2 [&_img]:size-7 [&_span]:text-base" />
        </div>
        <nav className="mt-8 flex flex-1 flex-col">
          <NavLink to="/dashboard" end>
            {({ isActive }) => (
              <span className={itemClass(isActive)}>
                <LayoutGrid className={iconClass} />
                Dashboard
              </span>
            )}
          </NavLink>
          <NavLink to={`/dashboard/applicants/${firstJobId}`} end className="mt-1">
            {({ isActive }) => (
              <span className={itemClass(isActive)}>
                <Users className={iconClass} />
                Applicants
              </span>
            )}
          </NavLink>
          <Button variant="primary" size="md" className="mt-8 w-full" asChild>
            <NavLink to="/dashboard/screenings/new">New screening</NavLink>
          </Button>
        </nav>
        <Button
          type="button"
          variant="ghost"
          className="mb-6 w-full justify-start text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={logout}
          loading={isLoggingOut}
        >
          {isLoggingOut ? null : <LogOut className="size-5" />}
          {isLoggingOut ? "Logging out..." : "Log out"}
        </Button>
      </aside>
    </>
  );
};

export default RecruiterSidebar;
