import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { toast } from "sonner";
import CvDropzone from "@/components/cv-dropzone";
import FieldError from "@/components/field-error";
import ScreeningProgress from "@/components/screening-progress";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getApiErrorMessage } from "@/lib/api-error";
import { createScreening } from "@/lib/screenings-api";
import { selectUser } from "@/store/userSlice";
import { useSelector } from "react-redux";

const START_FAILED =
  "Could not start this screening. Your job description and CVs are still here. Try again.";

const DESCRIPTION_ERROR_ID = "role-error";
const FILES_ERROR_ID = "cv-error";
const FORM_ERROR_ID = "screening-error";

function startFailure(error: unknown): { description: string; files: string; form: string } {
  const specific = axios.isAxiosError(error) && error.response && error.response.status < 500
    ? getApiErrorMessage(error, "")
    : "";
  if (!specific || /internal server error/i.test(specific)) {
    return { description: "", files: "", form: START_FAILED };
  }
  if (/job description/i.test(specific)) {
    return { description: specific, files: "", form: "" };
  }
  return { description: "", files: specific, form: "" };
}

export default function NewScreening() {
  const user = useSelector(selectUser);
  const queryClient = useQueryClient();
  const submitLock = useRef(false);
  const [role, setRole] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [descriptionError, setDescriptionError] = useState("");
  const [filesError, setFilesError] = useState("");
  const [formError, setFormError] = useState("");
  const [created, setCreated] = useState<{ jobId: string; batchId: string } | null>(null);
  const started = submitting || created !== null;

  const reset = () => {
    submitLock.current = false;
    setRole("");
    setFiles([]);
    setDescriptionError("");
    setFilesError("");
    setFormError("");
    setCreated(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitLock.current || created) return;
    const missingDescription = !role.trim() ? "Enter a job description." : "";
    const missingFiles = files.length === 0 ? "Add at least one CV." : "";
    setDescriptionError(missingDescription);
    setFilesError(missingFiles);
    setFormError("");
    if (missingDescription || missingFiles) return;

    submitLock.current = true;
    setSubmitting(true);
    try {
      const result = await createScreening(role.trim(), files);
      setCreated({ jobId: result.job_id, batchId: result.batch_id });
      setFiles([]);
      await queryClient.invalidateQueries({ queryKey: ["recruiterJobs", user.id] });
      toast.success("Screening started.");
    } catch (submitError) {
      submitLock.current = false;
      const failure = startFailure(submitError);
      setDescriptionError(failure.description);
      setFilesError(failure.files);
      setFormError(failure.form);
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
          Job description
        </label>
        <Textarea
          id="role"
          value={role}
          onChange={(event) => {
            setRole(event.target.value);
            setDescriptionError("");
            setFormError("");
          }}
          placeholder="Senior Node.js developer. 5+ years with Node and TypeScript, PostgreSQL, AWS. Remote, Lagos time zone."
          className="mt-2 min-h-40 bg-card"
          disabled={started}
          aria-invalid={!!descriptionError}
          aria-describedby={descriptionError ? DESCRIPTION_ERROR_ID : undefined}
        />
        <FieldError id={DESCRIPTION_ERROR_ID} message={descriptionError} />
        <div className="mt-6">
          <CvDropzone
            files={files}
            onChange={(next) => {
              setFiles(next);
              setFilesError("");
              setFormError("");
            }}
            disabled={started}
            invalid={!!filesError}
            describedBy={filesError ? FILES_ERROR_ID : undefined}
          />
          <FieldError id={FILES_ERROR_ID} message={filesError} />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button type="submit" variant="primary" size="md" loading={submitting} disabled={started}>
            {submitting ? "Starting..." : "Start screening"}
          </Button>
          {created ? (
            <Button type="button" variant="outline" size="md" onClick={reset}>
              Start another screening
            </Button>
          ) : null}
        </div>
        <p className="text-body-sm mt-3 max-w-2xl text-muted-foreground">
          Starting a screening scores these CVs. Progress shows on this page, then you can open the ranked shortlist.
        </p>
        {formError ? (
          <p id={FORM_ERROR_ID} role="alert" className="text-body-sm mt-3 text-destructive">
            {formError}
          </p>
        ) : null}
      </form>
      {created && (
        <div className="max-w-3xl">
          <ScreeningProgress jobId={created.jobId} batchId={created.batchId} showRoleLink />
        </div>
      )}
    </div>
  );
}
