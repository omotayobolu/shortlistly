import { Outlet } from "react-router";
import RecruiterSidebar from "./recruiter-sidebar";

const DashboardLayout = () => {
  return (
    <div className="w-full min-h-screen h-full flex flex-row bg-[rgba(245,247,251,1)] font-inter">
      <RecruiterSidebar />
      <div className="w-[85%] ml-[15%]">
        <Outlet />
      </div>
    </div>
  );
};

export default DashboardLayout;
