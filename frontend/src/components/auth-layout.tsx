import { Logo } from "@/components/logo";
import type { ReactNode } from "react";
import { Link } from "react-router";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  switchPrompt: string;
  switchLabel: string;
  switchTo: string;
  children: ReactNode;
}

const AuthLayout = ({
  title,
  subtitle,
  switchPrompt,
  switchLabel,
  switchTo,
  children,
}: AuthLayoutProps) => {
  return (
    <div className="flex min-h-screen w-full flex-col bg-muted">
      <header className="px-6 py-5 sm:px-12">
        <Logo />
      </header>
      <div className="flex w-full flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-8 shadow-sm sm:p-12">
          <h1 className="text-h1 text-foreground">{title}</h1>
          <p className="text-body mt-2 text-muted-foreground">{subtitle}</p>
          {children}
          <p className="mt-6 text-center text-body-sm text-muted-foreground">
            {switchPrompt}{" "}
            <Link
              to={switchTo}
              className="font-semibold text-primary underline underline-offset-4 hover:text-purple-hover"
            >
              {switchLabel}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default AuthLayout;
