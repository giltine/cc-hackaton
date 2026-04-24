import { AdminPageWrapper, LogoText, Logo } from "@/lib/components";

export default function Page() {
  return (
    <AdminPageWrapper className="min-h-svh grid place-items-center">
      <LogoText className="hidden sm:inline max-w-xl" />
      <Logo className="inline sm:hidden max-w-28" />
    </AdminPageWrapper>
  );
}
