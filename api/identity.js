import { clerkMiddleware, getAuth, createClerkClient } from '@clerk/express';

export function identity(config) {
  const { publishableKey, secretKey, origin } = config;
  const clerk = createClerkClient({ publishableKey, secretKey });
  return {
    middleware: clerkMiddleware({ publishableKey, secretKey, authorizedParties: [origin] }),
    userId: (req) => getAuth(req).userId,
    async name(id) {
      const user = await clerk.users.getUser(id);
      return (
        user.firstName ||
        user.username ||
        user.primaryEmailAddress?.emailAddress.split('@')[0] ||
        'Applicant'
      ).slice(0, 40);
    },
  };
}
