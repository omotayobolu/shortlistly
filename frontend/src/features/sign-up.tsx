import AuthLayout from "@/components/auth-layout";
import FieldError from "@/components/field-error";
import PasswordInput from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage } from "@/lib/api-error";
import { axiosInstance } from "@/lib/axios-instance";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  validateEmail,
} from "@/lib/validation";
import { setUser, type UserType } from "@/store/userSlice";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router";

interface SignUpFields {
  fullName: string;
  email: string;
  companyName: string;
  password: string;
  confirmPassword: string;
}

const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 120;
const MAX_COMPANY_LENGTH = 200;

function validateFullName(value: string): true | string {
  const length = value.trim().length;
  if (length === 0) return "Enter your full name.";
  if (length < MIN_NAME_LENGTH) {
    return `Name must be at least ${MIN_NAME_LENGTH} characters.`;
  }
  if (length > MAX_NAME_LENGTH) {
    return `Name must be ${MAX_NAME_LENGTH} characters or fewer.`;
  }
  return true;
}

const SignUp = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const submitLock = useRef(false);
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignUpFields>({
    defaultValues: {
      fullName: "",
      email: "",
      companyName: "",
      password: "",
      confirmPassword: "",
    },
  });

  const onSubmit = async ({ fullName, email, companyName, password }: SignUpFields) => {
    if (submitLock.current) return;
    submitLock.current = true;
    const company = companyName.trim();
    try {
      const { data } = await axiosInstance.post<{ user: UserType }>(
        "/auth/register",
        {
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          ...(company ? { company_name: company } : {}),
        }
      );
      dispatch(setUser(data.user));
      navigate("/dashboard", { replace: true });
    } catch (error) {
      submitLock.current = false;
      setError("root.server", {
        message: getApiErrorMessage(
          error,
          "Could not create your account. Try again."
        ),
      });
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Create a recruiter account. You get a workspace for your team."
      switchPrompt="Already have an account?"
      switchLabel="Sign in"
      switchTo="/login"
    >
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="mt-8 flex flex-col gap-3"
      >
        <div>
          <label htmlFor="full-name" className="text-label mb-2 block text-foreground">
            Full name
          </label>
          <Input
            id="full-name"
            type="text"
            autoComplete="name"
            placeholder="Enter your full name"
            aria-invalid={!!errors.fullName}
            aria-describedby="full-name-error"
            {...register("fullName", { validate: validateFullName })}
          />
          <FieldError id="full-name-error" message={errors.fullName?.message} />
        </div>
        <div>
          <label htmlFor="email" className="text-label mb-2 block text-foreground">
            Email
          </label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="Enter your email"
            aria-invalid={!!errors.email}
            aria-describedby="email-error"
            {...register("email", { validate: validateEmail })}
          />
          <FieldError id="email-error" message={errors.email?.message} />
        </div>
        <div>
          <label htmlFor="company-name" className="text-label mb-2 block text-foreground">
            Company or team name
          </label>
          <Input
            id="company-name"
            type="text"
            autoComplete="organization"
            placeholder="Optional workspace name"
            aria-invalid={!!errors.companyName}
            aria-describedby="company-name-error"
            {...register("companyName", {
              validate: (value) =>
                value.trim().length <= MAX_COMPANY_LENGTH ||
                `Company name must be ${MAX_COMPANY_LENGTH} characters or fewer.`,
            })}
          />
          <FieldError id="company-name-error" message={errors.companyName?.message} />
        </div>
        <div>
          <label htmlFor="password" className="text-label mb-2 block text-foreground">
            Password
          </label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            placeholder="Create a password"
            aria-invalid={!!errors.password}
            aria-describedby="password-error"
            {...register("password", {
              required: "Enter your password.",
              minLength: {
                value: MIN_PASSWORD_LENGTH,
                message: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
              },
              maxLength: {
                value: MAX_PASSWORD_LENGTH,
                message: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`,
              },
            })}
          />
          <FieldError id="password-error" message={errors.password?.message} />
          {!errors.password && (
            <p className="mt-1 text-sm">
              Use at least {MIN_PASSWORD_LENGTH} characters.
            </p>
          )}
        </div>
        <div>
          <label htmlFor="confirm-password" className="text-label mb-2 block text-foreground">
            Confirm password
          </label>
          <PasswordInput
            id="confirm-password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            aria-invalid={!!errors.confirmPassword}
            aria-describedby="confirm-password-error"
            {...register("confirmPassword", {
              required: "Confirm your password.",
              validate: (value) =>
                value === getValues("password") || "Passwords do not match.",
            })}
          />
          <FieldError
            id="confirm-password-error"
            message={errors.confirmPassword?.message}
          />
        </div>
        {errors.root?.server && (
          <p role="alert" className="text-body-sm whitespace-pre-line text-destructive">
            {errors.root.server.message}
          </p>
        )}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={isSubmitting}
          className="mt-2 w-full"
        >
          {isSubmitting ? "Please wait..." : "Create account"}
        </Button>
      </form>
    </AuthLayout>
  );
};

export default SignUp;
