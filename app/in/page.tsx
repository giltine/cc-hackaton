import Image from "next/image";
import logo from "@/lib/assets/giltine-logo-text.svg";
import { AdminPageWrapper } from "@/lib/components";

export default function Home() {
  return (
    <AdminPageWrapper className="grid min-h-screen place-items-center">
      <main>
        <Image src={logo} alt="Giltinė Logo" className="w-xl" />
      </main>
    </AdminPageWrapper>
  );
}
