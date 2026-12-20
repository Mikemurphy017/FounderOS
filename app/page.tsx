import { ClerkProvider } from "@clerk/nextjs";
import { Secure, Desk } from "./ui";
export const dynamic = "force-dynamic";
export default function Page() {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.LOCAL_DEMO === "1" &&
    !process.env.RAILWAY_ENVIRONMENT
  )
    return <Desk />;
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (
    !key ||
    !process.env.CLERK_SECRET_KEY ||
    !process.env.APP_ORIGIN ||
    !process.env.DATABASE_URL ||
    !process.env.MEMBERS_JSON
  )
    return (
      <div className="gate">
        <strong>FounderOS</strong>
        <h1>Private workspace</h1>Authentication and database setup required.
      </div>
    );
  return (
    <ClerkProvider publishableKey={key}>
      <Secure />
    </ClerkProvider>
  );
}
