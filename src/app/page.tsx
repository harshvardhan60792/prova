import Home from "@/components/Home";
import { saved } from "@/data/saved";

export default function Page() {
  return <Home examples={saved} />;
}
