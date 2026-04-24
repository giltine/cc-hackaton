import Image from "next/image";
import { cn } from "@/lib/utils";
import logo from "@/lib/assets/giltine-logo-text.svg";

export function LogoText({ className }: { className?: string }) {
  return <Image src={logo} alt="Logo" className={cn(className)} priority />;
}
