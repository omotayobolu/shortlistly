import AuthLayout from "@/components/auth-layout";
import FieldError from "@/components/field-error";
import PasswordInput from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage } from "@/lib/api-error";
import { axiosInstance } from "@/lib/axios-instance";
import { MAX_PASSWORD_LENGTH, validateEmail } from "@/lib/validation";
import { setUser, type UserType } from "@/store/userSlice";
import { useForm } from "react-hook-form";
import { useDispatch } from "react-redux";
import { useLocation, useNavigate } from "react-router";

interface SignInFields {
  email: string;
  password: string;
}

const SignIn = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const apiUnreachable =
    typeof location.state === "object" &&
    location.state !== null &&
    "apiUnreachable" in location.state &&
    location.state.apiUnreachable === true;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInFields>({ defaultValues: { email: "", password: "" } });

  const onSubmit = async ({ email, password }: SignInFields) => {
    try {
      const { data } = await axiosInstance.post<{ user: UserType }>(
        "/auth/login",
        { email: email.trim(), password }
      );
      dispatch(setUser(data.user));
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setError("root.server", {
        message: getApiErrorMessage(error, "Could not sign in. Try again."),
      });
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue to Shortlistly."
      switchPrompt="New to Shortlistly?"
      switchLabel="Create an account"
      switchTo="/signup"
    >
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="mt-8 flex flex-col gap-3"
      >
        {apiUnreachable && (
          <p
            role="status"
            className="rounded-xl border border-border bg-muted px-4 py-3 text-sm text-muted-foreground"
          >
            We could not reach Shortlistly just now. Please try again in a few minutes.
          </p>
        )}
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
          <label htmlFor="password" className="text-label mb-2 block text-foreground">
            Password
          </label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            aria-invalid={!!errors.password}
            aria-describedby="password-error"
            {...register("password", {
              required: "Enter your password.",
              maxLength: {
                value: MAX_PASSWORD_LENGTH,
                message: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`,
              },
            })}
          />
          <FieldError id="password-error" message={errors.password?.message} />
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
          {isSubmitting ? "Please wait..." : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  );
};

export default SignIn;
