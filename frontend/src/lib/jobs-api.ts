import { axiosInstance } from "@/lib/axios-instance";

export type Job = {
  id: string;
  recruiter_id: string;
  job_title: string;
  location: string;
  work_type: string;
  job_description: string;
  job_status: string;
  required_skills: string[];
  created_at: string;
  applicants_count?: number;
  top_match?: number;
  summary: string | null;
};

export const fetchRecruiterJobs = async (
  recruiterId: string
): Promise<Job[]> => {
  try {
    const response = await axiosInstance.get(`/jobs/get-jobs/${recruiterId}`);
    return response.data.jobs;
  } catch (error) {
    console.error("Error fetching recruiter jobs:", error);
    throw error;
  }
};
