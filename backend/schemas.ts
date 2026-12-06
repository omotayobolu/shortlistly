import { z } from "zod";

const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(6).max(128);

export const registerSchema = z.object({
  email,
  full_name: z.string().trim().min(2).max(120),
  password,
  company_name: z.string().trim().max(200).optional(),
}).transform((data) => ({
  email: data.email,
  full_name: data.full_name,
  password: data.password,
  company_name: data.company_name ? data.company_name : undefined,
}));

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
});

export const jobDetailsSchema = z.object({
  job_title: z.string().trim().min(1),
  job_description: z.string().trim().min(1),
  location: z.string().trim().min(1),
  required_skills: z.array(z.string().trim().min(1)),
  work_type: z.string().trim().min(1).max(10),
});

export const createJobSchema = z.object({ job_details: jobDetailsSchema });
export const jobStatusSchema = z.object({
  job_status: z.enum(["active", "closed"]),
});
export const recruiterProfileSchema = z.object({
  company_name: z.string().trim().min(1).max(200),
  type_of_organization: z.string().trim().min(1).max(200),
  location: z.string().trim().min(1).max(200),
});
export const idParamSchema = z.object({ id: z.string().uuid() });
export const jobIdParamSchema = z.object({ jobId: z.string().uuid() });
export const recruiterIdParamSchema = z.object({
  recruiterId: z.string().uuid(),
});

export const resumeOutputSchema = z.object({
  name: z.string().default(""),
  email: z.string().default(""),
  phone: z.string().default(""),
  location: z.string().default(""),
  professional_summary: z.string().default(""),
  years_of_experience: z.string().default(""),
  work_experience: z.array(z.object({
    title: z.string().default(""),
    company: z.string().default(""),
    location: z.string().default(""),
    start_date: z.string().default(""),
    end_date: z.string().default(""),
    responsibilities: z.array(z.string()).default([]),
    achievements: z.array(z.string()).default([]),
  })).default([]),
  skills: z.string().default(""),
  certifications: z.string().default(""),
  education: z.string().default(""),
  projects: z.array(z.string()).default([]),
  languages: z.array(z.string()).default([]),
  links: z.array(z.string()).default([]),
  additional_sections: z.array(z.object({
    heading: z.string(),
    content: z.string(),
  })).default([]),
});

export const jobOutputSchema = z.object({
  responsibilities: z.array(z.string()),
  summary: z.string(),
});

export const completionSchema = z.object({
  choices: z.array(z.object({
    finish_reason: z.string().nullable().optional(),
    message: z.object({ content: z.string() }),
  })).min(1),
});
