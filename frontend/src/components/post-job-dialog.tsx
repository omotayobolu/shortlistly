import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import CountrySelect from "./country-select";
import { Input } from "./ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Textarea } from "./ui/textarea";
import { X } from "lucide-react";
import { Button } from "./ui/button";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useSelector } from "react-redux";
import { selectUser } from "@/store/userSlice";
import { axiosInstance } from "@/lib/axios-instance";
import { useQueryClient } from "@tanstack/react-query";
interface PostJobDialogProps {
  openDialog: boolean;
  setOpenDialog: (open: boolean) => void;
}

interface JobDetails {
  jobTitle: string;
  location: string;
  workplaceType: string;
  jobDescription: string;
  skills: string[];
}

const PostJobDIalog = ({ openDialog, setOpenDialog }: PostJobDialogProps) => {
  const user = useSelector(selectUser);
  const [skill, setSkill] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [isPosting, setIsPosting] = useState(false);

  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    setValue,
    control,
    reset,
    formState: { errors },
  } = useForm<JobDetails>({
    mode: "onTouched",
  });

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && skill.trim()) {
      e.preventDefault();
      if (!skills.includes(skill.trim())) {
        setSkills((prev) => [...prev, skill.trim()]);
        setValue("skills", [...skills, skill.trim()]);
      }
      setSkill("");
    }
  };

  const removeSkill = (skillToRemove: string) => {
    const updatedSkills = skills.filter((s) => s !== skillToRemove);
    setSkills(updatedSkills);
    setValue("skills", updatedSkills);
  };

  const onsubmit = async (data: JobDetails) => {
    try {
      setIsPosting(true);
      const response = await axiosInstance.post(
        "/jobs/create-job",
        {
          recruiter_id: user.id,
          job_details: {
            job_title: data.jobTitle,
            location: data.location,
            work_type: data.workplaceType,
            job_description: data.jobDescription,
            required_skills: data.skills,
          },
        }
      );
      console.log("Job posted successfully:", response.data);
      queryClient.invalidateQueries({ queryKey: ["recruiterJobs", user.id] });
      reset();
      setSkills([]);
      setOpenDialog(false);
      setIsPosting(false);
    } catch (error) {
      console.error("Error posting job:", error);
      setIsPosting(false);
    }
  };

  return (
    <Dialog open={openDialog} onOpenChange={setOpenDialog}>
      <DialogContent
        style={{
          maxWidth: "800px",
          width: "auto",
          maxHeight: "90vh",
          height: "auto",
        }}
        className="!left-1/2 !-translate-x-1/2 z-50 max-w-full overflow-x-hidden overflow-y-auto lg:w-[800px]"
      >
        <DialogHeader>
          <DialogTitle>Post a New Job Opening</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onsubmit)} className="mt-9">
          <div className="flex flex-col items-stretch justify-center gap-6 sm:flex-row sm:gap-8">
            <div className="w-full sm:w-[345px]">
              <label
                className="text-label text-foreground"
                htmlFor="jobTitle"
              >
                Job Title
              </label>
              <Input
                {...register("jobTitle", { required: "Job title is required" })}
                name="jobTitle"
                id="jobTitle"
                placeholder="E.g. Product Designer"
                className={`${errors.jobTitle ? "border-red" : ""} mt-1.5`}
              />
              {errors.jobTitle && (
                <p className="text-body-sm mt-1 text-destructive">
                  {errors.jobTitle.message}
                </p>
              )}
            </div>
            <div className="w-full sm:w-[345px]">
              <label
                className="text-label text-foreground"
                htmlFor="location"
              >
                Location
              </label>
              <div className="mt-1.5">
                <Controller
                  name="location"
                  control={control}
                  rules={{ required: "Location is required" }}
                  render={({ field }) => (
                    <CountrySelect
                      id="location"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      invalid={!!errors.location}
                    />
                  )}
                />
              </div>
              {errors.location && (
                <p className="text-body-sm mt-1 text-destructive">
                  {errors.location.message}
                </p>
              )}
            </div>
          </div>
          <div className="mt-6">
            <label
              className="text-label text-foreground"
              htmlFor="workplaceType"
            >
              Workplace Type
            </label>
            <Controller
              name="workplaceType"
              control={control}
              rules={{ required: "Please select a workplace type." }}
              render={({ field }) => (
                <Select onValueChange={field.onChange} value={field.value}>
                  <SelectTrigger
                    className={`mt-1.5 w-full sm:w-[345px] ${
                      errors.workplaceType ? "border-red" : ""
                    } `}
                  >
                    <SelectValue placeholder="Select a workplace type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="onsite">Onsite</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                    <SelectItem value="remote">Remote</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
            {errors.workplaceType && (
              <p className="text-body-sm mt-1 text-destructive">
                {errors.workplaceType.message}
              </p>
            )}
          </div>
          <div className="mt-7.5">
            <label
              className="text-label text-foreground"
              htmlFor="jobDescription"
            >
              Job Description
            </label>
            <Textarea
              {...register("jobDescription", {
                required: "Job description is required",
              })}
              className={`mt-1.5 min-h-48 ${
                errors.jobDescription ? "border-destructive" : ""
              }`}
              placeholder="Write whatever details you would like to see in the perfect candidate"
            />
            {errors.jobDescription && (
              <p className="text-body-sm mt-1 text-destructive">
                {errors.jobDescription.message}
              </p>
            )}
          </div>
          <div className="mt-7.5">
            <label
              className="text-label text-foreground"
              htmlFor="skills"
            >
              Skills
            </label>
            <div className="flex flex-col items-start gap-3 sm:flex-row">
              <div>
                <Input
                  type="text"
                  value={skill}
                  onChange={(e) => setSkill(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Enter required skills"
                  className={`mt-1.5 w-full sm:w-[345px] ${
                    errors.skills ? "border-red" : ""
                  }`}
                />
                <p className="text-caption mt-1">
                  Press <strong>Enter</strong> to add a skill
                </p>
              </div>
              {skills.length > 0 && (
                <div className="flex flex-wrap gap-x-2 gap-y-4">
                  {skills.map((skill, index) => (
                    <Button
                      type="button"
                      key={index}
                      variant="secondary"
                      size="sm"
                      onClick={() => removeSkill(skill)}
                      className="rounded-full"
                    >
                      <X />
                      {skill}
                    </Button>
                  ))}
                </div>
              )}
            </div>
            {errors.skills && (
              <p className="text-body-sm mt-1 text-destructive">{errors.skills.message}</p>
            )}
          </div>
          <DialogFooter>
            <div className="mt-10 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:gap-6">
              <DialogClose asChild>
                <Button variant="outline" size="md" className="w-full sm:w-auto">
                  Cancel
                </Button>
              </DialogClose>
              <Button
                variant="primary"
                type="submit"
                size="md"
                loading={isPosting}
                className="w-full sm:w-auto"
              >
                {isPosting ? "Posting..." : "Post Job"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default PostJobDIalog;
