import { SITE_URL } from "@/lib/site";

/** The message to pass on by hand. The app emails nobody an invitation. */
export const invitation = (companyName: string, email: string): string =>
  `You have access to That's Extra for ${companyName}. Sign in at ${SITE_URL}/signin with ${email}.`;
