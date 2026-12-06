import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { BriefcaseBusiness, ListOrdered, Sparkles, Upload } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

interface Feature {
  icon: ReactNode;
  title: string;
  description: string;
}

const features: Feature[] = [
  {
    icon: <BriefcaseBusiness className="size-5" />,
    title: "Describe the role",
    description:
      "Paste a job description, or one line such as “Senior Node developer, 5+ years”, on the same screen as the CVs.",
  },
  {
    icon: <Upload className="size-5" />,
    title: "Drop in the CVs",
    description: "Add PDFs, DOCX files, or a zip. There is no separate step to create the role.",
  },
  {
    icon: <ListOrdered className="size-5" />,
    title: "Get a ranked shortlist",
    description:
      "Each person gets a score, plus strengths and gaps. You make the final call.",
  },
];

const Landing = ({ homePath = null }: { homePath?: string | null }) => {
  return (
    <div className="min-h-screen bg-muted flex flex-col">
      <header className="flex items-center justify-between px-6 sm:px-12 py-5">
        <Logo />
        <Button asChild variant="primary" size="md" className="rounded-full">
          {homePath ? (
            <Link to={homePath}>Go to dashboard</Link>
          ) : (
            <Link to="/login">Sign in</Link>
          )}
        </Button>
      </header>

      <main className="flex-1">
        <section className="px-6 sm:px-12 pt-12 pb-16 text-center max-w-4xl mx-auto">
          <p className="text-purple font-semibold tracking-wide uppercase text-sm">
            For recruiting agencies and hiring teams
          </p>
          <h1 className="text-display text-foreground mt-4">
            Drop in your applicants, get a ranked shortlist with reasons in minutes.
          </h1>
          <p className="text-body-lg text-muted-foreground mt-6">
            Shortlistly helps small recruiting agencies and in-house hiring teams,
            anywhere in the world, turn a pile of CVs into a shortlist they can explain.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Button asChild variant="primary" size="lg" className="rounded-full">
              <Link to="/signup">Start screening</Link>
            </Button>
          </div>
        </section>

        <section className="px-6 sm:px-12 pb-16 max-w-6xl mx-auto">
          <div className="bg-card rounded-3xl p-8 shadow-sm border border-border">
            <h2 className="text-h2 text-foreground">How screening works</h2>
            <ul className="mt-6 grid gap-6 md:grid-cols-3">
              {features.map((feature) => (
                <li key={feature.title} className="flex gap-4">
                  <span className="shrink-0 size-12 rounded-full bg-purple/10 text-purple flex items-center justify-center">
                    {feature.icon}
                  </span>
                  <div>
                    <p className="text-label text-foreground">{feature.title}</p>
                    <p className="text-body-sm text-muted-foreground mt-2">{feature.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="px-6 sm:px-12 pb-20 max-w-4xl mx-auto">
          <div className="bg-purple rounded-3xl p-8 sm:p-12 text-center text-white shadow-md">
            <Sparkles className="mx-auto size-7" />
            <h2 className="text-h2 mt-4">Reasons, not just a score</h2>
            <p className="text-body-lg mt-4 text-white">
              Each person on the shortlist includes strengths and gaps,
              so a recruiter can defend the ranking to a client or a hiring manager.
            </p>
          </div>
        </section>
      </main>

      <footer className="px-6 sm:px-12 py-6 flex justify-center">
        <Logo className="[&_img]:size-6 [&_span]:text-lg" />
      </footer>
    </div>
  );
};

export default Landing;
