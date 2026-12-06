import { CheckCircle2 } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import { useSelector } from "react-redux";
import { selectUser } from "@/store/userSlice";
import { useQuery } from "@tanstack/react-query";
import { fetchRecruiterJobs } from "@/lib/jobs-api";
import { Badge } from "./ui/badge";
import { Link, useNavigate } from "react-router";

const formatDate = (dateString: string): string => {
  if (!dateString) return "";
  const date = new Date(dateString);
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = date.getUTCFullYear();
  return `${day}/${month}/${year}`;
};

function capitalizeFirstLetter(word: string): string {
  if (!word) return "";
  return word.charAt(0).toUpperCase() + word.slice(1);
}

const RecruiterDashboard = () => {
  const user = useSelector(selectUser);
  const navigate = useNavigate();

  const {
    data: jobs,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["recruiterJobs", user.id],
    queryFn: () => fetchRecruiterJobs(user.id),
    enabled: !!user.id,
  });

  const handleRowClick = (jobId: string) => {
    navigate(`/dashboard/applicants/${jobId}`);
  };

  return (
    <div className="px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-6">
        <h1 className="text-h2 text-foreground">Dashboard</h1>
        <p className="text-body-sm mt-1 text-muted-foreground">Roles you are screening, and how they are performing.</p>
      </div>
      <div className="flex flex-col gap-6 xl:flex-row">
        <div className="min-w-0 xl:w-[70%]">
          <div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Job Title</TableHead>
                  <TableHead className="hidden sm:table-cell">Date Posted</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden md:table-cell">Applicants</TableHead>
                  <TableHead className="hidden lg:table-cell">Top Match(%)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6">
                      <div
                        role="status"
                        aria-live="polite"
                        className="mx-auto flex max-w-md flex-col gap-3"
                      >
                        <span className="sr-only">Loading roles</span>
                        <div className="h-4 w-full animate-pulse rounded-md bg-muted" />
                        <div className="h-4 w-4/5 animate-pulse rounded-md bg-muted" />
                        <div className="h-4 w-3/5 animate-pulse rounded-md bg-muted" />
                      </div>
                    </TableCell>
                  </TableRow>
                ) : isError ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-4 text-center text-destructive"
                    >
                      Error fetching jobs:{" "}
                      {error instanceof Error
                        ? error.message
                        : "An unknown error occurred"}
                    </TableCell>
                  </TableRow>
                ) : jobs && jobs.length > 0 ? (
                  jobs.map((job) => (
                    <TableRow
                      key={job.created_at}
                      onClick={() => {
                        handleRowClick(job.id);
                      }}
                      className="cursor-pointer"
                    >
                      <TableCell className="whitespace-normal font-medium">{job.job_title}</TableCell>
                      <TableCell className="hidden sm:table-cell">{formatDate(job.created_at)}</TableCell>
                      <TableCell>
                        <Badge variant={job.job_status === "active" ? "active" : "secondary"}>
                          {job.job_status === "active" ? (
                            <CheckCircle2 className="size-3.5" />
                          ) : null}
                          {capitalizeFirstLetter(job.job_status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{job.applicants_count}</TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {job.top_match ? (job.top_match * 100).toFixed(2) : 0}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-4">
                      No roles yet.{" "}
                      <Link to="/dashboard/screenings/new" className="font-semibold text-purple">
                        New screening
                      </Link>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
        <div className="w-full xl:w-[30%]">
          <div className="max-h-[414px] h-auto overflow-y-auto border border-border rounded-3xl p-8 bg-card shadow-sm">
            <h2 className="text-h3">Notifications</h2>
            <p className="mt-6 text-muted-foreground">
              No notifications yet.
            </p>
          </div>
          {/* <div className="mt-6.5 py-4 px-8 border-2 border-[rgba(229,229,229,1)] rounded-4xl bg-white">
            <h2 className="text-black text-2xl font-semibold">AI Chatbot</h2>
            <div className="mt-6 relative">
              <Input
                type="text"
                className="rounded-[26px] pl-15"
                placeholder="Ask.."
              />
              <div className="absolute top-1/2 -translate-y-1/2 left-4">
                <img src={chatbot} alt="" />
              </div>
            </div>
          </div> */}
        </div>
      </div>
    </div>
  );
};

export default RecruiterDashboard;
