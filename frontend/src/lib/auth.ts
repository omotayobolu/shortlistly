/** Where a signed-in recruiter belongs: the dashboard, or the profile form they still owe. */
export function getHomePath(user: { has_profile?: boolean }): string {
  return user.has_profile ? "/dashboard" : "/recruiter-profile";
}
