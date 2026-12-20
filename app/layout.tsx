import "@fontsource-variable/inter";
import "./style.css";
export const metadata = {
  title: "FounderOS · Decision workspace",
  description: "Team decisions and review",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
