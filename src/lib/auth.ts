import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {currentUser} from "@/lib/firebase/session";

export async function requireUser() {
  const data={user:await currentUser()};
  if (!data.user) {
    redirect("/sign-in");
  }

  const email = data.user.email ?? "";
  if (!email) {
    redirect("/sign-in");
  }

  const user = await prisma.user.findUnique({
    where: { id:data.user.id },
    include: { project: true }
  });
  if (!user || user.email.toLowerCase() !== email) {
    redirect("/join-project");
  }

  if (!user.isActive) {
    
    redirect("/sign-in?message=Your account is pending admin approval.");
  }

  return { authUser: data.user, appUser: user };
}

export async function requireAdmin() {
  const result = await requireUser();
  if (result.appUser.role !== "ADMIN") {
    redirect("/dashboard");
  }
  return result;
}
