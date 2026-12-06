import { Outlet } from "react-router";
import RecruiterSidebar from "./recruiter-sidebar";

const DashboardLayout = () => {
  return (
    <div className="min-h-screen bg-muted md:pl-60">
      <RecruiterSidebar />
      <div className="min-h-screen pt-14 md:pt-0">
        <Outlet />
      </div>
    </div>
  );
};

export default DashboardLayout;
