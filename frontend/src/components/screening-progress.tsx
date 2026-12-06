import { useState } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/lib/api-error";
import { fetchUploadBatch, retryUploadBatch, type UploadBatch } from "@/lib/screenings-api";
import { Button } from "./ui/button";

type ScreeningProgressProps = {
  jobId: string;
  batchId: string;
  showRoleLink?: boolean;
};

function isRunning(status: UploadBatch["status"] | undefined): boolean {
  return status === "pending" || status === "processing";
}

export default function ScreeningProgress({ jobId, batchId, showRoleLink }: ScreeningProgressProps) {
  const queryClient = useQueryClient();
  const [retrying, setRetrying] = useState(false);
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["upload-batch", jobId, batchId],
    queryFn: () => fetchUploadBatch(jobId, batchId),
    refetchInterval: (query) => (isRunning(query.state.data?.status) ? 5000 : false),
  });

  const retry = async () => {
    setRetrying(true);
    try {
      await retryUploadBatch(jobId, batchId);
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ["role-screenings", jobId], exact: true }),
      ]);
      toast.success("Failed CVs queued again.");
    } catch (retryError) {
      toast.error(getApiErrorMessage(retryError, "Could not retry those CVs."));
    } finally {
      setRetrying(false);
    }
  };

  const shortlist = showRoleLink ? (
    <p className="mt-4 text-sm">
      <Link to={`/dashboard/applicants/${jobId}`} className="font-semibold text-purple">
        View the ranked shortlist
      </Link>
    </p>
  ) : null;

  if (isError) {
    return (
      <div className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-sm" role="alert">
        <p>{getApiErrorMessage(error, "Could not check this upload.")}</p>
        <Button type="button" className="mt-3" onClick={() => queryClient.invalidateQueries({ queryKey: ["upload-batch", jobId, batchId] })}>
          Try again
        </Button>
        {shortlist}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-sm" role="status">
        <p>Checking upload progress...</p>
        {shortlist}
      </div>
    );
  }

  const running = isRunning(data.status);

  return (
    <div className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-sm" role="status">
      <p className="text-h4 text-foreground">
        {running ? "Scoring CVs..." : "Upload finished"}
      </p>
      <p className="text-body-sm mt-2 text-muted-foreground">
        {data.processed_files} processed, {data.failed_files} failed, {data.skipped_files} skipped, out of {data.total_files}.
      </p>
      <ul className="mt-4 flex flex-col gap-2">
        {data.files.map((file) => (
          <li key={file.id} className="flex items-start justify-between gap-3 text-sm">
            <span className="text-foreground">{file.filename}</span>
            <span className="text-right text-muted-foreground">
              <span className="capitalize">{file.status}</span>
              {file.reason ? <span className="block text-xs">{file.reason}</span> : null}
            </span>
          </li>
        ))}
      </ul>
      {data.failed_files > 0 && (
        <Button type="button" className="mt-4" loading={retrying} onClick={retry}>
          {retrying ? "Retrying..." : "Retry failed CVs"}
        </Button>
      )}
      {shortlist}
    </div>
  );
}
