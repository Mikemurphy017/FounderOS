import { Desk } from "./ui";
import { Access } from "./access";
export const dynamic = "force-dynamic";
export default function Page() {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.LOCAL_DEMO === "1" &&
    !process.env.RAILWAY_ENVIRONMENT
  )
    return <Desk />;
  return (
    <Access>
      <Desk />
    </Access>
  );
}
