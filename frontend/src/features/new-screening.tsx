import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import CvDropzone from "@/components/cv-dropzone";
import ScreeningProgress from "@/components/screening-progress";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getApiErrorMessage } from "@/lib/api-error";
import { createScreening } from "@/lib/screenings-api";
import { selectUser } from "@/store/userSlice";
import { useSelector } from "react-redux";

export default function NewScreening() {
  const user = useSelector(selectUser);
  const queryClient = useQueryClient();
  const [role, setRole] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ jobId: string; batchId: string } | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!role.trim()) {
      setError("Enter a role title or paste a job description.");
      return;
    }
    if (files.length === 0) {
      setError("Add at least one CV.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const result = await createScreening(role.trim(), files);
      setCreated({ jobId: result.job_id, batchId: result.batch_id });
      setFiles([]);
      await queryClient.invalidateQueries({ queryKey: ["recruiterJobs", user.id] });
      toast.success("Screening started.");
    } catch (submitError) {
      setError(getApiErrorMessage(submitError, "Could not start that screening."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="px-4 py-6 sm:px-6 sm:py-10">
      <h1 className="text-h2 text-foreground">New screening</h1>
      <p className="text-body mt-2 max-w-2xl text-muted-foreground">
        Paste a job description or a short line, such as “Senior Node developer, 5+ years”, and drop the CVs here. Shortlistly scores each CV. You make the final call.
      </p>
      <form className="mt-8 max-w-3xl" onSubmit={submit}>
        <label htmlFor="role" className="text-label text-foreground">
          Role
        </label>
        <Textarea
          id="role"
          value={role}
          onChange={(event) => setRole(event.target.value)}
          placeholder="Senior Node developer, 5+ years"
          className="mt-2 min-h-40 bg-card"
          disabled={submitting}
        />
        <div className="mt-6">
          <CvDropzone files={files} onChange={setFiles} disabled={submitting} />
        </div>
        {error && <p className="text-body-sm mt-3 text-destructive">{error}</p>}
        <Button type="submit" variant="primary" size="md" className="mt-6" loading={submitting}>
          {submitting ? "Starting..." : "Start screening"}
        </Button>
      </form>
      {created && (
        <div className="max-w-3xl">
          <ScreeningProgress jobId={created.jobId} batchId={created.batchId} showRoleLink />
        </div>
      )}
    </div>
  );
}
