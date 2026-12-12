import { redirect } from "next/navigation";
import {currentUser} from "@/lib/firebase/session";

export default async function HomePage() {
  const data={user:await currentUser()};
  redirect(data.user ? "/dashboard" : "/sign-in");
}
