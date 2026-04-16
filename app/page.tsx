import Image from "next/image";
import logo from "@/lib/assets/giltine-logo-text.svg";

export default function Home() {
  return (
    <div className="grid min-h-screen place-items-center">
      <main>
        <Image src={logo} alt="Giltinė Logo" className="w-xl" priority />
      </main>
    </div>
  );
}
